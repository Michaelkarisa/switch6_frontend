'use client';

import { useState } from 'react';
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
  adminGetPayments, adminGetRevenueSummary, adminConfirmPayment,
  ROLES, type PaymentData, type Paginated,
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
  useRoleGuard([ROLES.ADMIN, ROLES.SUPERADMIN]);

  const [page,   setPage]   = useViewState('admin:pay:page', 1);
  const [status, setStatus] = useViewState('admin:pay:status', '');
  const [type,   setType]   = useViewState('admin:pay:type', '');
  const [search, setSearch] = useState('');
  const term = useDebounced(search.trim(), 400);
  const [verifying, setVerifying] = useState<PaymentData | null>(null);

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

  const confirm = (p: PaymentData, code: string) => {
    setVerifying(null);
    return optimistic({
      apply: () => patchQuery<Paginated<PaymentData>>(key, pg => mapItem(pg, p.id, x => ({
        ...x, status: 'completed' as const, transaction_code: code, paid_at: new Date().toISOString(),
      }))),
      run: () => adminConfirmPayment(p.id, code),
      invalidate: ['admin:payments', 'admin:revenue-summary', 'payments', 'ads', 'bids', 'dashboard'],
      successMessage: 'Payment confirmed',
    });
  };

  const COLS = ['Date', 'User', 'Paid for', 'Amount', 'Method', 'M-Pesa reference', 'Status', ''];

  return (
    <PageShell title="Payments">
      <div className="fluid-pad flex flex-col gap-4 pb-10">

        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-[22px] font-semibold tracking-[-0.03em] text-[color:var(--text)] m-0">Payments</h1>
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
            <table className="w-full text-[13px]">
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
                        {canVerify && (
                          <Btn variant="outline" size="sm" onClick={() => setVerifying(p)}>Verify</Btn>
                        )}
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

      {verifying && <VerifyModal payment={verifying} onClose={() => setVerifying(null)} onConfirm={code => confirm(verifying, code)} />}
    </PageShell>
  );
}

/**
 * Compare the reference a customer emailed with the one we recorded from M-Pesa.
 *  • matches the recorded receipt       → can confirm
 *  • differs from the recorded receipt  → blocked (don't mark paid on a different code)
 *  • we recorded no receipt at all      → can confirm only after the admin checked the M-Pesa statement
 */
function VerifyModal({ payment, onClose, onConfirm }: {
  payment: PaymentData; onClose: () => void; onConfirm: (code: string) => void;
}) {
  const [code, setCode] = useState('');
  const [checked, setChecked] = useState(false);

  const entered = code.trim().toUpperCase();
  const receipt = (payment.transaction_code ?? '').trim().toUpperCase();
  const known   = [payment.transaction_code, payment.reference].filter(Boolean).map(v => String(v).trim().toUpperCase());

  const matches  = !!entered && known.includes(entered);
  const mismatch = !!entered && !!receipt && !matches;
  const noRecord = !!entered && !receipt && !matches;
  const canConfirm = matches || (noRecord && checked);
  const what = describePurpose(payment);

  return (
    <Modal title="Verify payment" onClose={onClose} onSubmit={() => { if (canConfirm) onConfirm(entered); }}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1.5 text-[13px] m-0">
        <dt className="text-[color:var(--muted)]">Paid for</dt><dd className="m-0 text-[color:var(--text)]">{what.label}</dd>
        <dt className="text-[color:var(--muted)]">Customer</dt><dd className="m-0 text-[color:var(--text)]">{payment.user?.name ?? '—'}{payment.user?.email ? ` · ${payment.user.email}` : ''}</dd>
        <dt className="text-[color:var(--muted)]">Amount</dt><dd className="m-0 text-[color:var(--text)] tabular-nums">{fmtMoney(payment.amount, payment.currency || 'KES')}</dd>
        <dt className="text-[color:var(--muted)]">Phone</dt><dd className="m-0 font-mono text-[color:var(--text)]">{payment.phone || '—'}</dd>
        <dt className="text-[color:var(--muted)]">On record</dt>
        <dd className="m-0 font-mono text-[color:var(--text)]">{payment.transaction_code ?? 'No M-Pesa receipt recorded'}</dd>
      </dl>

      <label className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium text-[color:var(--text2)]">Reference the customer emailed</span>
        <input value={code} onChange={e => { setCode(e.target.value); setChecked(false); }} placeholder="e.g. SGL7X2K9QP" autoCapitalize="characters" spellCheck={false}
          className="h-11 w-full px-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[15px] font-mono text-[color:var(--text)] outline-none focus:border-green-500/50" />
      </label>

      {matches && (
        <p role="status" className="text-[13px] text-[color:var(--green)] m-0">Matches the reference we recorded.</p>
      )}
      {mismatch && (
        <p role="alert" className="text-[13px] text-[color:var(--red)] m-0">
          This doesn’t match the reference we recorded, so it can’t be confirmed here. Ask the customer to resend their M-Pesa SMS.
        </p>
      )}
      {noRecord && (
        <label className="flex items-start gap-2 text-[13px] text-[color:var(--text)] cursor-pointer">
          <input type="checkbox" checked={checked} onChange={e => setChecked(e.target.checked)} className="mt-0.5" />
          <span>
            We have no receipt on record for this payment. I checked <strong className="font-mono">{entered}</strong> in the M-Pesa
            statement and it shows {fmtMoney(payment.amount, payment.currency || 'KES')} received.
          </span>
        </label>
      )}

      <div className="flex justify-end gap-2 pt-1">
        <Btn variant="ghost" className="!h-11 sm:!h-9" onClick={onClose}>Cancel</Btn>
        <Btn type="submit" className="!h-11 sm:!h-9" disabled={!canConfirm}>Confirm payment</Btn>
      </div>
    </Modal>
  );
}
