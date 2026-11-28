'use client';

import { useState } from 'react';
import { Trash2, Plus } from 'lucide-react';
import { addMatchGoal, getClub, getMatchGoals, removeGoal, type ClubPlayer, type ScorerRow } from '@/lib/api';
import { useQuery, invalidateQueries, qk } from '@/lib/query';

const fieldCls = 'w-full h-11 px-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--field-bg)] text-[14px] text-[color:var(--text)] outline-none focus:border-[color:var(--green)]/60 transition-colors';
const GOAL_LABEL: Record<ScorerRow['goal_type'], string> = { regular: 'Goal', penalty: 'Penalty', own_goal: 'Own goal', free_kick: 'Free kick' };

/**
 * Score = scorers. Nobody types a result: add or remove a scorer and both the scoreline and the
 * match's saved score are recalculated by the server from the scorers list.
 */
export function ScorersCard({ matchId, home, away, onChanged }: {
  matchId: string;
  home: { id?: string; name: string };
  away: { id?: string; name: string };
  onChanged?: () => void;
}) {
  const goalsQ = useQuery(`goals:${matchId}`, () => getMatchGoals(matchId), { staleTime: 0 });
  const homePlayers = useQuery(home.id ? `club-players:${home.id}` : '', async () => (await getClub(home.id!)).players ?? [], { staleTime: 5 * 60_000, enabled: !!home.id });
  const awayPlayers = useQuery(away.id ? `club-players:${away.id}` : '', async () => (await getClub(away.id!)).players ?? [], { staleTime: 5 * 60_000, enabled: !!away.id });

  const [side, setSide] = useState<'home' | 'away'>('home');
  const [type, setType] = useState<ScorerRow['goal_type']>('regular');
  const [playerId, setPlayerId] = useState('');
  const [assistId, setAssistId] = useState('');
  const [minute, setMinute] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const data = goalsQ.data;
  const scorers = data?.scorers ?? [];
  const credited = side === 'home' ? home : away;           // the team the goal counts for
  const scorerClub = type === 'own_goal' ? (side === 'home' ? away : home) : credited;   // an own goal is scored by the other team's player
  const scorerList: ClubPlayer[] = (scorerClub === home ? homePlayers.data : awayPlayers.data) ?? [];
  const assistList: ClubPlayer[] = ((credited === home ? homePlayers.data : awayPlayers.data) ?? []).filter(p => p.id !== playerId);

  const refresh = () => { goalsQ.refetch(); invalidateQueries(qk.match(matchId)); invalidateQueries('matches'); onChanged?.(); };

  const add = async () => {
    const m = Number(minute);
    if (!playerId) return setError('Choose who scored.');
    if (!credited.id) return setError('This team has no club id yet.');
    if (!Number.isFinite(m) || m < 0 || m > 130 || minute === '') return setError('Enter the minute (0–130).');
    setBusy(true); setError('');
    try {
      await addMatchGoal(matchId, { player_id: playerId, club_id: credited.id, minute: m, goal_type: type, assist_player_id: type === 'own_goal' || !assistId ? null : assistId });
      setPlayerId(''); setAssistId(''); setMinute('');
      refresh();
    } catch (e: any) { setError(e?.message || 'Could not record the goal.'); }
    finally { setBusy(false); }
  };

  const remove = async (id: string) => {
    setBusy(true); setError('');
    try { await removeGoal(id); refresh(); }
    catch (e: any) { setError(e?.message || 'Could not remove the goal.'); }
    finally { setBusy(false); }
  };

  return (
    <div className="broadcast-card rounded-lg p-4 mb-4 sm:p-6 sm:mb-5">
      <h2 className="text-[15px] font-semibold text-[color:var(--text)] tracking-tight mb-1">Score &amp; scorers</h2>
      <p className="text-[12px] text-[color:var(--muted)] mb-4 mt-0">The score is counted from the scorers below. Add or remove a scorer to change it.</p>

      <div className="flex items-center gap-3 mb-5" aria-live="polite">
        <div className="flex-1 text-center min-w-0">
          <div className="text-[13px] font-medium text-[color:var(--muted)] mb-1 truncate">{home.name}</div>
          <div className="text-[34px] font-semibold font-mono text-[color:var(--text)] leading-none">{data?.home_score ?? '–'}</div>
        </div>
        <div className="text-[22px] text-[color:var(--muted)]">–</div>
        <div className="flex-1 text-center min-w-0">
          <div className="text-[13px] font-medium text-[color:var(--muted)] mb-1 truncate">{away.name}</div>
          <div className="text-[34px] font-semibold font-mono text-[color:var(--text)] leading-none">{data?.away_score ?? '–'}</div>
        </div>
      </div>

      {goalsQ.isLoading ? <div className="h-16 rounded-lg bg-[color:var(--surface2)] animate-pulse" /> : scorers.length === 0 ? (
        <p className="text-[13px] text-[color:var(--muted)] m-0 mb-4">No goals yet.</p>
      ) : (
        <ul className="m-0 mb-4 p-0 list-none flex flex-col divide-y divide-[color:var(--border)]">
          {scorers.map(s => (
            <li key={s.id} className="flex items-center gap-3 py-2.5">
              <span className="w-10 shrink-0 text-[13px] font-mono text-[color:var(--muted)]">{s.minute ?? '–'}′</span>
              <div className="flex-1 min-w-0">
                <div className="text-[14px] text-[color:var(--text)] truncate">{s.player ?? 'Unknown'} <span className="text-[color:var(--muted)]">· {GOAL_LABEL[s.goal_type]}</span></div>
                <div className="text-[12px] text-[color:var(--muted)] truncate">{s.club ?? (s.side === 'home' ? home.name : away.name)}{s.assist ? ` · assist ${s.assist}` : ''}</div>
              </div>
              <button type="button" onClick={() => remove(s.id)} disabled={busy} aria-label={`Remove goal by ${s.player ?? 'player'} at ${s.minute ?? '?'} minutes`}
                className="w-11 h-11 grid place-items-center rounded-lg border-none bg-transparent cursor-pointer text-[color:var(--muted)] hover:text-[color:var(--red)] hover:bg-[color:var(--surface2)] disabled:opacity-50"><Trash2 size={16} /></button>
            </li>
          ))}
        </ul>
      )}

      <fieldset className="border-0 p-0 m-0 flex flex-col gap-3 border-t border-[color:var(--border)] pt-4">
        <legend className="text-[13px] font-semibold text-[color:var(--text)] mb-2 float-left w-full">Add a scorer</legend>
        <div className="grid grid-cols-2 gap-3 clear-both">
          <label className="flex flex-col gap-1"><span className="text-[12px] text-[color:var(--muted)]">Goal for</span>
            <select className={fieldCls} value={side} onChange={e => { setSide(e.target.value as 'home' | 'away'); setPlayerId(''); setAssistId(''); }}>
              <option value="home">{home.name}</option><option value="away">{away.name}</option>
            </select></label>
          <label className="flex flex-col gap-1"><span className="text-[12px] text-[color:var(--muted)]">Type</span>
            <select className={fieldCls} value={type} onChange={e => { setType(e.target.value as ScorerRow['goal_type']); setPlayerId(''); }}>
              {(Object.keys(GOAL_LABEL) as ScorerRow['goal_type'][]).map(t => <option key={t} value={t}>{GOAL_LABEL[t]}</option>)}
            </select></label>
        </div>
        <label className="flex flex-col gap-1"><span className="text-[12px] text-[color:var(--muted)]">{type === 'own_goal' ? `Player (from ${scorerClub.name})` : 'Scorer'}</span>
          <select className={fieldCls} value={playerId} onChange={e => setPlayerId(e.target.value)}>
            <option value="">Choose a player…</option>
            {scorerList.map(p => <option key={p.id} value={p.id}>{p.jersey_number != null ? `${p.jersey_number} · ` : ''}{p.name}</option>)}
          </select></label>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1"><span className="text-[12px] text-[color:var(--muted)]">Minute</span>
            <input className={fieldCls} inputMode="numeric" value={minute} placeholder="e.g. 34" onChange={e => setMinute(e.target.value.replace(/\D/g, ''))} /></label>
          <label className="flex flex-col gap-1"><span className="text-[12px] text-[color:var(--muted)]">Assist <span className="text-[color:var(--faint)]">· optional</span></span>
            <select className={fieldCls} value={assistId} disabled={type === 'own_goal'} onChange={e => setAssistId(e.target.value)}>
              <option value="">None</option>
              {assistList.map(p => <option key={p.id} value={p.id}>{p.name}</option>)}
            </select></label>
        </div>
        {error && <p role="alert" className="text-[13px] text-[color:var(--red)] m-0">{error}</p>}
        <button type="button" onClick={add} disabled={busy}
          className="h-11 rounded-lg border-none bg-[color:var(--green)] text-white text-sm font-medium cursor-pointer flex items-center justify-center gap-2 hover:opacity-90 disabled:opacity-60">
          <Plus size={16} />{busy ? 'Saving…' : 'Add goal'}
        </button>
      </fieldset>
    </div>
  );
}
