'use client';


import { useViewState, useOnChange } from '@/lib/view-state';
import { PageShell, EmptyState, SectionCard, Btn, Icon, LinkBtn } from '@/components/ui';
import { Stat } from '@/components/stats-ui';
import { Pagination } from '@/components/pagination';
import { ROLES, getAdvertiserBids, fmtMoney, type BidGroup, type AdvertiserBidRow } from '@/lib/api';
import { useQuery } from '@/lib/query';
import { useRoleGuard } from '@/lib/auth';
import { PERIOD_LABEL } from '@/lib/ad-wizard';

const TABS: { key: '' | BidGroup; label: string }[] = [
  { key: '', label: 'All' }, { key: 'won', label: 'Won' }, { key: 'lost', label: 'Lost' }, { key: 'pending', label: 'Open' }, { key: 'failed', label: 'Payment failed' },
];
const STATUS: Record<string, { label: string; cls: string }> = {
  won:             { label: 'Won',             cls: 'bg-green-500/15 text-[color:var(--green)]' },
  completed:       { label: 'Season complete', cls: 'bg-[color:var(--surface3)] text-[color:var(--muted)]' },
  lost:            { label: 'Lost',            cls: 'bg-red-500/15 text-[color:var(--red)]' },
  pending:         { label: 'Bidding open',    cls: 'bg-amber-500/15 text-amber-600' },
  pending_payment: { label: 'Awaiting payment', cls: 'bg-amber-500/15 text-amber-600' },
  payment_failed:  { label: 'Payment failed',  cls: 'bg-red-500/15 text-[color:var(--red)]' },
};

/** What happened to the money on this bid, in plain words. */
function refundNote(b: AdvertiserBidRow, feePercent: number): string | null {
  // Full refund of the bid = new policy (fee charged on top). Anything less is an older bid on the 95% rule.
  if (b.refunded_at) return b.refund_amount >= b.amount
    ? `${fmtMoney(b.refund_amount)} refunded in full · ${fmtMoney(b.fee_amount)} processing fee kept`
    : `${fmtMoney(b.refund_amount)} refunded · ${fmtMoney(b.fee_amount)} (${feePercent}%) bid cost kept`;
  if (b.status === 'lost' && b.expected_refund != null) return b.expected_refund >= b.amount
    ? `${fmtMoney(b.expected_refund)} will be refunded in full · ${fmtMoney(b.expected_fee ?? 0)} processing fee is not refundable`
    : `${fmtMoney(b.expected_refund)} will be refunded · ${fmtMoney(b.expected_fee ?? 0)} (${feePercent}%) is the bid cost`;
  if (b.status === 'payment_failed') return 'Nothing was charged';
  return null;
}

/** "Bids on my ads": every bid placed, the ones that won and the ones that didn't, with refund detail. */
export default function AdvertiserBids() {
  useRoleGuard([ROLES.ADVERTISER]);
  const [tab, setTab] = useViewState<'' | BidGroup>('adv:bids:tab', '');
  const [page, setPage] = useViewState('adv:bids:page', 1);
  useOnChange(() => setPage(1), [tab]);

  const q = useQuery(`advertiser:bids:${tab}:${page}`, () => getAdvertiserBids(tab || undefined, page), { staleTime: 15_000, keepPrevious: true });
  const d = q.data;

  return (
    <PageShell title="Bids on my ads">
      <div className="fluid-pad flex flex-col gap-4 pb-10">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <p className="text-[13px] text-[color:var(--muted)] mt-0.5 mb-0 max-w-2xl">
              Every bid you placed on matches and leagues. If a bid doesn’t win, your full bid is refunded. The {d?.feePercent ?? 5}% processing fee you pay on top of each bid is not refundable.
            </p>
          </div>
          <LinkBtn href="/advertisement/new" className="!h-11 sm:!h-9" icon={<Icon name="add-circle" size={15} />}>New bid</LinkBtn>
        </div>

        {d && (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Stat label="Bid value" value={fmtMoney(d.totals.bid_value)} sub={`${d.counts.all} bids`} />
            <Stat label="Won" value={d.counts.won} tone="green" />
            <Stat label="Refunded" value={fmtMoney(d.totals.refunded)} sub={`${d.counts.lost} lost bids`} />
            <Stat label="Processing fees" value={fmtMoney(d.totals.bid_cost_kept)} sub={`${d.feePercent}% on each paid bid`} />
          </div>
        )}

        <div role="tablist" aria-label="Bid status" className="flex gap-1 p-1 bg-[color:var(--surface2)] rounded-xl self-start max-w-full overflow-x-auto">
          {TABS.map(t => (
            <button key={t.label} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
              className={`whitespace-nowrap px-3.5 h-11 sm:h-8 rounded-lg text-[13px] font-medium cursor-pointer border-none ${tab === t.key ? 'bg-[color:var(--surface)] text-[color:var(--text)] shadow-sm' : 'bg-transparent text-[color:var(--muted)]'}`}>
              {t.label}{d ? <span className="ml-1.5 text-[11px] tabular-nums rounded-full bg-[color:var(--surface3)] px-1.5 py-0.5">{d.counts[t.key || 'all']}</span> : null}
            </button>
          ))}
        </div>

        {q.isLoading ? <div className="flex flex-col gap-2" aria-busy="true">{[0, 1, 2].map(i => <div key={i} className="h-20 rounded-xl bg-[color:var(--surface2)] animate-pulse" />)}</div>
          : q.error ? (
            <div className="flex flex-col items-center gap-3">
              <EmptyState icon="error" title="We couldn’t load your bids" subtitle={q.error.message} />
              <Btn onClick={() => q.refetch()} icon={<Icon name="refresh" size={14} />}>Try again</Btn>
            </div>
          ) : !d || d.rows.length === 0 ? <EmptyState icon="advertisement" title={tab ? 'No bids here' : 'No bids yet'} subtitle={tab ? 'Try another tab.' : 'Bid for a match or sponsor a league to get started.'} />
          : (
          <SectionCard title={`${d.total} ${d.total === 1 ? 'bid' : 'bids'}`} noPad>
            <ul className="m-0 p-0 list-none">
              {d.rows.map(b => {
                const st = STATUS[b.status] ?? { label: b.status, cls: 'bg-[color:var(--surface3)]' };
                const note = refundNote(b, d.feePercent);
                return (
                  <li key={`${b.scope}-${b.id}`} className="flex flex-col gap-1.5 px-4 py-3 border-b last:border-b-0 border-[color:var(--border)] sm:flex-row sm:items-center sm:gap-4">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[14px] font-medium text-[color:var(--text)] truncate">{b.target}</span>
                        <span className="text-[11px] text-[color:var(--muted)] capitalize">{b.scope} bid</span>
                      </div>
                      <div className="text-[12px] text-[color:var(--muted)]">
                        {PERIOD_LABEL[b.period]}{b.match_date ? ` · ${b.match_date}` : ''}{b.ad ? ` · ${b.ad.title}` : ''}{b.slot_rank ? ` · place #${b.slot_rank}` : ''}
                      </div>
                      {note && <div className="text-[12px] text-[color:var(--text2)] mt-0.5">{note}</div>}
                    </div>
                    <div className="flex items-center gap-3 sm:justify-end">
                      <span className="text-[14px] font-semibold tabular-nums text-[color:var(--text)]">{fmtMoney(b.amount)}</span>
                      <span className={`text-[11px] font-semibold rounded-md px-2 py-0.5 whitespace-nowrap ${st.cls}`}>{st.label}</span>
                    </div>
                  </li>
                );
              })}
            </ul>
            <Pagination busy={q.isFetching} prevDisabled={page <= 1} nextDisabled={page >= d.lastPage} onPrev={() => setPage(p => Math.max(1, p - 1))} onNext={() => setPage(p => p + 1)}>
              Page {d.page} of {d.lastPage}
            </Pagination>
          </SectionCard>
        )}
      </div>
    </PageShell>
  );
}
