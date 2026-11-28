'use client';

import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { SectionCard } from '@/components/ui';
import { Stat } from '@/components/stats-ui';
import { fmtMoney, type LeagueAnalytics, type LeagueSponsorship } from '@/lib/api';
import { PERIOD_LABEL } from '@/lib/ad-wizard';

const num = (n: number | string | null | undefined) => Number(n ?? 0).toLocaleString();
const BID: Record<string, { label: string; cls: string }> = {
  won:       { label: 'Playing',          cls: 'bg-green-500/15 text-[color:var(--green)]' },
  completed: { label: 'Season complete',  cls: 'bg-[color:var(--surface3)] text-[color:var(--muted)]' },
  pending:   { label: 'Bidding open',     cls: 'bg-amber-500/15 text-amber-600' },
  lost:      { label: 'Outbid',           cls: 'bg-red-500/15 text-[color:var(--red)]' },
};

const Empty = ({ children }: { children: React.ReactNode }) => <p className="p-4 m-0 text-[13px] text-[color:var(--muted)]">{children}</p>;

/** Top scorers and everything else worth knowing about a league, plus the ads running in it. */
export function LeagueInsights({ analytics: a, sponsorship: sp }: { analytics: LeagueAnalytics; sponsorship: LeagueSponsorship }) {
  const goalsTotal = a.goals_by_minute.reduce((s, g) => s + g.goals, 0);

  return (
    <>
      <SectionCard title="Top scorers" subtitle="Goals in completed matches (own goals excluded)" noPad>
        {a.top_scorers.length === 0 ? <Empty>No goals recorded yet.</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] min-w-[460px]">
              <caption className="sr-only">Top scorers</caption>
              <thead><tr className="text-left text-[12px] text-[color:var(--muted)]">
                <th className="px-4 py-2 font-medium w-10">#</th><th className="py-2 font-medium">Player</th>
                <th className="py-2 font-medium text-right">Goals</th><th className="py-2 font-medium text-right">Pens</th><th className="px-4 py-2 font-medium text-right">Assists</th>
              </tr></thead>
              <tbody>
                {a.top_scorers.map(p => (
                  <tr key={p.player_id} className="border-t border-[color:var(--border)]">
                    <td className="px-4 py-2.5 tabular-nums text-[color:var(--muted)]">{p.rank}</td>
                    <td className="py-2.5">
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div className="w-8 h-8 shrink-0 rounded-full overflow-hidden bg-[color:var(--surface2)] grid place-items-center text-[12px] text-[color:var(--muted)]">
                          {p.photo /* eslint-disable-next-line @next/next/no-img-element */ ? <img src={p.photo} alt="" className="w-full h-full object-cover" /> : p.name.slice(0, 1)}
                        </div>
                        <div className="min-w-0"><div className="text-[color:var(--text)] truncate">{p.name}</div><div className="text-[12px] text-[color:var(--muted)] truncate">{p.club}</div></div>
                      </div>
                    </td>
                    <td className="py-2.5 text-right tabular-nums font-semibold text-[color:var(--text)]">{p.goals}</td>
                    <td className="py-2.5 text-right tabular-nums">{p.penalties}</td>
                    <td className="px-4 py-2.5 text-right tabular-nums">{p.assists}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>

      <div className="grid gap-4 lg:grid-cols-2">
        <SectionCard title="Most assists" noPad>
          {a.top_assists.length === 0 ? <Empty>No assists recorded yet.</Empty> : a.top_assists.map(p => (
            <div key={p.player_id} className="flex items-center gap-3 px-4 py-2.5 border-b last:border-b-0 border-[color:var(--border)] text-[13px]">
              <span className="w-5 tabular-nums text-[color:var(--muted)]">{p.rank}</span>
              <span className="flex-1 min-w-0"><span className="block text-[color:var(--text)] truncate">{p.name}</span><span className="block text-[12px] text-[color:var(--muted)] truncate">{p.club}</span></span>
              <span className="tabular-nums font-semibold text-[color:var(--text)]">{p.assists}</span>
            </div>
          ))}
        </SectionCard>

        <SectionCard title="Discipline" subtitle={`${a.discipline.yellow} yellow · ${a.discipline.red} red`} noPad>
          {a.discipline.most_carded.length === 0 ? <Empty>No cards shown yet.</Empty> : a.discipline.most_carded.map(p => (
            <div key={p.player_id} className="flex items-center gap-3 px-4 py-2.5 border-b last:border-b-0 border-[color:var(--border)] text-[13px]">
              <span className="flex-1 min-w-0"><span className="block text-[color:var(--text)] truncate">{p.name}</span><span className="block text-[12px] text-[color:var(--muted)] truncate">{p.club}</span></span>
              <span className="tabular-nums text-[color:var(--text)]">{p.cards} {p.cards === 1 ? 'card' : 'cards'}</span>
            </div>
          ))}
        </SectionCard>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Stat label="Home wins" value={a.results.home_wins} sub={`${a.results.away_wins} away · ${a.results.draws} draws`} />
        <Stat label="Clean sheets" value={a.results.clean_sheets} />
        <Stat wrap label="Best attack" value={a.teams.best_attack?.name ?? '—'} sub={a.teams.best_attack ? `${a.teams.best_attack.goals_for} goals` : undefined} />
        <Stat wrap label="Best defence" value={a.teams.best_defence?.name ?? '—'} sub={a.teams.best_defence ? `${a.teams.best_defence.goals_against} conceded` : undefined} />
      </div>

      {(a.results.biggest_win || a.results.highest_scoring) && (
        <SectionCard title="Records" noPad>
          {[['Biggest win', a.results.biggest_win], ['Highest scoring', a.results.highest_scoring]].map(([label, m]) => m && typeof m !== 'string' && (
            <div key={label as string} className="flex items-center justify-between gap-3 px-4 py-2.5 border-b last:border-b-0 border-[color:var(--border)] text-[13px]">
              <span className="text-[color:var(--muted)]">{label as string}</span>
              <span className="text-[color:var(--text)] text-right">{m.home} {m.score} {m.away}<span className="text-[12px] text-[color:var(--muted)]"> · {m.date ?? ''}</span></span>
            </div>
          ))}
        </SectionCard>
      )}

      {goalsTotal > 0 && (
        <SectionCard title="When goals are scored" subtitle={`${goalsTotal} goals by minute`}>
          <div className="p-3 h-56" role="img" aria-label="Bar chart of goals by match minute">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={a.goals_by_minute} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
                <CartesianGrid stroke="var(--border)" strokeDasharray="3 3" />
                <XAxis dataKey="segment" tick={{ fill: 'var(--muted)', fontSize: 11 }} />
                <YAxis allowDecimals={false} tick={{ fill: 'var(--muted)', fontSize: 11 }} width={32} />
                <Tooltip />
                <Bar dataKey="goals" name="Goals" fill="var(--green)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </SectionCard>
      )}

      <SectionCard title="Ads in this league" subtitle="League sponsors play in every match of the season" noPad>
        <div className="grid grid-cols-2 gap-3 p-4 lg:grid-cols-4">
          <Stat label="Sponsorship value" value={fmtMoney(sp.summary.league_sponsorship_total)} sub={`${sp.summary.active_sponsors} active sponsors`} />
          <Stat label="Open bids" value={sp.summary.open_bids} />
          <Stat label="Match bids" value={fmtMoney(sp.summary.match_bids_total)} sub="in this league’s matches" />
          <Stat label="Ad impressions" value={num(sp.summary.ad_impressions)} sub={`${sp.summary.ads_running} ads on air`} />
        </div>
        {sp.sponsors.length === 0 ? <Empty>No sponsors yet. Advertisers can bid for league slots from KES 50,000.</Empty> : (
          <div className="overflow-x-auto">
            <table className="w-full text-[13px] min-w-[560px]">
              <caption className="sr-only">League sponsor bids</caption>
              <thead><tr className="text-left text-[12px] text-[color:var(--muted)]">
                <th className="px-4 py-2 font-medium">Sponsor</th><th className="py-2 font-medium">Slot</th><th className="py-2 font-medium text-right">Bid</th><th className="py-2 font-medium">Place</th><th className="px-4 py-2 font-medium">Status</th>
              </tr></thead>
              <tbody>
                {sp.sponsors.map(s => {
                  const st = BID[s.status] ?? { label: s.status, cls: 'bg-[color:var(--surface3)] text-[color:var(--muted)]' };
                  return (
                    <tr key={s.id} className="border-t border-[color:var(--border)]">
                      <td className="px-4 py-2.5"><div className="text-[color:var(--text)]">{s.advertiser}</div>{s.ad_title && <div className="text-[12px] text-[color:var(--muted)]">{s.ad_title}</div>}</td>
                      <td className="py-2.5">{PERIOD_LABEL[s.period] ?? s.period}</td>
                      <td className="py-2.5 text-right tabular-nums">{fmtMoney(s.amount)}</td>
                      <td className="py-2.5">{s.slot_rank ? `#${s.slot_rank}` : '—'}</td>
                      <td className="px-4 py-2.5"><span className={`text-[11px] font-semibold rounded-md px-1.5 py-0.5 ${st.cls}`}>{st.label}</span></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </SectionCard>
    </>
  );
}
