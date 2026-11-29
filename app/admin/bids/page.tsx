'use client';

import { useState } from 'react';
import { useViewState, useOnChange } from '@/lib/view-state';
import { PageShell, EmptyState, SectionCard } from '@/components/ui';
import { Pagination } from '@/components/pagination';
import { ROLES, adminGetBids, fmtMoney } from '@/lib/api';
import { useQuery } from '@/lib/query';
import { useRoleGuard } from '@/lib/auth';
import { useDebounced } from '@/lib/use-debounced';
import { PERIOD_LABEL } from '@/lib/ad-wizard';

const inputCls = 'h-11 px-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[14px] text-[color:var(--text)] outline-none focus:border-green-500/50';
const TONE: Record<string, string> = {
  won: 'bg-green-500/15 text-[color:var(--green)]', completed: 'bg-[color:var(--surface3)] text-[color:var(--muted)]',
  lost: 'bg-red-500/15 text-[color:var(--red)]', pending: 'bg-amber-500/15 text-amber-600',
  payment_failed: 'bg-red-500/15 text-[color:var(--red)]', pending_payment: 'bg-amber-500/15 text-amber-600',
};
const LABEL: Record<string, string> = { won: 'Won', completed: 'Season complete', lost: 'Lost', pending: 'Open', payment_failed: 'Payment failed', pending_payment: 'Awaiting payment' };

/** Every bid on the platform, with what was refunded and the 5% bid cost kept. */
export default function AdminBidsPage() {
  useRoleGuard([ROLES.SUPERADMIN, ROLES.ADMIN_FINANCE, ROLES.ADMIN]);
  const [scope, setScope] = useState('');
  const [status, setStatus] = useViewState('admin:bids:status', '');
  const [text, setText] = useViewState('admin:bids:text', '');
  const q = useDebounced(text, 350);
  const [page, setPage] = useViewState('admin:bids:page', 1);
  useOnChange(() => setPage(1), [scope, status, q]);

  const list = useQuery(`admin:bids:${scope}:${status}:${q}:${page}`, () => adminGetBids({ scope, status, q: q.trim(), page }), { staleTime: 10_000, keepPrevious: true });
  const rows = list.data?.data ?? [];
  const meta = list.data?.meta;

  return (
    <PageShell title="Bids & refunds">
      <div className="fluid-pad flex flex-col gap-4 pb-10">
        <div>
          <p className="text-[13px] text-[color:var(--muted)] mt-0.5 mb-0 max-w-2xl">Only 95% of a lost bid is refunded; the 5% bid cost is kept. Advertisers suspended for a violation get no refund.</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input type="search" value={text} onChange={e => setText(e.target.value)} aria-label="Search by advertiser" placeholder="Search by advertiser name or email" className={`${inputCls} sm:w-80`} />
          <select value={scope} onChange={e => setScope(e.target.value)} aria-label="Bid type" className={inputCls}><option value="">Match and league</option><option value="match">Match bids</option><option value="league">League bids</option></select>
          <select value={status} onChange={e => setStatus(e.target.value)} aria-label="Status" className={inputCls}>
            <option value="">Any status</option>{Object.entries(LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>

        {list.isLoading ? <div className="h-32 rounded-xl bg-[color:var(--surface2)] animate-pulse" aria-busy="true" />
          : list.error ? <EmptyState icon="error" title="We couldn’t load bids" subtitle={list.error.message} />
          : rows.length === 0 ? <EmptyState icon="advertisement" title="No bids found" subtitle="Try a different filter." />
          : (
          <SectionCard title={`${(meta?.total ?? rows.length).toLocaleString()} bids`} noPad>
            <div className="overflow-x-auto">
              <table data-keep="4,7" className="w-full text-[13px] min-w-[820px]">
                <caption className="sr-only">All bids</caption>
                <thead><tr className="text-left text-[12px] text-[color:var(--muted)]">
                  <th className="px-4 py-2 font-medium">Advertiser</th><th className="py-2 font-medium">For</th><th className="py-2 font-medium">Slot</th>
                  <th className="py-2 font-medium text-right">Bid</th><th className="py-2 font-medium text-right">Refunded</th><th className="py-2 font-medium text-right">Kept (5%)</th><th className="px-4 py-2 font-medium">Status</th>
                </tr></thead>
                <tbody>
                  {rows.map(b => (
                    <tr key={`${b.scope}-${b.id}`} className="border-t border-[color:var(--border)]">
                      <td className="px-4 py-2.5"><div className="text-[color:var(--text)]">{b.advertiser ?? '—'}</div><div className="text-[12px] text-[color:var(--muted)]">{b.email}</div></td>
                      <td className="py-2.5"><div className="text-[color:var(--text)]">{b.target}</div><div className="text-[12px] text-[color:var(--muted)] capitalize">{b.scope} bid</div></td>
                      <td className="py-2.5">{PERIOD_LABEL[b.period as keyof typeof PERIOD_LABEL] ?? b.period}</td>
                      <td className="py-2.5 text-right tabular-nums">{fmtMoney(b.amount)}</td>
                      <td className="py-2.5 text-right tabular-nums">{b.refunded_at ? fmtMoney(b.refund_amount) : '—'}</td>
                      <td className="py-2.5 text-right tabular-nums">{b.refunded_at ? fmtMoney(b.fee_amount) : '—'}</td>
                      <td className="px-4 py-2.5"><span className={`text-[11px] font-semibold rounded-md px-1.5 py-0.5 ${TONE[b.status] ?? ''}`}>{LABEL[b.status] ?? b.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination busy={list.isFetching} prevDisabled={page <= 1} nextDisabled={page >= (meta?.last_page ?? 1)} onPrev={() => setPage(p => Math.max(1, p - 1))} onNext={() => setPage(p => p + 1)}>
              Page {meta?.current_page ?? page} of {meta?.last_page ?? 1}
            </Pagination>
          </SectionCard>
        )}
      </div>
    </PageShell>
  );
}
