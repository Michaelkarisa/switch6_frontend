import type { MatchData } from './api';

export interface TeamRecord {
  played: number; won: number; drawn: number; lost: number;
  gf: number; ga: number; gd: number; points: number; winRate: number;
  form: ('W' | 'D' | 'L')[]; // most recent last, up to 5
}

const emptyRecord = (): TeamRecord => ({
  played: 0, won: 0, drawn: 0, lost: 0, gf: 0, ga: 0, gd: 0, points: 0, winRate: 0, form: [],
});

const byDateAsc = (a: MatchData, b: MatchData) =>
  `${a.date ?? ''} ${a.time ?? ''}`.localeCompare(`${b.date ?? ''} ${b.time ?? ''}`);

/** Only completed matches count towards results. */
export function isCompleted(m: MatchData) { return m.status === 'completed'; }

export function matchesForClub(matches: MatchData[], clubId: string) {
  return matches.filter(m => m.homeTeam?.id === clubId || m.awayTeam?.id === clubId);
}

export function clubRecord(matches: MatchData[], clubId: string): TeamRecord {
  const r = emptyRecord();
  const done = matchesForClub(matches, clubId).filter(isCompleted).sort(byDateAsc);
  for (const m of done) {
    const home = m.homeTeam?.id === clubId;
    const gf = (home ? m.homeTeam?.goals : m.awayTeam?.goals) ?? 0;
    const ga = (home ? m.awayTeam?.goals : m.homeTeam?.goals) ?? 0;
    r.played++; r.gf += gf; r.ga += ga;
    if (gf > ga)      { r.won++;   r.points += 3; r.form.push('W'); }
    else if (gf === ga) { r.drawn++; r.points += 1; r.form.push('D'); }
    else              { r.lost++;  r.form.push('L'); }
  }
  r.gd = r.gf - r.ga;
  r.winRate = r.played ? Math.round((r.won / r.played) * 100) : 0;
  r.form = r.form.slice(-5);
  return r;
}

export interface StandingRow extends TeamRecord { id: string; name: string; }

export function leagueStandings(matches: MatchData[]): StandingRow[] {
  const names = new Map<string, string>();
  const done = matches.filter(isCompleted);
  done.forEach(m => {
    if (m.homeTeam?.id) names.set(m.homeTeam.id, m.homeTeam.name);
    if (m.awayTeam?.id) names.set(m.awayTeam.id, m.awayTeam.name);
  });
  return [...names.entries()]
    .map(([id, name]) => ({ id, name, ...clubRecord(done, id) }))
    .sort((a, b) => b.points - a.points || b.gd - a.gd || b.gf - a.gf || a.name.localeCompare(b.name));
}

export function leagueSummary(matches: MatchData[]) {
  const done = matches.filter(isCompleted);
  const goals = done.reduce((s, m) => s + (m.homeTeam?.goals ?? 0) + (m.awayTeam?.goals ?? 0), 0);
  const count = (st: string) => matches.filter(m => m.status === st).length;
  return {
    total: matches.length,
    completed: done.length,
    live: count('live'),
    scheduled: count('scheduled'),
    cancelled: count('cancelled'),
    goals,
    avgGoals: done.length ? +(goals / done.length).toFixed(2) : 0,
    completionPct: matches.length ? Math.round((done.length / matches.length) * 100) : 0,
  };
}
