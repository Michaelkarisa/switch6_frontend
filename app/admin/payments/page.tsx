'use client';

import { useEffect, useRef, useState } from 'react';
import { useQuery, patchQuery, optimistic } from '@/lib/query';
import { useViewState } from '@/lib/view-state';
import { useDebounced } from '@/lib/use-debounced';
import { mapItem } from '@/lib/paged';
import { PageShell, Icon, Btn } from '@/components/ui';
import { Modal } from '@/components/club-modals';
import { Pagination } from '@/components/pagination';
import { PayStatusBadge, describePurpose, SUPPORT_EMAIL } from '@/components/ad-pay';
import { useRoleGuard } from '@/lib/auth';
import {
  adminGetPayments, adminGetRevenueSummary, adminConfirmPayment, adminRefundPayment,
  adminVerifyPayment, adminGetVerification,
  ROLES, type PaymentData, type Paginated, type PaymentVerification,
} from '@/lib/api';

const PER_PAGE = 20;

const fmtMoney = (n: number | string | null | undefined, cur = 'KES') =>
  `${cur} ${Number(n ?? 0).toLocaleString()}`;

const fmtWhen = (d?: string | null) =>
  d ? new Date(d).toLocaleString('en-KE', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—';

const KIND_STYLE: Record<string, string> = {
  subscription: 'border-blue-500/30 bg-blue-500/10 text-[color:var(--blue)]',
  advertisement: 'border-green-500/30 bg-green-500/10 text-[color:var(--green)]',
  bid: 'border-purple-500/30 bg-purple-500/10 text-purple-400',
};
const KIND_LABEL: Record<string, string> = { subscription: 'Plan', advertisement: 'Ad campaign', bid: 'Slot bid' };

const selectCls = 'h-9 px-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[13px] text-[color:var(--text)] outline-none cursor-pointer';

/** Admin → every payment, what it was for, and a way to verify references customers email to support. */
export default function AdminPaymentsPage() {
  useRoleGuard([ROLES.SUPERADMIN, ROLES.ADMIN_FINANCE, ROLES.ADMIN]);

  const [page,   setPage]   = useViewState('admin:pay:page', 1);
  const [status, setStatus] = useViewState('admin:pay:status', '');
  const [type,   setType]   = useViewState('admin:pay:type', '');
  const [search, setSearch] = useViewState('admin:pay:search', '');
  const term = useDebounced(search.trim(), 400);
  const [verifying, setVerifying] = useState<PaymentData | null>(null);
  const [refunding, setRefunding] = useState<PaymentData | null>(null);

  const params: Record<string, string> = { page: String(page), per_page: String(PER_PAGE) };
  if (status) params.status = status;
  if (type)   params.type = type;
  if (term)   params.search = term;
  const key = `admin:payments:${new URLSearchParams(params).toString()}`;

  const q = useQuery(key, () => adminGetPayments(params), { staleTime: 30_000, keepPrevious: true });
  const revQ = useQuery('admin:revenue-summary', adminGetRevenueSummary, { staleTime: 30_000 });

  const result: Paginated<PaymentData> | null = q.data ?? null;
  const rows = result?.data ?? [];
  const meta = result?.meta;
  const rev  = revQ.data;
  const cur  = rev?.currency || 'KES';

  const INVALIDATE = ['admin:payments', 'admin:revenue-summary', 'payments', 'ads', 'bids', 'dashboard'];

  const confirm = (p: PaymentData, code: string, acknowledge: boolean) => {
    setVerifying(null);
    return optimistic({
      apply: () => patchQuery<Paginated<PaymentData>>(key, pg => mapItem(pg, p.id, x => ({
        ...x, status: 'completed' as const, transaction_code: code, paid_at: new Date().toISOString(),
      }))),
      run: () => adminConfirmPayment(p.id, code, acknowledge),
      invalidate: INVALIDATE,
      successMessage: 'Payment confirmed',
    });
  };

  const refund = (p: PaymentData, reason: string) => {
    setRefunding(null);
    return optimistic({
      apply: () => patchQuery<Paginated<PaymentData>>(key, pg => mapItem(pg, p.id, x => ({ ...x, status: 'refunded' as const }))),
      run: () => adminRefundPayment(p.id, reason),
      invalidate: INVALIDATE,
      successMessage: 'Payment refunded',
    });
  };

  const COLS = ['Date', 'User', 'Paid for', 'Amount', 'Method', 'M-Pesa reference', 'Status', 'Actions'];

  return (
    <PageShell title="Payments">
      <div className="fluid-pad flex flex-col gap-4 pb-10">

        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <p className="text-[13px] text-[color:var(--muted)] mt-0.5 mb-0">{meta ? `${meta.total} total` : 'Loading…'}</p>
          </div>
          <Btn variant="ghost" className="!h-11 sm:!h-9" loading={q.isFetching && !q.isLoading} icon={<Icon name="refresh" size={14} />} onClick={q.refetch}>Refresh</Btn>
        </div>

        {/* Summary */}
        <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(170px,1fr))' }}>
          {[
            { label: 'Collected',  value: rev ? fmtMoney(rev.total, cur) : '—' },
            { label: 'This month', value: rev ? fmtMoney(rev.month, cur) : '—' },
            { label: 'Pending',    value: rev ? fmtMoney(rev.pending_total, cur) : '—', sub: rev ? `${rev.pending_count} payment${rev.pending_count === 1 ? '' : 's'}` : undefined },
          ].map(t => (
            <div key={t.label} className="broadcast-card rounded-xl px-4 py-3">
              <div className="text-[11px] font-semibold uppercase tracking-[.05em] text-[color:var(--muted)]">{t.label}</div>
              <div className="text-[18px] font-semibold text-[color:var(--text)] tabular-nums mt-0.5">{t.value}</div>
              {t.sub && <div className="text-[12px] text-[color:var(--muted)]">{t.sub}</div>}
            </div>
          ))}
        </div>

        <p className="text-[13px] text-[color:var(--muted)] m-0">
          Customers email their M-Pesa reference to <strong className="text-[color:var(--text)]">{SUPPORT_EMAIL}</strong>.
          Search the reference, payment ID or phone number below, then use <strong className="text-[color:var(--text)]">Verify</strong> to compare it with what we recorded.
        </p>

        {/* Filters */}
        <div className="flex gap-2 flex-wrap">
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-[color:var(--muted)] pointer-events-none"><Icon name="search" size={14} /></span>
            <input value={search} onChange={e => { setSearch(e.target.value); setPage(1); }}
              placeholder="Reference, payment ID, phone, name…" aria-label="Search payments"
              className="h-9 w-full pl-9 pr-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[13px] text-[color:var(--text)] outline-none focus:border-green-500/50" />
          </div>
          <select value={status} onChange={e => { setStatus(e.target.value); setPage(1); }} className={selectCls} aria-label="Filter by status">
            <option value="">All statuses</option>
            {['pending', 'completed', 'failed', 'refunded'].map(s => <option key={s} value={s}>{s}</option>)}
          </select>
          <select value={type} onChange={e => { setType(e.target.value); setPage(1); }} className={selectCls} aria-label="Filter by what was paid for">
            <option value="">Plans &amp; ads</option>
            <option value="subscription">Plans</option>
            <option value="advertisement">Ads &amp; bids</option>
          </select>
        </div>

        {q.error && !result && (
          <div className="px-4 py-3 rounded-xl border border-red-500/30 bg-red-500/[.08] text-[color:var(--red)] text-[13px]">{q.error.message}</div>
        )}

        <div className="broadcast-card rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table data-keep="5" className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-[color:var(--border)]">
                  {COLS.map((h, i) => (
                    <th key={i} scope="col" className="text-left px-4 py-3 text-[11px] font-semibold uppercase tracking-[.05em] text-[color:var(--muted)] whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {q.isLoading ? Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}>{COLS.map((_, j) => (
                    <td key={j} className="px-4 py-3"><div className="h-4 rounded bg-[color:var(--surface3)] animate-pulse" /></td>
                  ))}</tr>
                )) : rows.length === 0 ? (
                  <tr><td colSpan={COLS.length} className="px-4 py-10 text-center text-[color:var(--muted)]">
                    {term || status || type ? 'No payments match these filters' : 'No payments yet'}
                  </td></tr>
                ) : rows.map(p => {
                  const what = describePurpose(p);
                  const ref = p.transaction_code ?? p.reference;
                  const canVerify = p.status !== 'completed' && p.status !== 'refunded';
                  const canRefund = p.status === 'completed';
                  return (
                    <tr key={p.id} className="border-b border-[color:var(--border)] last:border-0 hover:bg-[color:var(--surface2)] transition-colors align-top">
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="text-[color:var(--text)]">{fmtWhen(p.created_at ?? p.paid_at)}</div>
                        <div className="font-mono text-[11px] text-[color:var(--muted)]" title={p.id}>#{String(p.id).slice(0, 8)}</div>
                      </td>
                      <td className="px-4 py-3 min-w-[150px]">
                        <div className="font-medium text-[color:var(--text)]">{p.user?.name ?? '—'}</div>
                        {p.user?.email && <div className="text-[12px] text-[color:var(--muted)] break-all">{p.user.email}</div>}
                      </td>
                      <td className="px-4 py-3 min-w-[180px]">
                        <div className="font-medium text-[color:var(--text)]">{what.label}</div>
                        <div className="flex items-center gap-2 flex-wrap mt-1">
                          <span className={`px-2 py-px rounded-full text-[10px] font-bold uppercase border ${KIND_STYLE[what.kind] ?? 'border-[color:var(--border)] text-[color:var(--muted)]'}`}>
                            {KIND_LABEL[what.kind] ?? what.kind}
                          </span>
                          {what.detail && <span className="text-[12px] text-[color:var(--muted)]">{what.detail}</span>}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-semibold text-[color:var(--text)] tabular-nums whitespace-nowrap">{fmtMoney(p.amount, p.currency || 'KES')}</td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="capitalize text-[color:var(--text2)]">{(p.payment_method ?? '').replace('_', ' ')}</div>
                        {p.phone && <div className="font-mono text-[11px] text-[color:var(--muted)]">{p.phone}</div>}
                      </td>
                      <td className="px-4 py-3 font-mono text-[12px] text-[color:var(--text2)] whitespace-nowrap">{ref ?? '—'}</td>
                      <td className="px-4 py-3 whitespace-nowrap" title={p.failure_reason ?? undefined}>
                        <PayStatusBadge status={p.status} />
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="flex items-center gap-2">
                          {canVerify && (
                            <Btn variant="outline" size="sm" onClick={() => setVerifying(p)}>Verify</Btn>
                          )}
                          {canRefund && (
                            <Btn variant="danger" size="sm" onClick={() => setRefunding(p)}>Refund</Btn>
                          )}
                          {!canVerify && !canRefund && <span className="text-[color:var(--muted)]" aria-label="No actions available">—</span>}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {meta && meta.last_page > 1 && (
            <Pagination onPrev={() => setPage(p => p - 1)} onNext={() => setPage(p => p + 1)}
              prevDisabled={meta.current_page <= 1} nextDisabled={meta.current_page >= meta.last_page} busy={q.isFetching}>
              Page {meta.current_page} of {meta.last_page} · {meta.total} payments
            </Pagination>
          )}
        </div>
      </div>

      {verifying && <VerifyModal payment={verifying} onClose={() => setVerifying(null)} onConfirm={(code, ack) => confirm(verifying, code, ack)} />}
      {refunding && <RefundModal payment={refunding} onClose={() => setRefunding(null)} onConfirm={reason => refund(refunding, reason)} />}
    </PageShell>
  );
}

const CHECK_ICON: Record<string, { symbol: string; cls: string; label: string }> = {
  pass:    { symbol: '✓', cls: 'text-[color:var(--green)]', label: 'Passed' },
  fail:    { symbol: '✕', cls: 'text-[color:var(--red)]',   label: 'Failed' },
  warn:    { symbol: '!', cls: 'text-amber-400',            label: 'Could not confirm' },
  skip:    { symbol: '–', cls: 'text-[color:var(--muted)]', label: 'Skipped' },
  pending: { symbol: '',  cls: '',                          label: 'In progress' },
};

const POLL_MS = 3000;

/**
 * Check an M-Pesa reference with M-Pesa itself, then confirm the payment.
 *
 * "Check with M-Pesa" asks the server to verify that the reference exists at Safaricom and that the payment was
 * triggered through the platform (a prompt we sent, completed by the customer, for this amount, phone and business).
 * Safaricom answers a receipt look-up asynchronously, so the dialog polls until the result is in.
 *  • verified     → Confirm is enabled
 *  • unconfirmed  → nothing is wrong but M-Pesa could not fully confirm it: Confirm needs an explicit acknowledgement
 *  • rejected     → blocked
 * The server enforces all of this again, so Confirm cannot be reached around the dialog.
 */
function VerifyModal({ payment, onClose, onConfirm }: {
  payment: PaymentData; onClose: () => void; onConfirm: (code: string, acknowledgeUnconfirmed: boolean) => void;
}) {
  const [code, setCode] = useState('');
  const [verification, setVerification] = useState<PaymentVerification | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [acknowledged, setAcknowledged] = useState(false);
  const alive = useRef(true);
  useEffect(() => { alive.current = true; return () => { alive.current = false; }; }, []);

  const what = describePurpose(payment);
  const entered = code.trim().toUpperCase().replace(/\s+/g, '');
  const status = verification?.status;
  const waiting = status === 'pending';

  // Safaricom answers a receipt look-up a few seconds later: keep asking until it has.
  useEffect(() => {
    if (!verification || verification.status !== 'pending') return;
    const t = setTimeout(async () => {
      try {
        const next = await adminGetVerification(payment.id, verification.id);
        if (alive.current) setVerification(next);
      } catch (e) {
        if (alive.current) setError(e instanceof Error ? e.message : 'Could not refresh the verification.');
      }
    }, POLL_MS);
    return () => clearTimeout(t);
  }, [verification, payment.id]);

  const edit = (v: string) => { setCode(v); setVerification(null); setAcknowledged(false); setError(''); };

  const check = async () => {
    if (!entered || checking) return;
    setChecking(true); setError(''); setAcknowledged(false);
    try {
      const v = await adminVerifyPayment(payment.id, entered);
      if (alive.current) setVerification(v);
    } catch (e) {
      if (alive.current) setError(e instanceof Error ? e.message : 'Could not check this reference.');
    } finally {
      if (alive.current) setChecking(false);
    }
  };

  const canConfirm = status === 'verified' || (status === 'unconfirmed' && acknowledged);

  return (
    <Modal title="Verify with M-Pesa" onClose={onClose}
      onSubmit={() => { if (canConfirm) onConfirm(verification!.receipt, status === 'unconfirmed'); else if (!verification) check(); }}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px] m-0">
        <dt className="text-[color:var(--muted)]">Paid for</dt><dd className="m-0 text-[color:var(--text)]">{what.label}</dd>
        <dt className="text-[color:var(--muted)]">Customer</dt><dd className="m-0 text-[color:var(--text)]">{payment.user?.name ?? '—'}{payment.user?.email ? ` · ${payment.user.email}` : ''}</dd>
        <dt className="text-[color:var(--muted)]">Amount</dt><dd className="m-0 text-[color:var(--text)] tabular-nums">{fmtMoney(payment.amount, payment.currency || 'KES')}</dd>
        <dt className="text-[color:var(--muted)]">Phone</dt><dd className="m-0 font-mono text-[color:var(--text)]">{payment.phone || '—'}</dd>
      </dl>

      <label className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium text-[color:var(--text2)]">M-Pesa reference from the customer</span>
        <input value={code} onChange={e => edit(e.target.value)} placeholder="e.g. SGL7X2K9QP" autoCapitalize="characters" spellCheck={false}
          autoComplete="off" maxLength={40} disabled={checking || waiting}
          className="h-11 w-full px-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[15px] font-mono text-[color:var(--text)] outline-none focus:border-green-500/50 disabled:opacity-60" />
      </label>

      {!verification && (
        <Btn type="submit" variant="outline" className="!h-11 sm:!h-9" loading={checking} disabled={!entered}>Check with M-Pesa</Btn>
      )}

      {error && <p role="alert" className="text-[13px] text-[color:var(--red)] m-0">{error}</p>}

      {verification && (
        <>
          <ul className="m-0 p-0 list-none flex flex-col gap-2" aria-label="Verification checks">
            {verification.checks.map(c => {
              const icon = CHECK_ICON[c.status] ?? CHECK_ICON.skip;
              return (
                <li key={c.key} className="flex items-start gap-2.5 text-[13px]">
                  <span className={`w-5 h-5 shrink-0 grid place-items-center font-bold ${icon.cls}`}>
                    {c.status === 'pending' ? <span className="spinner" aria-hidden="true" /> : <span aria-hidden="true">{icon.symbol}</span>}
                    <span className="sr-only">{icon.label}: </span>
                  </span>
                  <span className="min-w-0">
                    <span className="block font-medium text-[color:var(--text)]">{c.label}</span>
                    <span className="block text-[12px] text-[color:var(--muted)]">{c.detail}</span>
                  </span>
                </li>
              );
            })}
          </ul>

          <p role="status" className={[
            'm-0 rounded-lg border px-3 py-2 text-[13px]',
            status === 'verified'    ? 'border-green-500/30 bg-green-500/10 text-[color:var(--green)]' :
            status === 'rejected'    ? 'border-red-500/30 bg-red-500/10 text-[color:var(--red)]' :
            status === 'unconfirmed' ? 'border-amber-500/30 bg-amber-500/10 text-[color:var(--text)]' :
                                       'border-[color:var(--border)] bg-[color:var(--surface2)] text-[color:var(--muted)]',
          ].join(' ')}>
            {verification.summary}
          </p>

          {status === 'unconfirmed' && (
            <label className="flex items-start gap-2 text-[13px] text-[color:var(--text)] cursor-pointer">
              <input type="checkbox" checked={acknowledged} onChange={e => setAcknowledged(e.target.checked)} className="mt-0.5" />
              <span>
                I checked <strong className="font-mono">{verification.receipt}</strong> in the M-Pesa statement:
                it shows {fmtMoney(payment.amount, payment.currency || 'KES')} received from {payment.phone || 'the customer'}.
              </span>
            </label>
          )}
        </>
      )}

      <div className="flex justify-end gap-2 pt-1">
        <Btn variant="ghost" className="!h-11 sm:!h-9" onClick={onClose}>Cancel</Btn>
        {verification && status !== 'verified' && status !== 'unconfirmed' && !waiting && (
          <Btn variant="outline" className="!h-11 sm:!h-9" onClick={() => edit(code)}>Try another reference</Btn>
        )}
        <Btn type="submit" className="!h-11 sm:!h-9" disabled={!canConfirm}>Confirm payment</Btn>
      </div>
    </Modal>
  );
}

/** Refund a completed payment: records it and switches off what it paid for. The money goes back outside the platform. */
function RefundModal({ payment, onClose, onConfirm }: {
  payment: PaymentData; onClose: () => void; onConfirm: (reason: string) => void;
}) {
  const [reason, setReason] = useState('');
  const what = describePurpose(payment);
  const effect = what.kind === 'subscription'
    ? 'The plan subscription will be cancelled.'
    : what.kind === 'bid' ? 'The slot bids will be refunded and the ad will stop playing.'
    : 'The ad will stop playing.';

  return (
    <Modal title="Refund payment" onClose={onClose} onSubmit={() => onConfirm(reason.trim())}>
      <p className="text-[13px] text-[color:var(--text)] m-0">
        Refund <strong>{fmtMoney(payment.amount, payment.currency || 'KES')}</strong> paid by <strong>{payment.user?.name ?? 'this customer'}</strong> for <strong>{what.label}</strong>?
      </p>
      <ul className="m-0 pl-4 flex flex-col gap-1 text-[13px] text-[color:var(--muted)]">
        <li>The payment is marked refunded. {effect}</li>
        <li>The platform does not send money. Return it to {payment.phone || 'the customer'} through M-Pesa yourself.</li>
        <li>This cannot be undone.</li>
      </ul>
      <label className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium text-[color:var(--text2)]">Reason (optional, kept in the audit log)</span>
        <textarea value={reason} onChange={e => setReason(e.target.value)} maxLength={255} rows={2}
          className="w-full px-3 py-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[13px] text-[color:var(--text)] outline-none focus:border-green-500/50 resize-none" />
      </label>
      <div className="flex justify-end gap-2 pt-1">
        <Btn variant="ghost" className="!h-11 sm:!h-9" onClick={onClose}>Cancel</Btn>
        <Btn type="submit" variant="danger" className="!h-11 sm:!h-9">Refund payment</Btn>
      </div>
    </Modal>
  );
}
