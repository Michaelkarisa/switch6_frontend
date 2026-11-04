'use client';

import Link from 'next/link';
import { ResponsiveContainer, BarChart, Bar as RBar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { Btn, LinkBtn, Icon, EmptyState, StatusBadge } from '@/components/ui';
import { Stat } from '@/components/stats-ui';
import { getBroadcasterDashboard, type BroadcasterMatchRow } from '@/lib/api';
import { useQuery } from '@/lib/query';
import { Section, Empty, DashboardSkeletonBlocks, compact, kes, when, shortDay } from './_parts';

const href = (m: BroadcasterMatchRow) => (m.status === 'completed' ? `/matches/${m.id}/analytics` : `/matches/${m.id}/lineup`);

function MatchRow({ m, showViews = true }: { m: BroadcasterMatchRow; showViews?: boolean }) {
  return (
    <li>
      <Link href={href(m)} className="flex items-center gap-3 py-2.5 min-h-[56px] no-underline rounded-lg group">
        <div className="flex-1 min-w-0">
          <div className="text-[14px] text-[color:var(--text)] truncate group-hover:underline">{m.home ?? '—'} vs {m.away ?? '—'}</div>
          <div className="text-[12px] text-[color:var(--muted)] truncate">{[m.league, when(m.date)].filter(Boolean).join(' · ')}</div>
        </div>
        {m.score && <span className="text-[14px] font-bold tabular-nums text-[color:var(--text)]">{m.score.home} – {m.score.away}</span>}
        {showViews && m.views > 0 && <span className="text-[12px] text-[color:var(--muted)] tabular-nums hidden sm:inline">{compact(m.views)} viewers</span>}
        <StatusBadge status={m.status as any} />
      </Link>
    </li>
  );
}

/** A broadcaster's matches, audience and earnings at a glance. */
export function BroadcasterOverview({ name }: { name: string }) {
  const q = useQuery('dashboard:broadcaster', getBroadcasterDashboard, { staleTime: 60_000 });
  const d = q.data;

  return (
    <div className="fluid-pad flex flex-col gap-4 pb-10">
      <div className="flex items-start justify-between flex-wrap gap-3">
        <div>
          <h1 className="text-[22px] font-semibold tracking-[-0.03em] text-[color:var(--text)] m-0">Broadcast overview</h1>
          <p className="text-[13px] text-[color:var(--muted)] mt-0.5 mb-0">Welcome back, {name}. Here’s where your broadcasts stand.</p>
        </div>
        <div className="flex gap-2">
          <Btn variant="ghost" className="!h-11 sm:!h-9" loading={q.isFetching && !q.isLoading} icon={<Icon name="refresh" size={14} />} onClick={q.refetch}>Refresh</Btn>
          <LinkBtn href="/matches/create" className="!h-11 sm:!h-9" icon={<Icon name="add-circle" size={15} />}>Create match</LinkBtn>
        </div>
      </div>

      {q.isLoading ? <DashboardSkeletonBlocks />
        : q.error && !d ? (
          <div className="flex flex-col items-center gap-3">
            <EmptyState icon="error" title="Couldn’t load your dashboard" subtitle={q.error.message} />
            <Btn loading={q.isFetching} icon={<Icon name="refresh" size={14} />} onClick={q.refetch}>Try again</Btn>
          </div>
        ) : d && d.summary.matches_total === 0 ? (
          <div className="broadcast-card rounded-xl px-6 py-14 flex flex-col items-center text-center gap-3">
            <span className="w-14 h-14 rounded-full grid place-items-center bg-green-500/12 text-[color:var(--green)]"><Icon name="soccer" size={26} /></span>
            <h2 className="text-[18px] font-semibold text-[color:var(--text)] m-0">Schedule your first match</h2>
            <p className="text-[14px] text-[color:var(--muted)] m-0 max-w-sm">Your audience, results and earnings will appear here once you start broadcasting.</p>
            <LinkBtn href="/matches/create" size="lg" icon={<Icon name="add-circle" size={16} />}>Create match</LinkBtn>
          </div>
        ) : d && (
          <>
            {d.plan && d.plan.days_left !== null && d.plan.days_left <= 7 && (
              <div role="status" className="rounded-xl border border-amber-500/40 bg-amber-500/10 px-4 py-3 flex items-center justify-between gap-3 flex-wrap">
                <p className="text-[13px] text-[color:var(--text)] m-0">Your <strong>{d.plan.name}</strong> plan {d.plan.days_left === 0 ? 'ends today' : `ends in ${d.plan.days_left} day${d.plan.days_left === 1 ? '' : 's'}`}.</p>
                <LinkBtn href="/payment" variant="outline" size="sm" className="!h-11 sm:!h-8">Renew</LinkBtn>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="Live now" value={d.summary.live} tone={d.summary.live > 0 ? 'green' : 'none'} sub={`${d.summary.scheduled} upcoming`} />
              <Stat label="Total viewers" value={compact(d.summary.total_views)} sub={`across ${d.summary.matches_total} matches`} />
              <Stat label={d.earnings.enabled ? 'Ad earnings' : 'Ad earnings (off)'} value={kes(d.earnings.total_earned)}
                sub={`${kes(d.earnings.earned_this_month)} this month`} />
              {d.plan
                ? <Stat label="Plan" value={d.plan.name ?? '—'} wrap sub={d.plan.days_left === null ? 'No expiry' : `${d.plan.days_left} days left${d.plan.quality ? ` · ${d.plan.quality}p` : ''}`} />
                : <Stat label="Plan" value="None" sub={<Link href="/payment" className="text-[color:var(--green)] underline">Choose a plan</Link>} />}
            </div>

            <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
              <Section title="Live and upcoming" subtitle="Your next matches"
                action={<Link href="/matches" className="text-[12px] text-[color:var(--green)] underline min-h-[44px] sm:min-h-0 inline-flex items-center">All matches</Link>}>
                {d.upcoming.length === 0
                  ? <Empty>Nothing scheduled. <Link href="/matches/create" className="text-[color:var(--green)] underline">Create a match</Link></Empty>
                  : <ul className="flex flex-col divide-y divide-[color:var(--border)] m-0 p-0 list-none">{d.upcoming.map(m => <MatchRow key={m.id} m={m} />)}</ul>}
              </Section>

              <Section title="Audience by match" subtitle="Viewers at the end of each recent match">
                {d.recent_performance.length === 0 ? <Empty>Results will show once matches finish.</Empty> : (
                  <div className="h-56" role="img" aria-label="Bar chart of viewers for your recent matches">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={d.recent_performance} margin={{ top: 8, right: 4, bottom: 0, left: 0 }}>
                        <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" vertical={false} />
                        <XAxis dataKey="date" tickFormatter={(v) => (v ? shortDay(v) : '')} tick={{ fontSize: 11, fill: 'var(--muted)' }} tickLine={false} axisLine={false} minTickGap={16} />
                        <YAxis tick={{ fontSize: 11, fill: 'var(--muted)' }} tickLine={false} axisLine={false} allowDecimals={false} width={48} tickFormatter={(v) => compact(Number(v))} />
                        <Tooltip formatter={(v) => [Number(v).toLocaleString(), 'Viewers']} labelFormatter={(_, p) => p?.[0]?.payload?.label ?? ''}
                          contentStyle={{ background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8, fontSize: 12 }} />
                        <RBar dataKey="views" fill="var(--green)" radius={[4, 4, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </Section>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <Section title="Recent results">
                {d.recent_results.length === 0 ? <Empty>No finished matches yet.</Empty>
                  : <ul className="flex flex-col divide-y divide-[color:var(--border)] m-0 p-0 list-none">{d.recent_results.slice(0, 5).map(m => <MatchRow key={m.id} m={m} />)}</ul>}
              </Section>
              <Section title="Most watched" subtitle="Your top matches by viewers">
                {d.top_matches.length === 0 ? <Empty>No viewer data yet.</Empty>
                  : <ul className="flex flex-col divide-y divide-[color:var(--border)] m-0 p-0 list-none">{d.top_matches.map(m => <MatchRow key={m.id} m={m} />)}</ul>}
              </Section>
            </div>

            <Section title="Your setup">
              <dl className="grid grid-cols-2 sm:grid-cols-5 gap-x-4 gap-y-3 m-0">
                {([['Matches', d.summary.matches_total], ['Completed', d.summary.completed], ['This month', d.summary.matches_this_month], ['Clubs', d.summary.clubs], ['Leagues', d.summary.leagues]] as const).map(([k, v]) => (
                  <div key={k}><dt className="text-[12px] text-[color:var(--muted)]">{k}</dt><dd className="m-0 text-[18px] font-semibold text-[color:var(--text)] tabular-nums">{v}</dd></div>
                ))}
              </dl>
              <div className="mt-3 flex gap-2 flex-wrap">
                <LinkBtn href="/clubs/manage" variant="secondary" size="sm" className="!h-11 sm:!h-8">Clubs and leagues</LinkBtn>
                <LinkBtn href="/revenue" variant="secondary" size="sm" className="!h-11 sm:!h-8">Revenue details</LinkBtn>
              </div>
            </Section>
          </>
        )}
    </div>
  );
}
