'use client';

import Link from 'next/link';
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { Btn, LinkBtn, Icon, EmptyState } from '@/components/ui';
import { Stat } from '@/components/stats-ui';
import { VettingNotice } from '@/components/vetting-notice';
import { getAdvertiserDashboard } from '@/lib/api';
import { useQuery } from '@/lib/query';
import { PERIOD_LABEL } from '@/lib/ad-wizard';
import { Section, Empty, Bar, DashboardSkeletonBlocks, compact, kes, when, shortDay } from './_parts';

/** How the advertiser's campaigns are doing, at a glance. */
export function AdvertiserOverview({ name }: { name: string }) {
  const q = useQuery('dashboard:advertiser', getAdvertiserDashboard, { staleTime: 60_000 });
  const d = q.data;

  return (
    <div className="fluid-pad flex flex-col gap-4 pb-10">
      <VettingNotice />
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <p className="text-[13px] text-[color:var(--muted)] mt-0.5 mb-0">Welcome back, {name}. Here’s how your ads are performing.</p>
        </div>
        <div className="flex gap-2">
          <Btn variant="ghost" className="!h-11 sm:!h-9" loading={q.isFetching && !q.isLoading} icon={<Icon name="refresh" size={14} />} onClick={q.refetch}>Refresh</Btn>
          <LinkBtn href="/advertisement/new" className="!h-11 sm:!h-9" icon={<Icon name="add-circle" size={15} />}>Create ad</LinkBtn>
        </div>
      </div>

      {q.isLoading ? <DashboardSkeletonBlocks />
        : q.error && !d ? (
          <div className="flex flex-col items-center gap-3">
            <EmptyState icon="error" title="Couldn’t load your dashboard" subtitle={q.error.message} />
            <Btn loading={q.isFetching} icon={<Icon name="refresh" size={14} />} onClick={q.refetch}>Try again</Btn>
          </div>
        ) : d && d.summary.ads_total === 0 ? (
          <div className="broadcast-card rounded-xl px-6 py-14 flex flex-col items-center text-center gap-3">
            <span className="w-14 h-14 rounded-full grid place-items-center bg-green-500/12 text-[color:var(--green)]"><Icon name="advertisement" size={26} /></span>
            <h2 className="text-[18px] font-semibold text-[color:var(--text)] m-0">No campaigns yet</h2>
            <p className="text-[14px] text-[color:var(--muted)] m-0 max-w-sm">Create your first ad and your results will show up here.</p>
            <LinkBtn href="/advertisement/new" size="lg" icon={<Icon name="add-circle" size={16} />}>Create ad</LinkBtn>
          </div>
        ) : d && (
          <>
            {d.attention.length > 0 && (
              <div role="status" className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
                <p className="text-[13px] text-[color:var(--text)] m-0">
                  <strong>{d.attention.length === 1 ? `“${d.attention[0].title}”` : `${d.attention.length} ads`}</strong> {d.attention.length === 1 ? 'is' : 'are'} waiting for payment and won’t play until it’s done.
                </p>
                <LinkBtn href="/advertisement" variant="outline" size="sm" className="!h-11 sm:!h-8">Go to my ads</LinkBtn>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="Ad plays" value={compact(d.summary.plays)}
                sub={d.summary.plays_7d > 0 || d.summary.plays_change_pct !== 0
                  ? `${compact(d.summary.plays_7d)} this week · ${d.summary.plays_change_pct >= 0 ? '+' : ''}${d.summary.plays_change_pct}%`
                  : 'None this week'} />
              <Stat label="Active ads" value={String(d.summary.ads_active)} sub={`${d.summary.ads_total} in total`} />
              <Stat label="Matches reached" value={String(d.value.reach.matches)} sub="where your ads played" />
              <Stat label="Total spent" value={kes(d.value.spend.total)}
                sub={d.value.spend.pending > 0 ? `${kes(d.value.spend.pending)} more is held on bids awaiting results (returned if you lose)` : 'Paid and not refunded'} />
            </div>

            {(() => {
              const v = d.value;
              const m = v.reach.matches;
              const cpv = (n: number | null) => n == null ? '—' : `KES ${n.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
              const gap = v.reach.plays_without_audience;
              return (
                <Section title="Is your money working?" subtitle="What your campaigns cost against the viewers they reached">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <Stat label="Total reach" value={v.reach.total.toLocaleString()} tone="green"
                      sub={m > 0 ? `viewers across ${m} ${m === 1 ? 'match' : 'matches'}` : 'No audience recorded yet'} />
                    <Stat label="Cost per viewer" value={cpv(v.efficiency.cost_per_viewer)}
                      sub={v.efficiency.cost_per_viewer != null ? `${kes(v.spend.total)} spent ÷ ${v.reach.total.toLocaleString()} viewers` : 'Needs spend and reach'} />
                    <Stat label="Cost per 1,000 viewers" value={cpv(v.efficiency.cost_per_1000_viewers)} sub="the usual advertising yardstick" />
                  </div>
                  {v.reach.total > 0 && (
                    <>
                      <div className="flex flex-wrap gap-x-5 gap-y-1 mt-3 text-[12px] text-[color:var(--muted)]">
                        {Object.entries(v.reach.by_platform).map(([name, p]) => (
                          <span key={name} className="capitalize">{name}: <strong className="text-[color:var(--text)] tabular-nums">{p.viewers.toLocaleString()}</strong></span>
                        ))}
                      </div>
                      <p className="text-[12px] text-[color:var(--muted)] mt-2 mb-0">
Reach is the largest audience watching on each platform while your ads played, added up across matches. It is not de-duplicated: platforms do not say who watched, so someone who watched two matches is counted twice.{gap > 0 ? ` ${gap} ${gap === 1 ? 'play has' : 'plays have'} no audience recorded and ${gap === 1 ? 'is' : 'are'} not counted.` : ''}
                      </p>
                    </>
                  )}
                </Section>
              );
            })()}

            <Section title="Last 14 days" subtitle="Ad plays per day">
              <div className="h-60" role="img" aria-label="Line chart of ad plays over the last 14 days">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={d.trend} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                    <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="date" tickFormatter={shortDay} tick={{ fontSize: 11, fill: 'var(--muted)' }} tickLine={false} axisLine={false} minTickGap={24} />
                    <YAxis tick={{ fontSize: 11, fill: 'var(--muted)' }} tickLine={false} axisLine={false} allowDecimals={false} width={48} tickFormatter={(v) => compact(Number(v))} />
                    <Tooltip labelFormatter={(l) => shortDay(String(l))} contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }} />
                    <Line type="monotone" dataKey="plays" name="Ad plays" stroke="var(--green)" strokeWidth={2} dot={false} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
              <div className="flex gap-4 text-[12px] text-[color:var(--muted)] mt-1">
                <span className="flex items-center gap-1.5"><span className="w-3 h-0.5 bg-[color:var(--green)]" aria-hidden="true" />Ad plays</span>
              </div>
            </Section>

            <div className="grid gap-4 lg:grid-cols-2">
              <Section title="Best performing ads" subtitle="By times played"
                action={<Link href="/advertisement" className="text-[12px] text-[color:var(--green)] underline min-h-[44px] sm:min-h-0 inline-flex items-center">All ads</Link>}>
                {d.top_ads.length === 0 ? <Empty>No data yet.</Empty> : (
                  <ul className="flex flex-col gap-3 m-0 p-0 list-none">
                    {d.top_ads.map(a => (
                      <li key={a.id}>
                        <Link href={`/advertisement/${a.id}`} className="block no-underline rounded-lg py-1 group">
                          <div className="flex items-baseline justify-between gap-3">
                            <span className="text-[14px] font-medium text-[color:var(--text)] truncate group-hover:underline">{a.title}</span>
                            <span className="text-[13px] tabular-nums text-[color:var(--text)] shrink-0">{compact(a.plays)}</span>
                          </div>
                          <Bar value={a.plays} max={d.top_ads[0].plays} label={`${a.plays} plays`} />
                          <div className="text-[12px] text-[color:var(--muted)] mt-1">
                            {a.matches} {a.matches === 1 ? 'match' : 'matches'} · {a.plays.toLocaleString()} {a.plays === 1 ? 'play' : 'plays'} · {a.campaign_type === 'bid' ? 'Bid' : 'General'}
                          </div>
                          <div className="text-[12px] text-[color:var(--muted)] mt-0.5 tabular-nums">
                            {a.reach > 0 ? `${a.reach.toLocaleString()} viewers reached` : 'No audience recorded yet'}
                            {a.cost_per_viewer != null ? ` · KES ${a.cost_per_viewer.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })} per viewer` : ''}
                          </div>
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>

              <Section title="Slots you’ve won" subtitle="Upcoming matches">
                {d.upcoming_slots.length === 0 ? <Empty>No upcoming slots yet. Bid on a match to appear here.</Empty> : (
                  <ul className="flex flex-col divide-y divide-[color:var(--border)] m-0 p-0 list-none">
                    {d.upcoming_slots.map((s, i) => (
                      <li key={`${s.match_id}-${s.period}-${i}`} className="py-2.5 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="text-[14px] text-[color:var(--text)] truncate">{s.home} vs {s.away}</div>
                          <div className="text-[12px] text-[color:var(--muted)]">{when(s.date)} · {PERIOD_LABEL[s.period]}{s.slot_rank ? ` · #${s.slot_rank}` : ''}</div>
                        </div>
                        <span className="text-[13px] tabular-nums text-[color:var(--text)] shrink-0">{kes(s.amount)}</span>
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
            </div>

            <div className="grid gap-4 lg:grid-cols-3">
              <Section title="Your ads" subtitle={`${d.summary.ads_total} in total`}>
                <dl className="grid grid-cols-2 gap-x-4 gap-y-2 m-0 text-[13px]">
                  {([['Active', d.summary.ads_active], ['Paused', d.summary.ads_paused], ['Awaiting payment', d.summary.ads_pending], ['Expired', d.summary.ads_expired]] as const).map(([k, v]) => (
                    <div key={k} className="flex justify-between gap-2"><dt className="text-[color:var(--muted)]">{k}</dt><dd className="m-0 font-medium text-[color:var(--text)] tabular-nums">{v}</dd></div>
                  ))}
                </dl>
                <p className="text-[12px] text-[color:var(--muted)] mt-3 mb-0">Reached {d.summary.matches_reached} {d.summary.matches_reached === 1 ? 'match' : 'matches'}</p>
              </Section>

              <Section title="Bids" subtitle={d.bids.total === 0 ? 'No bids yet' : `${d.bids.win_rate_pct}% win rate`}>
                {d.bids.total === 0 ? <Empty>You haven’t placed a bid.</Empty> : (
                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2 m-0 text-[13px]">
                    {([['Won', d.bids.won], ['Lost', d.bids.lost], ['Waiting', d.bids.pending], ['Refunded', d.bids.refunded]] as const).map(([k, v]) => (
                      <div key={k} className="flex justify-between gap-2"><dt className="text-[color:var(--muted)]">{k}</dt><dd className="m-0 font-medium text-[color:var(--text)] tabular-nums">{v}</dd></div>
                    ))}
                    <div className="col-span-2 flex justify-between gap-2 pt-2 mt-1 border-t border-[color:var(--border)]"><dt className="text-[color:var(--muted)]">Value of won slots</dt><dd className="m-0 font-medium text-[color:var(--text)] tabular-nums">{kes(d.bids.won_value)}</dd></div>
                  </dl>
                )}
              </Section>

              <Section title="Where your ads play" subtitle="Ad plays by slot">
                {d.by_period.length === 0 ? <Empty>No plays yet.</Empty> : (
                  <ul className="flex flex-col gap-3 m-0 p-0 list-none">
                    {d.by_period.map(p => (
                      <li key={p.period}>
                        <div className="flex justify-between gap-3 text-[13px]"><span className="text-[color:var(--text)]">{PERIOD_LABEL[p.period as keyof typeof PERIOD_LABEL] ?? p.period}</span><span className="tabular-nums text-[color:var(--muted)]">{compact(p.count)}</span></div>
                        <Bar value={p.count} max={d.by_period[0].count} label={`${p.count} plays`} />
                      </li>
                    ))}
                  </ul>
                )}
              </Section>
            </div>
          </>
        )}
    </div>
  );
}
