'use client';

import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { usePaged } from '@/lib/use-paged';
import { PagedFooter } from '@/components/pagination';
import { PageShell, EmptyState, SectionCard, Btn, Icon, StatCardSkeleton } from '@/components/ui';
import { ROLES, UserPrefs } from '@/lib/api';
import { mgmt, bindOwner, loadLeague } from '@/lib/management-store';
import { useRoleGuard } from '@/lib/auth';
import { Stat, FormPills, MatchLine, PageHeader } from '@/components/stats-ui';
import { LeagueInsights } from '@/components/league-insights';

export default function LeagueView() {
  useRoleGuard([ROLES.BROADCASTER, ROLES.SUPERADMIN, ROLES.ADMIN_CONTENT, ROLES.ADMIN]);
  const { id } = useParams<{ id: string }>();

  // Served from the store when already loaded — no refetch on back navigation.
  const data = mgmt.use(st => st.leagueOverviews[id]);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    const user = UserPrefs.get();
    if (user) bindOwner(user.id);
    setError('');
    loadLeague(id).catch(e => setError(e.message || 'Could not load league'));
  }, [id]);

  const refresh = async () => {
    setRefreshing(true); setError('');
    try { await loadLeague(id, true); } catch (e: any) { setError(e.message || 'Refresh failed.'); }
    finally { setRefreshing(false); }
  };

  const loading = !data && !error;
  const league = data?.league;
  const summary = data?.summary;
  const table = data?.standings ?? [];
  const leader = table[0];

  const matchSub = summary && [
    `${summary.completed} played`,
    `${summary.scheduled} upcoming`,
    summary.live ? `${summary.live} live` : '',
    summary.cancelled ? `${summary.cancelled} cancelled` : '',
  ].filter(Boolean).join(' · ');

  const pagedMatches = usePaged(data?.matches ?? [], `league:${id}:matches`, 15);

  return (
    <PageShell title={league?.name ?? 'League'}>
      <div className="fluid-pad flex flex-col gap-4 pb-10">
        {loading ? (
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4"><StatCardSkeleton /><StatCardSkeleton /><StatCardSkeleton /><StatCardSkeleton /></div>
        ) : error || !data || !league || !summary ? (
          <>
            <PageHeader backHref="/clubs/manage" title="League not available" />
            <EmptyState icon="error" title="We couldn’t open this league" subtitle={error || 'It may have been deleted or moved to another owner.'} />
            {error && <div className="flex justify-center"><Btn className="!h-11 sm:!h-9" loading={refreshing} icon={<Icon name="refresh" size={14} />} onClick={refresh}>Try again</Btn></div>}
          </>
        ) : (
          <>
            <PageHeader backHref="/clubs/manage"
              subtitle={[league.short_name, league.type, league.region, league.country].filter(Boolean).join(' · ')}>
              <Btn variant="ghost" className="!h-11 sm:!h-9" loading={refreshing} icon={<Icon name="refresh" size={14} />} onClick={refresh}>Refresh</Btn>
            </PageHeader>

            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="Matches" value={summary.total} sub={matchSub} />
              <Stat label="Season progress" value={`${summary.completion_pct}%`} tone="green">
                <div className="mt-2 h-1.5 rounded-full bg-[color:var(--surface3)] overflow-hidden" role="progressbar"
                  aria-valuenow={summary.completion_pct} aria-valuemin={0} aria-valuemax={100} aria-label="Matches completed">
                  <div className="h-full bg-[color:var(--green)]" style={{ width: `${summary.completion_pct}%` }} />
                </div>
              </Stat>
              <Stat label="Goals" value={summary.goals} sub={`${summary.avg_goals} per match`} />
              <Stat label="Leader" wrap value={leader?.name ?? '—'} title={leader?.name} sub={leader ? `${leader.points} pts · ${leader.played} played` : 'No completed matches'} tone="gold" />
            </div>

            <SectionCard title="Standings" subtitle="Completed matches only · 3 points for a win, 1 for a draw" noPad>
              {table.length === 0 ? (
                <div className="p-4 text-[13px] text-[color:var(--muted)]">The table appears once a match in this league is completed.</div>
              ) : (
                <div className="overflow-x-auto">
                  <table data-keep="3,last" data-pin="off" className="w-full text-[13px] text-[color:var(--text)] border-collapse">
                    <caption className="sr-only">League standings</caption>
                    <thead>
                      <tr className="text-[color:var(--muted)] text-left border-b border-[color:var(--border)]">
                        {[['#', 'Position'], ['Club', 'Club'], ['P', 'Played'], ['W', 'Won'], ['D', 'Drawn'], ['L', 'Lost'], ['GF', 'Goals for'], ['GA', 'Goals against'], ['GD', 'Goal difference'], ['Pts', 'Points'], ['Form', 'Form']].map(([h, full]) => (
                          <th key={h} scope="col" title={full}
                            className={`px-3 py-2 text-[12px] font-medium ${h === 'Club' ? 'sticky left-0 z-10 bg-[color:var(--surface)]' : ''} ${h === 'Club' || h === 'Form' ? '' : 'text-center'}`}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {table.map((r, i) => (
                        <tr key={r.id} className={`border-b last:border-b-0 border-[color:var(--border)] ${i === 0 ? 'bg-[color-mix(in_srgb,var(--green)_7%,var(--surface))]' : ''}`}>
                          <td className="px-3 py-2.5 text-center text-[color:var(--muted)] tabular-nums">{i + 1}</td>
                          <td className={`px-3 py-2.5 font-medium whitespace-nowrap sticky left-0 z-10 ${i === 0 ? 'bg-[color-mix(in_srgb,var(--green)_7%,var(--surface))]' : 'bg-[color:var(--surface)]'}`}>{r.name}</td>
                          {[r.played, r.won, r.drawn, r.lost, r.goals_for, r.goals_against].map((v, k) => <td key={k} className="px-3 py-2.5 text-center tabular-nums">{v}</td>)}
                          <td className="px-3 py-2.5 text-center tabular-nums">{r.goal_difference > 0 ? `+${r.goal_difference}` : r.goal_difference}</td>
                          <td className="px-3 py-2.5 text-center font-bold tabular-nums">{r.points}</td>
                          <td className="px-3 py-2.5"><FormPills form={r.form} /></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </SectionCard>

            {league.description && <p className="text-[13px] text-[color:var(--muted)] m-0 max-w-2xl">{league.description}</p>}

            {data.analytics && data.sponsorship && <LeagueInsights analytics={data.analytics} sponsorship={data.sponsorship} />}

            <SectionCard title="Matches" subtitle={`${summary.total} in this league · most recent first`} noPad>
              {data.matches.length === 0
                ? <div className="p-4 text-[13px] text-[color:var(--muted)]">No matches have been created under this league yet.</div>
                : pagedMatches.rows.map(m => <MatchLine key={m.id} m={m} />)}
              <PagedFooter paged={pagedMatches} noun="matches" />
            </SectionCard>
          </>
        )}
      </div>
    </PageShell>
  );
}
