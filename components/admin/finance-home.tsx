'use client';

import Link from 'next/link';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { PageShell, EmptyState, SectionCard, Btn, Icon } from '@/components/ui';
import { Stat } from '@/components/stats-ui';
import { adminGetFinanceDashboard, fmtMoney } from '@/lib/api';
import { useQuery } from '@/lib/query';

const n = (v: number | string | null | undefined) => Number(v ?? 0).toLocaleString();

function Todo({ href, label, count, tone }: { href: string; label: string; count: number; tone: 'amber' | 'red' | 'blue' }) {
  const color = { amber: 'bg-amber-500/12 border-amber-500/40', red: 'bg-red-500/12 border-red-500/40', blue: 'bg-blue-500/12 border-blue-500/40' }[tone];
  return (
    <Link href={href} className={`flex items-center justify-between gap-3 rounded-xl border px-4 min-h-[56px] no-underline ${count > 0 ? color : 'border-[color:var(--border)] bg-[color:var(--surface)]'}`}>
      <span className="text-[13px] text-[color:var(--text)]">{label}</span>
      <span className="text-[18px] font-semibold tabular-nums text-[color:var(--text)]">{count}</span>
    </Link>
  );
}

/** Finance admin's home: money in, money back, subscriptions, ads, bids and the vetting queue. */
export function FinanceHome() {
  const q = useQuery('admin:finance-dashboard', adminGetFinanceDashboard, { staleTime: 30_000 });
  const d = q.data;

  return (
    <PageShell title="Finance overview">
      <div className="fluid-pad flex flex-col gap-4 pb-10">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-[22px] font-semibold tracking-[-0.03em] text-[color:var(--text)] m-0">Finance overview</h1>
            <p className="text-[13px] text-[color:var(--muted)] mt-0.5 mb-0">Revenue, refunds, subscriptions, ads, bids and advertiser vetting.</p>
          </div>
          <Btn variant="ghost" className="!h-11 sm:!h-9" loading={q.isFetching} icon={<Icon name="refresh" size={14} />} onClick={() => q.refetch()}>Refresh</Btn>
        </div>

        {q.isLoading ? <div className="h-48 rounded-xl bg-[color:var(--surface2)] animate-pulse" aria-busy="true" />
          : q.error || !d ? <EmptyState icon="error" title="We couldn’t load the finance overview" subtitle={q.error?.message} />
          : (
          <>
            <section aria-label="Needs your attention" className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
              <Todo href="/admin/advertisers" label="Advertisers to vet" count={d.vetting.pending} tone="amber" />
              <Todo href="/admin/advertisers" label="Licences to verify" count={d.vetting.license_pending} tone="amber" />
              <Todo href="/admin/advertisers" label="League applications" count={d.vetting.league_applications} tone="blue" />
              <Todo href="/admin/payments" label="Failed payments (7 days)" count={d.payments.failed_7d} tone="red" />
            </section>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="Revenue today" value={fmtMoney(d.revenue.today)} tone="green" />
              <Stat label="This month" value={fmtMoney(d.revenue.this_month)} sub={`${fmtMoney(d.revenue.total)} all time`} />
              <Stat label="Refunded" value={fmtMoney(d.revenue.refunded)} sub="paid back to advertisers" />
              <Stat label="Bid cost kept" value={fmtMoney(d.revenue.bid_cost_kept)} sub="5% of refunded bids" />
            </div>

            <SectionCard title="Revenue, last 14 days">
              <div className="p-3 h-56" role="img" aria-label="Bar chart of daily revenue for the last 14 days">
                {d.revenue.by_day.length === 0 ? <p className="m-0 text-[13px] text-[color:var(--muted)]">No payments in the last 14 days.</p> : (
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={d.revenue.by_day} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                      <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                      <XAxis dataKey="date" tickFormatter={(v: string) => v.slice(5)} tick={{ fill: 'var(--muted)', fontSize: 11 }} />
                      <YAxis tick={{ fill: 'var(--muted)', fontSize: 11 }} width={48} />
                      <Tooltip formatter={(v: unknown) => [fmtMoney(Number(v ?? 0)), 'Revenue']} />
                      <Bar dataKey="total" fill="var(--green)" radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                )}
              </div>
            </SectionCard>

            <div className="grid gap-4 lg:grid-cols-2">
              <SectionCard title="Subscriptions" subtitle={`${d.subscriptions.active} active · ${d.subscriptions.expiring_7d} expiring within 7 days`}>
                <ul className="m-0 p-4 list-none flex flex-col gap-2 text-[13px]">
                  {Object.entries(d.subscriptions.by_plan).map(([plan, count]) => (
                    <li key={plan} className="flex justify-between"><span className="text-[color:var(--text)]">{plan}</span><span className="tabular-nums text-[color:var(--muted)]">{count}</span></li>
                  ))}
                  <li className="flex justify-between border-t border-[color:var(--border)] pt-2"><span>New this month</span><span className="tabular-nums">{d.subscriptions.new_this_month}</span></li>
                </ul>
              </SectionCard>

              <SectionCard title="Ads" subtitle={`${d.ads.active} on air · ${d.ads.pending} awaiting payment · ${d.ads.stopped} stopped`}>
                <ul className="m-0 p-4 list-none flex flex-col gap-2 text-[13px]">
                  {Object.entries(d.ads.by_type).map(([type, count]) => (
                    <li key={type} className="flex justify-between"><span className="text-[color:var(--text)] capitalize">{type}</span><span className="tabular-nums text-[color:var(--muted)]">{count}</span></li>
                  ))}
                </ul>
              </SectionCard>
            </div>

            <SectionCard title="Bids" subtitle={`${fmtMoney(d.bids.value_open)} still open`}>
              <div className="p-4 grid gap-3 sm:grid-cols-2">
                {(['match', 'league'] as const).map(k => (
                  <div key={k} className="rounded-xl border border-[color:var(--border)] p-3">
                    <div className="text-[13px] font-semibold text-[color:var(--text)] capitalize mb-2">{k} bids</div>
                    <div className="grid grid-cols-4 gap-2 text-center text-[12px] text-[color:var(--muted)]">
                      {([['won', 'Won'], ['lost', 'Lost'], ['pending', 'Open'], ['failed', 'Failed']] as const).map(([key, label]) => (
                        <div key={key}><div className="text-[18px] font-semibold tabular-nums text-[color:var(--text)]">{d.bids[k][key]}</div>{label}</div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
              <div className="px-4 pb-4"><Link href="/admin/bids" className="text-[13px] text-[color:var(--green)]">See every bid and refund →</Link></div>
            </SectionCard>

            <div className="grid gap-4 lg:grid-cols-2">
              <SectionCard title="Waiting longest for vetting" noPad>
                {d.vetting.oldest_waiting.length === 0 ? <p className="p-4 m-0 text-[13px] text-[color:var(--muted)]">Nobody is waiting. 🎉</p> : d.vetting.oldest_waiting.map(a => (
                  <Link key={a.id} href="/admin/advertisers" className="flex items-center justify-between gap-3 px-4 py-2.5 border-b last:border-b-0 border-[color:var(--border)] text-[13px] no-underline hover:bg-[color:var(--surface2)]">
                    <span className="min-w-0"><span className="block text-[color:var(--text)] truncate">{a.business_name}</span><span className="block text-[12px] text-[color:var(--muted)] capitalize">{a.category}</span></span>
                    <span className="text-[12px] text-[color:var(--muted)] shrink-0">{new Date(a.created_at).toLocaleDateString()}</span>
                  </Link>
                ))}
              </SectionCard>

              <SectionCard title="Recent payments" noPad>
                {d.payments.recent.length === 0 ? <p className="p-4 m-0 text-[13px] text-[color:var(--muted)]">No payments yet.</p> : d.payments.recent.map(p => (
                  <div key={p.id} className="flex items-center justify-between gap-3 px-4 py-2.5 border-b last:border-b-0 border-[color:var(--border)] text-[13px]">
                    <span className="min-w-0"><span className="block text-[color:var(--text)] truncate">{p.user?.name ?? 'User'}</span><span className="block text-[12px] text-[color:var(--muted)] capitalize">{p.type} · {p.status}</span></span>
                    <span className="tabular-nums text-[color:var(--text)] shrink-0">{fmtMoney(p.amount)}</span>
                  </div>
                ))}
              </SectionCard>
            </div>
            <p className="text-[12px] text-[color:var(--muted)] m-0">{n(d.payments.pending)} payments are waiting for M-Pesa confirmation.</p>
          </>
        )}
      </div>
    </PageShell>
  );
}
