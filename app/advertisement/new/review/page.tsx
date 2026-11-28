'use client';

import { useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { WizardShell, STEP_HREF } from '@/components/ad-wizard-ui';
import { Icon, Btn } from '@/components/ui';
import {
  ROLES, createAdvertisement, createBidCampaign, createLeagueBidCampaign, createSelfAd, getSelfAdUsage, fmtMoney, AD_FORMATS,
  pollPaymentUntilSettled, getAdPricing, generalSlotsPrice, type BidEntry,
} from '@/lib/api';
import { useRoleGuard } from '@/lib/auth';
import { BidFeeSummary, useBidFee } from '@/components/bid-fee-summary';
import { useQuery, invalidateQueries } from '@/lib/query';
import { wizard, setWizard, resetWizard, adDuration, effectiveMatchCount, isValidKenyanPhone, PERIOD_LABEL } from '@/lib/ad-wizard';

const kes = (n: number) => fmtMoney(n);
type Phase = 'form' | 'paying' | 'done' | 'failed';

/** Step 4 — check everything, pay with M-Pesa, and wait for confirmation. */
export default function NewAdReview() {
  useRoleGuard([ROLES.ADVERTISER, ROLES.BROADCASTER, ROLES.SUPERADMIN, ROLES.ADMIN_FINANCE, ROLES.ADMIN]);
  const router = useRouter();
  const s = wizard.use(st => st);
  const pricingQ = useQuery('ads:pricing', getAdPricing, { staleTime: 10 * 60_000 });
  const usageQ = useQuery('ads:self-usage', getSelfAdUsage, { staleTime: 30_000, enabled: s.type === 'self' });

  const [phase, setPhase] = useState<Phase>('form');
  const [error, setError] = useState('');
  const [phoneTouched, setPhoneTouched] = useState(false);
  const [message, setMessage] = useState('');
  const [leaving, startLeaving] = useTransition();

  const duration = adDuration(s);
  const isBid = s.type === 'bid';
  const isLeague = s.type === 'league';
  const isSelf = s.type === 'self';
  const usage = usageQ.data;
  // A self ad is free until the monthly allowance is used up; then it costs a flat fee per ad.
  const selfBilled = isSelf && !!usage && usage.free_remaining <= 0;
  const total = isBid
    ? s.basket.reduce((sum, b) => sum + b.amount, 0)
    : isLeague
      ? s.leagueBasket.reduce((sum, b) => sum + b.amount, 0)
      : isSelf
        ? (selfBilled ? usage!.extra_price : 0)
        : pricingQ.data ? generalSlotsPrice(pricingQ.data, s.mediaType ?? 'image', duration, s.slots, effectiveMatchCount(s)) : 0;
  // Bids pay a processing fee on top; every other kind of ad pays exactly its price.
  const bidAmounts = isBid ? s.basket.map(b => b.amount) : isLeague ? s.leagueBasket.map(b => b.amount) : [];
  const bidFee = useBidFee(bidAmounts);
  const payable = (isBid || isLeague) ? bidFee.payable : total;
  const needsPayment = !isSelf || selfBilled;
  const readyToSend = isSelf ? !!usage : total > 0;

  const phoneOk = !needsPayment || isValidKenyanPhone(s.phone);
  const phoneError = phoneTouched && !phoneOk ? 'Enter a Safaricom number like 0712 345 678 or 254712345678.' : '';

  const leave = (href: string) => startLeaving(() => { router.push(href); resetWizard(); });

  const pay = async () => {
    setPhoneTouched(true);
    if (!phoneOk || !s.file || !readyToSend) return;
    setError('');
    let waiting = false;   // true once the payment request is out and we are only waiting on the phone
    try {
      let paymentId: string | null = null;
      const dims = { width: s.width ?? undefined, height: s.height ?? undefined };
      if (isBid) {
        const bids: BidEntry[] = s.basket.map(b => ({ match_id: b.match_id, period: b.period, amount: b.amount }));
        const r = await createBidCampaign({
          title: s.title.trim(), file: s.file, bids, details: { phone: s.phone.trim() },
          ad_format: s.adFormat === 'banner' ? 'banner' : 'image', ...dims,
        });
        paymentId = r.payment_id;
      } else if (isLeague) {
        const r = await createLeagueBidCampaign({
          title: s.title.trim(), file: s.file, ad_format: s.adFormat === 'banner' ? 'banner' : 'image', ...dims,
          bids: s.leagueBasket.map(b => ({ league_id: b.league_id, period: b.period, amount: b.amount })), phone: s.phone.trim(),
        });
        paymentId = r.payment_id;
      } else if (isSelf) {
        const form = new FormData();
        form.append('title', s.title.trim());
        form.append('ad_format', s.adFormat);
        form.append('file', s.file);
        form.append('duration', String(duration));
        if (dims.width)  form.append('width',  String(dims.width));
        if (dims.height) form.append('height', String(dims.height));
        s.slots.forEach(p => form.append('periods[]', p));
        if (selfBilled) form.append('phone', s.phone.trim());
        const r = await createSelfAd(form);
        paymentId = r.billed ? r.advertisement.payment_id ?? null : null;
        if (r.billed && !paymentId) throw new Error('The ad was created but no payment was started. Find it in My ads and try paying again.');
      } else {
        const form = new FormData();
        form.append('title', s.title.trim());
        form.append('ad_format', s.adFormat);
        form.append('file', s.file);
        form.append('duration', String(duration));
        if (dims.width)  form.append('width',  String(dims.width));
        if (dims.height) form.append('height', String(dims.height));
        if (s.altText.trim()) form.append('alt_text', s.altText.trim());
        s.slots.forEach(p => form.append('periods[]', p));
        form.append('match_count', String(effectiveMatchCount(s)));
        form.append('currency', 'KES');
        form.append('method', 'mpesa');
        form.append('details[phone]', s.phone.trim());
        const ad = await createAdvertisement(form);
        if (!ad.payment_id) throw new Error('The ad was created but no payment was started. Find it in My ads and try paying again.');
        paymentId = ad.payment_id;
      }

      invalidateQueries('ads'); invalidateQueries('bid'); invalidateQueries('revenue'); invalidateQueries('dashboard');
      if (!paymentId) { setPhase('done'); return; }   // free self ad: live straight away
      waiting = true;
      setPhase('paying');
      const settled = await pollPaymentUntilSettled(paymentId);
      invalidateQueries('ads'); invalidateQueries('bids'); invalidateQueries('payments'); invalidateQueries('dashboard');
      if (settled.status === 'completed') { setPhase('done'); }
      else { setMessage(settled.status === 'refunded' ? 'The payment was refunded.' : 'The payment didn’t go through.'); setPhase('failed'); }
    } catch (e: any) {
      // If we were already waiting on the payment, a poll timeout isn't a hard failure.
      if (waiting || /timed? ?out/i.test(e?.message ?? '')) {
        setMessage('We’re still waiting for M-Pesa. Your ad will activate as soon as the payment arrives — you can check it in My ads.');
        setPhase('failed');
      } else {
        setError(e?.message || 'Something went wrong. Please try again.');
        setPhase('form');
      }
    }
  };

  /* ── Paying / result states ─────────────────────────────── */
  if (phase !== 'form') {
    const done = phase === 'done';
    return (
      <WizardShell step="review" title={phase === 'paying' ? 'Approve the payment' : done ? 'Your ad is on its way' : 'Not finished yet'}>
        <section aria-live="polite" className="broadcast-card rounded-xl p-6 flex flex-col items-center text-center gap-3">
          {phase === 'paying' ? (
            <>
              <span className="spinner text-[color:var(--green)] !w-8 !h-8 !border-[3px]" aria-hidden="true" />
              <p className="text-[15px] font-semibold text-[color:var(--text)] m-0">Check your phone</p>
              <p className="text-[13px] text-[color:var(--muted)] m-0 max-w-sm">
                We sent an M-Pesa prompt to <strong>{s.phone}</strong> for {kes(payable)}. Enter your PIN to confirm. This can take up to a minute.
              </p>
            </>
          ) : done ? (
            <>
              <span className="w-12 h-12 rounded-full grid place-items-center bg-green-500/15 text-[color:var(--green)]"><Icon name="check" size={24} /></span>
              <p className="text-[15px] font-semibold text-[color:var(--text)] m-0">{isSelf && !selfBilled ? 'Your ad is live' : 'Payment received'}</p>
              <p className="text-[13px] text-[color:var(--muted)] m-0 max-w-sm">
                {isBid || isLeague ? 'Your bids are placed. You’ll see whether you won each slot once bidding closes.'
                  : isSelf && !selfBilled ? '“' + s.title + '” is live and will play on your matches in the periods you chose.'
                  : '“' + s.title + '” is paid for and will start playing in its slots.'}
              </p>
            </>
          ) : (
            <>
              <span className="w-12 h-12 rounded-full grid place-items-center bg-red-500/10 text-[color:var(--red)]"><Icon name="warning" size={22} /></span>
              <p className="text-[15px] font-semibold text-[color:var(--text)] m-0">{message}</p>
            </>
          )}
          <div className="flex gap-2 flex-wrap justify-center pt-2">
            <Btn size="lg" loading={leaving} onClick={() => leave('/advertisement')}>Go to my ads</Btn>
            {phase === 'failed' && <Btn size="lg" variant="outline" onClick={() => { setPhase('form'); setMessage(''); }}>Try again</Btn>}
            {done && <Btn size="lg" variant="outline" loading={leaving} onClick={() => leave(STEP_HREF.creative)}>Create another</Btn>}
          </div>
        </section>
      </WizardShell>
    );
  }

  /* ── Review form ────────────────────────────────────────── */
  const edit = (href: string) => (
    <button type="button" onClick={() => router.push(href)} className="text-[12px] min-h-[44px] sm:min-h-0 px-1 border-none bg-transparent cursor-pointer text-[color:var(--green)] underline">Change</button>
  );

  return (
    <WizardShell step="review" title="Review and pay" subtitle="Check the details, then pay with M-Pesa."
      back={{ href: isBid ? STEP_HREF.bid : isLeague ? STEP_HREF.league : isSelf ? STEP_HREF.self : STEP_HREF.general }}
      next={<Btn size="lg" onClick={pay} disabled={!readyToSend}>{needsPayment ? `Pay ${kes(payable)}` : 'Publish ad'}</Btn>}>

      <section className="broadcast-card rounded-xl p-4 flex flex-col gap-4" aria-label="Summary">
        <div className="flex items-start gap-3">
          <div className="w-24 h-16 shrink-0 rounded-lg overflow-hidden bg-black/80 grid place-items-center">
            {s.previewUrl && (s.mediaType === 'video'
              // eslint-disable-next-line jsx-a11y/media-has-caption
              ? <video src={s.previewUrl} className="w-full h-full object-cover" muted />
              // eslint-disable-next-line @next/next/no-img-element
              : <img src={s.previewUrl} alt="" className="w-full h-full object-cover" />)}
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[15px] font-semibold text-[color:var(--text)] truncate">{s.title}</div>
            <div className="text-[12px] text-[color:var(--muted)]">
              {s.mediaType === 'video' ? `Video · ${s.videoSeconds}s` : AD_FORMATS[s.adFormat].label} · {isBid ? 'Bid for matches' : isLeague ? 'League sponsorship' : isSelf ? 'My matches' : 'General campaign'}
            </div>
          </div>
          {edit(STEP_HREF.creative)}
        </div>

        <div className="border-t border-[color:var(--border)] pt-3 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <h2 className="text-[13px] font-semibold text-[color:var(--text)] m-0">{isBid || isLeague ? 'Your bids' : isSelf ? 'When it plays' : 'Slots and matches'}</h2>
            {edit(isBid ? STEP_HREF.bid : isLeague ? STEP_HREF.league : isSelf ? STEP_HREF.self : STEP_HREF.general)}
          </div>
          {isBid || isLeague ? (
            <ul className="flex flex-col gap-1.5 m-0 p-0 list-none">
              {(isBid ? s.basket.map(b => ({ key: b.key, label: b.label, period: b.period, amount: b.amount }))
                      : s.leagueBasket.map(b => ({ key: b.key, label: b.label, period: b.period, amount: b.amount }))).map(b => (
                <li key={b.key} className="flex justify-between gap-3 text-[13px]">
                  <span className="text-[color:var(--muted)] truncate">{b.label} · {PERIOD_LABEL[b.period]}</span>
                  <span className="text-[color:var(--text)] tabular-nums shrink-0">{kes(b.amount)}</span>
                </li>
              ))}
            </ul>
          ) : isSelf ? (
            <p className="text-[13px] text-[color:var(--muted)] m-0">
              {s.slots.map(p => PERIOD_LABEL[p]).join(', ')} · only on matches you created · {selfBilled ? `${kes(total)} (over the free monthly allowance)` : 'free'}
            </p>
          ) : (
            <p className="text-[13px] text-[color:var(--muted)] m-0">
              {s.slots.map(p => PERIOD_LABEL[p]).join(', ')} · {effectiveMatchCount(s)} {effectiveMatchCount(s) === 1 ? 'match' : 'matches'}
            </p>
          )}
        </div>

        {(isBid || isLeague) ? (
          <div className="border-t border-[color:var(--border)] pt-3"><BidFeeSummary amounts={bidAmounts} /></div>
        ) : (
          <div className="border-t border-[color:var(--border)] pt-3 flex items-baseline justify-between">
            <span className="text-[14px] font-semibold text-[color:var(--text)]">Total</span>
            <span className="text-[22px] font-semibold text-[color:var(--text)] tabular-nums">{kes(total)}</span>
          </div>
        )}
      </section>

      {needsPayment && <label className="flex flex-col gap-1.5">
        <span className="text-[13px] font-medium text-[color:var(--text)]">M-Pesa number</span>
        <input type="tel" inputMode="tel" autoComplete="tel" value={s.phone} placeholder="0712 345 678"
          onChange={e => setWizard({ phone: e.target.value })} onBlur={() => setPhoneTouched(true)}
          onKeyDown={e => { if (e.key === 'Enter') pay(); }}
          aria-invalid={!!phoneError} aria-describedby={phoneError ? 'phone-err' : undefined}
          className="h-11 w-full px-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[15px] text-[color:var(--text)] outline-none focus:border-green-500/50 focus-visible:ring-2 focus-visible:ring-green-500/25" />
        {phoneError && <span id="phone-err" role="alert" className="text-[12px] text-[color:var(--red)]">{phoneError}</span>}
        <span className="text-[12px] text-[color:var(--muted)]">You’ll get a prompt on this phone to enter your M-Pesa PIN.</span>
      </label>}

      {error && <p role="alert" className="text-[13px] text-[color:var(--red)] m-0">{error}</p>}
    </WizardShell>
  );
}
