'use client';

import { useParams } from 'next/navigation';
import { ResponsiveContainer, LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid, Legend } from 'recharts';
import { PageShell, EmptyState, SectionCard, Btn, Icon } from '@/components/ui';
import { Stat } from '@/components/stats-ui';
import { ROLES, fmtMoney } from '@/lib/api/core';
import { getLeagueCampaignAnalytics, type LeagueCampaignAnalytics } from '@/lib/api/league';
import { useQuery } from '@/lib/query';
import { useRoleGuard } from '@/lib/auth';
import { PERIOD_LABEL } from '@/lib/ad-wizard';

const num = (n: number | string | null | undefined) => Number(n ?? 0).toLocaleString();
const BID_STATUS: Record<string, string> = { won: 'Won', completed: 'Season complete', pending: 'Awaiting result', lost: 'Lost', pending_payment: 'Awaiting payment', refunded: 'Refunded' };

/** One league campaign: season progress, what each slot delivered, which matches it reached. */
export default function LeagueCampaignDetail() {
  useRoleGuard([ROLES.ADVERTISER, ROLES.SUPERADMIN, ROLES.ADMIN_FINANCE, ROLES.ADMIN]);
  const { id } = useParams<{ id: string }>();
  const q = useQuery(`league-campaign:${id}`, () => getLeagueCampaignAnalytics(id), { staleTime: 30_000 });
  const d: LeagueCampaignAnalytics | undefined = q.data;

  if (q.isLoading) return <PageShell title="League campaign"><div className="fluid-pad h-40 rounded-xl bg-[color:var(--surface2)] animate-pulse" aria-busy="true" /></PageShell>;
  if (q.error || !d) return (
    <PageShell title="League campaign">
      <div className="fluid-pad flex flex-col items-center gap-3">
        <EmptyState icon="error" title="We couldn’t open this campaign" subtitle={q.error?.message || 'It may not be a league campaign, or it isn’t yours.'} />
        <Btn onClick={() => q.refetch()} icon={<Icon name="refresh" size={14} />}>Try again</Btn>
      </div>
    </PageShell>
  );

  const { campaign: c, summary: s } = d;
  const chartTone = { grid: 'var(--border)', text: 'var(--muted)' };

  return (
    <PageShell title={c.title}>
      <div className="fluid-pad flex flex-col gap-4 pb-10">
        <header>
          <h1 className="text-[22px] font-semibold tracking-[-0.03em] text-[color:var(--text)] m-0 break-words">{c.title}</h1>
          <p className="text-[13px] text-[color:var(--muted)] m-0 mt-0.5">
            League sponsorship · {c.leagues.join(', ')} · runs through the whole season{c.status === 'completed' ? ' (finished)' : ''}
          </p>
        </header>

        <section aria-label="Season progress" className="broadcast-card rounded-xl p-4">
          <div className="flex justify-between text-[13px] text-[color:var(--text)] mb-1.5">
            <span className="font-semibold">Season progress</span><span>{s.matches_played} of {s.matches_total} matches played · {s.season_progress}%</span>
          </div>
          <div className="h-2.5 rounded-full bg-[color:var(--surface3)] overflow-hidden" role="progressbar" aria-valuenow={s.season_progress} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full bg-[color:var(--green)]" style={{ width: `${s.season_progress}%` }} />
          </div>
          <p className="text-[12px] text-[color:var(--muted)] mt-2 mb-0">Your ad has appeared in {s.matches_reached} {s.matches_reached === 1 ? 'match' : 'matches'} so far, and keeps playing in new matches added to the league until the season ends.</p>
        </section>

        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat label="Impressions" value={num(s.impressions)} sub="times your ad went on air" />
          <Stat label="Audience reached" value={num(s.views)} sub={`${num(s.avg_views_per_match)} per match`} />
          <Stat label="Completion rate" value={`${s.completion_rate}%`} sub={`${num(s.completions)} of ${num(s.plays)} plays`} />
          <Stat label="Cost per 1,000 views" value={fmtMoney(s.cost_per_1000_views)} sub={`${fmtMoney(s.spend)} invested`} />
        </div>

        <SectionCard title="By league" subtitle="Each league is its own season">
          <ul className="m-0 p-0 list-none divide-y divide-[color:var(--border)]">
            {d.leagues.map(l => (
              <li key={l.league_id} className="p-4 flex flex-col gap-3">
                <div className="flex items-baseline justify-between gap-2 flex-wrap">
                  <h3 className="text-[14px] font-semibold text-[color:var(--text)] m-0">{l.name}</h3>
                  <span className="text-[12px] text-[color:var(--muted)]">
                    {l.season_finished ? 'Season complete' : `${l.matches_upcoming} upcoming${l.matches_live ? ` · ${l.matches_live} live` : ''}`} · {l.matches_played}/{l.matches_total} played
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[color:var(--surface3)] overflow-hidden"><div className="h-full bg-[color:var(--green)]" style={{ width: `${l.season_progress}%` }} /></div>
                <div className="overflow-x-auto">
                  <table className="w-full text-[13px] min-w-[560px]">
                    <thead><tr className="text-left text-[12px] text-[color:var(--muted)]">
                      <th className="py-1.5 pr-2 font-medium">Slot</th><th className="py-1.5 pr-2 font-medium">Your bid</th><th className="py-1.5 pr-2 font-medium">Place</th>
                      <th className="py-1.5 pr-2 font-medium">Impressions</th><th className="py-1.5 pr-2 font-medium">Audience</th><th className="py-1.5 font-medium">Result</th>
                    </tr></thead>
                    <tbody>
                      {l.periods.map(p => (
                        <tr key={p.period} className="border-t border-[color:var(--border)]">
                          <td className="py-2 pr-2 text-[color:var(--text)]">{PERIOD_LABEL[p.period]}</td>
                          <td className="py-2 pr-2 tabular-nums">{fmtMoney(p.amount)}</td>
                          <td className="py-2 pr-2">{p.slot_rank ? `#${p.slot_rank}` : '—'}</td>
                          <td className="py-2 pr-2 tabular-nums">{num(p.impressions)}</td>
                          <td className="py-2 pr-2 tabular-nums">{num(p.views)}</td>
                          <td className="py-2">{BID_STATUS[p.status] ?? p.status}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </li>
            ))}
          </ul>
        </SectionCard>

        {d.timeline.length > 0 && (
          <SectionCard title="Week by week" subtitle="Impressions and audience across the season">
            <div className="p-3 h-64" role="img" aria-label="Line chart of impressions and audience per week">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={d.timeline} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke={chartTone.grid} strokeDasharray="3 3" />
                  <XAxis dataKey="week" tick={{ fill: chartTone.text, fontSize: 11 }} />
                  <YAxis tick={{ fill: chartTone.text, fontSize: 11 }} width={44} />
                  <Tooltip /><Legend />
                  <Line type="monotone" dataKey="impressions" name="Impressions" stroke="var(--blue)" strokeWidth={2} dot={false} />
                  <Line type="monotone" dataKey="views" name="Audience" stroke="var(--green)" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>
        )}

        {d.by_period.length > 0 && (
          <SectionCard title="By slot" subtitle="Which part of the match worked hardest">
            <div className="p-3 h-64" role="img" aria-label="Bar chart of audience by slot">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={d.by_period.map(p => ({ ...p, name: PERIOD_LABEL[p.period] ?? p.period }))} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
                  <CartesianGrid stroke={chartTone.grid} strokeDasharray="3 3" />
                  <XAxis dataKey="name" tick={{ fill: chartTone.text, fontSize: 11 }} />
                  <YAxis tick={{ fill: chartTone.text, fontSize: 11 }} width={44} />
                  <Tooltip /><Legend />
                  <Bar dataKey="impressions" name="Impressions" fill="var(--blue)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="views" name="Audience" fill="var(--green)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </SectionCard>
        )}

        <div className="grid gap-4 lg:grid-cols-2">
          <SectionCard title="By platform" noPad>
            {d.by_platform.length === 0 ? <p className="p-4 m-0 text-[13px] text-[color:var(--muted)]">No plays yet.</p> : d.by_platform.map(p => (
              <div key={p.platform} className="flex justify-between px-4 py-2.5 border-b last:border-b-0 border-[color:var(--border)] text-[13px]">
                <span className="text-[color:var(--text)] capitalize">{p.platform.replace('_', ' ')}</span>
                <span className="text-[color:var(--muted)] tabular-nums">{num(p.impressions)} impressions · {num(p.views)} viewers</span>
              </div>
            ))}
          </SectionCard>

          <SectionCard title="Recent matches reached" noPad>
            {d.matches.length === 0 ? <p className="p-4 m-0 text-[13px] text-[color:var(--muted)]">Your ad hasn’t played in a match yet.</p> : d.matches.map(m => (
              <div key={m.match_id} className="flex items-center justify-between gap-3 px-4 py-2.5 border-b last:border-b-0 border-[color:var(--border)] text-[13px]">
                <span className="min-w-0"><span className="block text-[color:var(--text)] truncate">{m.home || '—'} vs {m.away || '—'}</span><span className="block text-[12px] text-[color:var(--muted)]">{m.date ?? ''}</span></span>
                <span className="text-[color:var(--muted)] tabular-nums shrink-0">{num(m.impressions)} · {num(m.views)}</span>
              </div>
            ))}
          </SectionCard>
        </div>
      </div>
    </PageShell>
  );
}
