'use client';

import Link from 'next/link';
import { PageShell, EmptyState, SectionCard, Btn, Icon } from '@/components/ui';
import { Stat } from '@/components/stats-ui';
import { adminGetContentDashboard, type ContentMatchRow } from '@/lib/api';
import { useQuery } from '@/lib/query';

const MatchRow = ({ m }: { m: ContentMatchRow }) => (
  <Link href={`/admin/matches`} className="flex items-center justify-between gap-3 px-4 py-2.5 border-b last:border-b-0 border-[color:var(--border)] text-[13px] no-underline hover:bg-[color:var(--surface2)]">
    <span className="min-w-0"><span className="block text-[color:var(--text)] truncate">{m.home} vs {m.away}</span><span className="block text-[12px] text-[color:var(--muted)] truncate">{[m.league, m.date ? new Date(m.date).toLocaleString() : null].filter(Boolean).join(' · ')}</span></span>
    <span className="tabular-nums text-[color:var(--text)] shrink-0">{m.status === 'scheduled' ? '—' : m.score}</span>
  </Link>
);

function Fix({ href, label, count }: { href: string; label: string; count: number }) {
  return (
    <Link href={href} className={`flex items-center justify-between gap-3 rounded-xl border px-4 min-h-[52px] no-underline ${count > 0 ? 'bg-amber-500/10 border-amber-500/40' : 'border-[color:var(--border)] bg-[color:var(--surface)]'}`}>
      <span className="text-[13px] text-[color:var(--text)]">{label}</span>
      <span className="text-[16px] font-semibold tabular-nums text-[color:var(--text)]">{count}</span>
    </Link>
  );
}

/** Content admin's home: football data volume, what is live, and what needs tidying. */
export function ContentHome() {
  const q = useQuery('admin:content-dashboard', adminGetContentDashboard, { staleTime: 30_000 });
  const d = q.data;

  return (
    <PageShell title="Content overview">
      <div className="fluid-pad flex flex-col gap-4 pb-10">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-[22px] font-semibold tracking-[-0.03em] text-[color:var(--text)] m-0">Content overview</h1>
            <p className="text-[13px] text-[color:var(--muted)] mt-0.5 mb-0">Matches, clubs, leagues, players and referees.</p>
          </div>
          <Btn variant="ghost" className="!h-11 sm:!h-9" loading={q.isFetching} icon={<Icon name="refresh" size={14} />} onClick={() => q.refetch()}>Refresh</Btn>
        </div>

        {q.isLoading ? <div className="h-48 rounded-xl bg-[color:var(--surface2)] animate-pulse" aria-busy="true" />
          : q.error || !d ? <EmptyState icon="error" title="We couldn’t load the content overview" subtitle={q.error?.message} />
          : (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
              <Stat label="Matches" value={d.counts.matches} sub={`${d.matches.live} live · ${d.matches.scheduled} upcoming`} />
              <Stat label="Clubs" value={d.counts.clubs} sub={`+${d.this_week.clubs} this week`} />
              <Stat label="Leagues" value={d.counts.leagues} sub={`+${d.this_week.leagues} this week`} />
              <Stat label="Players" value={d.counts.players} sub={`+${d.this_week.players} this week`} />
              <Stat label="Referees" value={d.counts.referees} sub={`${d.counts.broadcasters} broadcasters`} />
            </div>

            <SectionCard title="Worth fixing" subtitle="Incomplete data the audience will notice">
              <div className="p-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                <Fix href="/admin/matches" label="Upcoming matches without a referee" count={d.attention.upcoming_without_referee} />
                <Fix href="/admin/clubs" label="Clubs without a logo" count={d.attention.clubs_without_logo} />
                <Fix href="/admin/clubs" label="Clubs with no players" count={d.attention.clubs_without_players} />
                <Fix href="/admin/players" label="Players without a photo" count={d.attention.players_without_photo} />
                <Fix href="/admin/leagues" label="Leagues with no matches" count={d.attention.leagues_without_matches} />
              </div>
            </SectionCard>

            <div className="grid gap-4 lg:grid-cols-2">
              <SectionCard title="Live now" noPad>
                {d.matches.live_now.length === 0 ? <p className="p-4 m-0 text-[13px] text-[color:var(--muted)]">Nothing is live right now.</p> : d.matches.live_now.map(m => <MatchRow key={m.id} m={m} />)}
              </SectionCard>
              <SectionCard title="Coming up" noPad>
                {d.matches.next_up.length === 0 ? <p className="p-4 m-0 text-[13px] text-[color:var(--muted)]">No upcoming matches.</p> : d.matches.next_up.map(m => <MatchRow key={m.id} m={m} />)}
              </SectionCard>
            </div>

            <div className="grid gap-4 lg:grid-cols-2">
              <SectionCard title="Busiest leagues" noPad>
                {d.top_leagues.map(l => (
                  <div key={l.id} className="flex justify-between gap-3 px-4 py-2.5 border-b last:border-b-0 border-[color:var(--border)] text-[13px]">
                    <span className="min-w-0"><span className="block text-[color:var(--text)] truncate">{l.name}</span>{l.region && <span className="block text-[12px] text-[color:var(--muted)]">{l.region}</span>}</span>
                    <span className="tabular-nums text-[color:var(--muted)] shrink-0">{l.matches} matches</span>
                  </div>
                ))}
              </SectionCard>
              <SectionCard title="Recently added" noPad>
                {[...d.recent.clubs.map(c => ({ ...c, kind: 'Club' })), ...d.recent.leagues.map(l => ({ ...l, kind: 'League' }))]
                  .sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at)).slice(0, 8).map(r => (
                  <div key={`${r.kind}-${r.id}`} className="flex justify-between gap-3 px-4 py-2.5 border-b last:border-b-0 border-[color:var(--border)] text-[13px]">
                    <span className="text-[color:var(--text)] truncate">{r.name}</span><span className="text-[12px] text-[color:var(--muted)] shrink-0">{r.kind} · {new Date(r.created_at).toLocaleDateString()}</span>
                  </div>
                ))}
              </SectionCard>
            </div>
          </>
        )}
      </div>
    </PageShell>
  );
}
