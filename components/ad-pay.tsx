'use client';

import { useEffect, useRef, useState } from 'react';
import { Btn, Icon } from '@/components/ui';
import { Modal } from '@/components/club-modals';
import { useQuery, invalidateQueries } from '@/lib/query';
import { isValidKenyanPhone } from '@/lib/ad-wizard';
import {
  UserPrefs, getPaymentStatus, retryPayment, payForAdvertisement, pollPaymentUntilSettled,
  type PaymentData,
} from '@/lib/api';

/* ─────────────────────────────────────────────────────────────
 * Helpers shared by the advertiser pages and the admin payments list
 * ───────────────────────────────────────────────────────────── */

/** Customers who paid but still see "pending"/"failed" email their M-Pesa reference here; an admin verifies it. */
export const SUPPORT_EMAIL = 'billing@dimbacast.io';

export const supportMailto = (paymentId?: string | null) => {
  const subject = 'M-Pesa payment reference';
  const body = `Payment ID: ${paymentId ?? ''}\nM-Pesa reference (from the confirmation SMS): \nPhone number used: `;
  return `mailto:${SUPPORT_EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
};

/** One line saying what a payment was for, whichever shape the API sends. */
export function describePurpose(p: PaymentData): { kind: string; label: string; detail?: string } {
  if (p.purpose) return { kind: p.purpose.kind, label: p.purpose.label, detail: p.purpose.detail ?? undefined };
  if (p.advertisement?.title) return { kind: 'advertisement', label: p.advertisement.title };
  if (p.subscription) {
    return { kind: 'subscription', label: p.subscription.plan?.name ? `${p.subscription.plan.name} plan` : 'Plan subscription' };
  }
  return {
    kind:  p.type,
    label: p.notes || (p.type === 'subscription' ? 'Plan subscription' : 'Advertisement'),
  };
}

/** 'queued' / 'requested' are provider steps that older data may carry as a payment status; they mean "pending". */
export const normStatus = (s?: string | null): string | undefined =>
  s === 'queued' || s === 'requested' ? 'pending' : (s ?? undefined);

export function PayStatusBadge({ status: raw }: { status: string }) {
  const status = normStatus(raw) ?? raw;
  const cfg: Record<string, string> = {
    pending:   'bg-yellow-400/10 text-yellow-400',
    completed: 'bg-green-500/10 text-green-400',
    failed:    'bg-red-500/10 text-red-400',
    refunded:  'bg-blue-500/10 text-blue-400',
  };
  return (
    <span className={[
      'inline-flex items-center rounded px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[.04em]',
      cfg[status] ?? 'bg-[var(--surface2)] text-[var(--muted)]',
    ].join(' ')}>
      {status}
    </span>
  );
}

const refreshEverything = () => {
  ['ads', 'bids', 'payments', 'revenue', 'dashboard'].forEach(invalidateQueries);
};

/* ─────────────────────────────────────────────────────────────
 * AdPayButton
 *
 * Checks the real status of a payment and offers the right action:
 *   • no payment yet     → "Pay now"        (starts a payment + sends the M-Pesa prompt)
 *   • payment failed     → "Retry payment"  (re-sends the M-Pesa prompt)
 *   • waiting on M-Pesa  → shows progress, re-checks, then offers "Resend prompt"
 *   • paid               → "Paid" (nothing to do)
 *
 * It never asks the customer to type an M-Pesa reference — that goes through support.
 * ───────────────────────────────────────────────────────────── */

type PayState = 'unpaid' | 'checking' | 'awaiting' | 'failed' | 'paid' | 'refunded';

const POLL_EVERY_MS = 5000;
const POLL_MAX_TRIES = 12;      // ~1 minute of automatic checking, then the customer can resend

export function AdPayButton({
  adId, paymentId, listedStatus: listedRaw, phone, variant = 'tile',
}: {
  /** The ad being paid for. Needed to start a first payment; omit on rows that already have one. */
  adId?: string;
  paymentId?: string | null;
  /** Status the list already knows (ad.payment.status / payment.status); shown while the live check runs. */
  listedStatus?: string | null;
  /** Number to pre-fill in the prompt dialog (e.g. the phone used on the last attempt). */
  phone?: string | null;
  /** 'tile' = ad card action; 'row' = payments table row (renders nothing once paid). */
  variant?: 'tile' | 'row';
}) {
  const listedStatus = normStatus(listedRaw);
  const [modal, setModal] = useState<null | 'new' | 'retry'>(null);
  const [tries, setTries] = useState(0);

  // Ask the server for the latest status of this payment (the lists can be a minute old).
  const check = !!paymentId && (!listedStatus || listedStatus === 'pending' || listedStatus === 'failed');
  const statusQ = useQuery(
    paymentId ? `payments:status:${paymentId}` : null,
    () => getPaymentStatus(paymentId!),
    { staleTime: 10_000, enabled: check },
  );

  const live = (check ? normStatus(statusQ.data?.status) : undefined) ?? listedStatus;

  const state: PayState =
    !paymentId                             ? 'unpaid'
    : live === 'completed'                 ? 'paid'
    : live === 'refunded'                  ? 'refunded'
    : live === 'failed'                    ? 'failed'
    : live === 'pending'                   ? 'awaiting'
    : statusQ.isLoading                    ? 'checking'
    : 'awaiting';

  // The lists said "unpaid" but M-Pesa has since confirmed it: refresh them so the ad switches on.
  const announced = useRef(false);
  useEffect(() => {
    if (state === 'paid' && listedStatus !== 'completed' && !announced.current) {
      announced.current = true;
      refreshEverything();
    }
  }, [state, listedStatus]);

  // Waiting on the customer's phone: keep checking for a while.
  const { refetch } = statusQ;
  useEffect(() => {
    if (state !== 'awaiting' || modal || tries >= POLL_MAX_TRIES) return;
    const t = setTimeout(() => { setTries(n => n + 1); refetch(); }, POLL_EVERY_MS);
    return () => clearTimeout(t);
  }, [state, modal, tries, refetch]);

  const done = () => { setModal(null); setTries(0); refreshEverything(); };

  const cls = '!h-11 sm:!h-8 flex-1 sm:flex-none sm:mr-1';

  return (
    <>
      {state === 'checking' && (
        <span className="inline-flex items-center gap-2 text-[12px] text-[color:var(--muted)]" role="status">
          <span className="spinner" aria-hidden="true" /> Checking payment…
        </span>
      )}

      {state === 'unpaid' && adId && (
        <Btn variant="outline" size="sm" className={cls} onClick={() => setModal('new')}>Pay now</Btn>
      )}

      {state === 'failed' && (
        <Btn variant="outline" size="sm" className={cls} onClick={() => setModal('retry')}>Retry payment</Btn>
      )}

      {state === 'awaiting' && (
        tries < POLL_MAX_TRIES ? (
          <span className="inline-flex items-center gap-2 text-[12px] text-[color:var(--muted)]" role="status">
            <span className="spinner" aria-hidden="true" /> Waiting for M-Pesa…
          </span>
        ) : (
          <div className="inline-flex items-center gap-1">
            <Btn variant="ghost" size="sm" className={cls} onClick={() => { setTries(0); refetch(); }}>Check status</Btn>
            <Btn variant="outline" size="sm" className={cls} onClick={() => setModal('retry')}>Resend prompt</Btn>
          </div>
        )
      )}

      {state === 'paid' && variant === 'tile' && (
        <span className="inline-flex items-center gap-1.5 text-[12px] text-[color:var(--green)]" role="status">
          <Icon name="check" size={14} /> Paid
        </span>
      )}

      {modal && (adId || paymentId) && (
        <PayPromptModal
          mode={modal}
          adId={adId}
          paymentId={paymentId ?? null}
          initialPhone={phone || UserPrefs.get()?.phone || ''}
          onClose={done}
        />
      )}
    </>
  );
}

/* ─────────────────────────────────────────────────────────────
 * Dialog: confirm the number → send the M-Pesa prompt → wait for the result
 * ───────────────────────────────────────────────────────────── */

type Step = 'phone' | 'sending' | 'waiting' | 'done' | 'failed' | 'timeout';

function PayPromptModal({ mode, adId, paymentId, initialPhone, onClose }: {
  mode: 'new' | 'retry'; adId?: string; paymentId: string | null; initialPhone: string; onClose: () => void;
}) {
  const [step, setStep]   = useState<Step>('phone');
  const [phone, setPhone] = useState(initialPhone);
  const [error, setError] = useState('');
  const [touched, setTouched] = useState(false);
  const [paidId, setPaidId]   = useState<string | null>(paymentId);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const phoneOk = isValidKenyanPhone(phone);
  const busy = step === 'sending' || step === 'waiting';

  const send = async () => {
    setTouched(true);
    if (!phoneOk || busy) return;
    setError('');
    setStep('sending');
    try {
      // A payment that already exists is retried (same payment, so it stays linked to its ad / plan);
      // an ad with no payment yet gets one created. Either way the server sends the M-Pesa prompt.
      const started = paidId
        ? await retryPayment(paidId, phone.trim())
        : await payForAdvertisement(adId!, phone.trim());
      const id = started?.id ?? paidId;
      if (!id) throw new Error('We couldn’t start the payment. Please try again.');
      setPaidId(id);
      if (alive.current) setStep('waiting');
      refreshEverything();                       // the ad now has a pending payment
      const settled = await pollPaymentUntilSettled(id);
      refreshEverything();                       // even if the dialog was closed meanwhile
      if (!alive.current) return;
      setStep(settled.status === 'completed' ? 'done' : settled.status === 'pending' ? 'timeout' : 'failed');
    } catch (e: any) {
      if (!alive.current) return;
      setError(e?.message || 'Something went wrong. Please try again.');
      setStep('phone');
    }
  };

  const title = mode === 'retry' ? 'Retry payment' : 'Pay with M-Pesa';

  return (
    <Modal title={title} onClose={onClose} onSubmit={step === 'phone' ? send : undefined}>
      {step === 'phone' && (
        <>
          <p className="text-[13px] text-[color:var(--muted)] m-0">
            {mode === 'retry'
              ? 'The last attempt didn’t go through. We’ll send a fresh M-Pesa prompt to this number.'
              : 'We’ll send an M-Pesa prompt to this number. Enter your PIN on your phone to pay.'}
          </p>
          <label className="flex flex-col gap-1.5">
            <span className="text-[12px] font-medium text-[color:var(--text2)]">M-Pesa number</span>
            <input type="tel" inputMode="tel" autoComplete="tel" value={phone} placeholder="0712 345 678"
              onChange={e => setPhone(e.target.value)} onBlur={() => setTouched(true)}
              aria-invalid={touched && !phoneOk}
              className="h-11 w-full px-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[15px] text-[color:var(--text)] outline-none focus:border-green-500/50 focus-visible:ring-2 focus-visible:ring-green-500/25" />
            {touched && !phoneOk && (
              <span role="alert" className="text-[12px] text-[color:var(--red)]">Enter a Safaricom number like 0712 345 678 or 254712345678.</span>
            )}
          </label>
          {error && <p role="alert" className="text-[13px] text-[color:var(--red)] m-0">{error}</p>}
          <div className="flex justify-end gap-2 pt-1">
            <Btn variant="ghost" className="!h-11 sm:!h-9" onClick={onClose}>Cancel</Btn>
            <Btn type="submit" className="!h-11 sm:!h-9" disabled={touched && !phoneOk}>Send M-Pesa prompt</Btn>
          </div>
        </>
      )}

      {busy && (
        <div className="flex flex-col items-center text-center gap-3 py-4" role="status" aria-live="polite">
          <span className="spinner text-[color:var(--green)] !w-8 !h-8 !border-[3px]" aria-hidden="true" />
          <p className="text-[15px] font-semibold text-[color:var(--text)] m-0">
            {step === 'sending' ? 'Sending the prompt…' : 'Check your phone'}
          </p>
          {step === 'waiting' && (
            <p className="text-[13px] text-[color:var(--muted)] m-0 max-w-sm">
              An M-Pesa prompt was sent to <strong>{phone}</strong>. Enter your PIN to confirm. This can take up to a minute.
            </p>
          )}
        </div>
      )}

      {step === 'done' && (
        <div className="flex flex-col items-center text-center gap-3 py-4" role="status" aria-live="polite">
          <span className="w-12 h-12 rounded-full grid place-items-center bg-green-500/15 text-[color:var(--green)]"><Icon name="check" size={24} /></span>
          <p className="text-[15px] font-semibold text-[color:var(--text)] m-0">Payment received</p>
          <p className="text-[13px] text-[color:var(--muted)] m-0">Thanks — your ad will start playing in its slots.</p>
          <Btn className="!h-11 sm:!h-9" onClick={onClose}>Done</Btn>
        </div>
      )}

      {(step === 'failed' || step === 'timeout') && (
        <div className="flex flex-col items-center text-center gap-3 py-2" role="alert">
          <span className="w-12 h-12 rounded-full grid place-items-center bg-red-500/10 text-[color:var(--red)]"><Icon name="warning" size={22} /></span>
          <p className="text-[15px] font-semibold text-[color:var(--text)] m-0">
            {step === 'timeout' ? 'We’re still waiting for M-Pesa' : 'The payment didn’t go through'}
          </p>
          <p className="text-[13px] text-[color:var(--muted)] m-0 max-w-sm">
            {step === 'timeout'
              ? 'If you already entered your PIN, your ad will switch on as soon as the payment arrives.'
              : 'You can try again. If M-Pesa took your money, don’t pay twice.'}{' '}
            Already paid? Email your M-Pesa reference to{' '}
            <a href={supportMailto(paidId)} className="text-[color:var(--green)] underline">{SUPPORT_EMAIL}</a>{' '}
            and we’ll verify it.
          </p>
          <div className="flex gap-2 flex-wrap justify-center pt-1">
            <Btn variant="ghost" className="!h-11 sm:!h-9" onClick={onClose}>Close</Btn>
            {step === 'failed' && (
              <Btn className="!h-11 sm:!h-9" onClick={() => { setStep('phone'); setError(''); }}>Try again</Btn>
            )}
          </div>
        </div>
      )}
    </Modal>
  );
}
