'use client';

import { useEffect, useMemo, useState } from 'react';
import { useViewState, useOnChange } from '@/lib/view-state';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { PageShell, EmptyState, SectionCard, Btn, Icon, StatCardSkeleton } from '@/components/ui';
import { Stat } from '@/components/stats-ui';
import {
  ROLES, getPlayerProfile, updatePlayer, transferPlayer, lookupClubs, fmtMoney,
  type PlayerProfile, type ClubLookup,
} from '@/lib/api';
import { useQuery, invalidateQueries } from '@/lib/query';
import { ImagePicker } from '@/components/image-picker';
import { useRoleGuard } from '@/lib/auth';
import { useDebounced } from '@/lib/use-debounced';

type Tab = 'overview' | 'history' | 'edit' | 'transfer';
const POSITIONS = ['Goalkeeper', 'Defender', 'Midfielder', 'Forward'];
const inputCls = 'h-11 w-full px-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[14px] text-[color:var(--text)] outline-none focus:border-green-500/50 focus-visible:ring-2 focus-visible:ring-green-500/25';
const fmtDate = (iso?: string | null) => (iso ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) : '—');

/** One player: performance across matches, club history, edit the record, move to another club. */
export default function PlayerPage() {
  useRoleGuard([ROLES.BROADCASTER, ROLES.SUPERADMIN, ROLES.ADMIN_CONTENT, ROLES.ADMIN]);
  const { id } = useParams<{ id: string }>();
  const q = useQuery(`player:${id}`, () => getPlayerProfile(id), { staleTime: 30_000 });
  const data: PlayerProfile | undefined = q.data;
  const [tab, setTab] = useViewState<Tab>(`player:${id}:tab`, 'overview');

  const reload = () => { invalidateQueries(`player:${id}`); invalidateQueries('clubs'); q.refetch(); };

  if (q.isLoading) return (
    <PageShell title="Player">
      <div className="fluid-pad grid grid-cols-2 gap-3 lg:grid-cols-4"><StatCardSkeleton /><StatCardSkeleton /><StatCardSkeleton /><StatCardSkeleton /></div>
    </PageShell>
  );
  if (q.error || !data) return (
    <PageShell title="Player">
      <div className="fluid-pad flex flex-col items-center gap-3">
        <EmptyState icon="error" title="We couldn’t open this player" subtitle={q.error?.message || 'They may have been removed.'} />
        <Btn className="!h-11 sm:!h-9" icon={<Icon name="refresh" size={14} />} onClick={() => q.refetch()}>Try again</Btn>
      </div>
    </PageShell>
  );

  const { player, analytics: a, history, can_edit } = data;
  const tabs: { key: Tab; label: string; hidden?: boolean }[] = [
    { key: 'overview', label: 'Performance' }, { key: 'history', label: 'History' },
    { key: 'edit', label: 'Edit', hidden: !can_edit }, { key: 'transfer', label: 'Transfer', hidden: !can_edit },
  ];

  return (
    <PageShell title={player.name}>
      <div className="fluid-pad flex flex-col gap-4 pb-10">
        <header className="flex items-start gap-4">
          <div className="w-16 h-16 shrink-0 rounded-full overflow-hidden bg-[color:var(--surface2)] grid place-items-center text-[22px] font-semibold text-[color:var(--muted)]">
            {player.profile_url
              // eslint-disable-next-line @next/next/no-img-element
              ? <img src={player.profile_url} alt="" className="w-full h-full object-cover" />
              : player.name.slice(0, 1)}
          </div>
          <div className="min-w-0">
            <h1 className="text-[22px] font-semibold tracking-[-0.03em] text-[color:var(--text)] m-0 break-words">
              {player.jersey_number != null && <span className="text-[color:var(--muted)] mr-2">#{player.jersey_number}</span>}{player.name}
              {player.nick_name && <span className="text-[15px] font-normal text-[color:var(--muted)]"> “{player.nick_name}”</span>}
            </h1>
            <p className="text-[13px] text-[color:var(--muted)] mt-0.5 mb-0">
              {[player.position, player.nationality, player.age != null ? `${player.age} yrs` : null, player.role].filter(Boolean).join(' · ') || 'No details yet'}
            </p>
            {player.club && <Link href={`/clubs/${player.club.id}`} className="text-[13px] text-[color:var(--green)] no-underline">{player.club.name}</Link>}
          </div>
        </header>

        <div role="tablist" aria-label="Player sections" className="flex gap-1 p-1 bg-[color:var(--surface2)] rounded-xl self-start max-w-full overflow-x-auto">
          {tabs.filter(t => !t.hidden).map(t => (
            <button key={t.key} role="tab" aria-selected={tab === t.key} onClick={() => setTab(t.key)}
              className={`whitespace-nowrap px-4 h-11 sm:h-8 rounded-lg text-[13px] font-medium cursor-pointer border-none transition-colors ${tab === t.key ? 'bg-[color:var(--surface)] text-[color:var(--text)] shadow-sm' : 'bg-transparent text-[color:var(--muted)] hover:text-[color:var(--text)]'}`}>
              {t.label}
            </button>
          ))}
        </div>

        {tab === 'overview' && (
          <>
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              <Stat label="Goals" value={a.summary.goals} sub={`${a.summary.goals_per_match} per match`} />
              <Stat label="Assists" value={a.summary.assists} sub={`${a.summary.contributions} goal contributions`} />
              <Stat label="Appearances" value={a.summary.appearances} sub={`${a.summary.starts} starts`} />
              <Stat label="Cards & fouls" value={a.summary.fouls} sub={`${a.summary.yellow_cards} yellow · ${a.summary.red_cards} red`} />
            </div>
            <div className="grid gap-3 sm:grid-cols-2">
              <Stat label="Platform rank (by goals)" value={`#${a.rank.platform.position}`} sub={`of ${a.rank.platform.out_of} players`} />
              <Stat label="Club rank (by goals)" value={`#${a.rank.club.position}`} sub={`of ${a.rank.club.out_of} at ${player.club?.name ?? 'the club'}`} />
            </div>
            <SectionCard title="Match by match" subtitle="Most recent first" noPad>
              {a.recent_matches.length === 0 ? (
                <p className="p-4 m-0 text-[13px] text-[color:var(--muted)]">No matches yet. Stats appear once the player is in a lineup or scores.</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-[13px] min-w-[520px]">
                    <thead><tr className="text-left text-[12px] text-[color:var(--muted)]">
                      <th className="px-4 py-2 font-medium">Match</th><th className="px-2 py-2 font-medium">Score</th>
                      <th className="px-2 py-2 font-medium">G</th><th className="px-2 py-2 font-medium">A</th><th className="px-4 py-2 font-medium">Cards</th>
                    </tr></thead>
                    <tbody>
                      {a.recent_matches.map(m => (
                        <tr key={m.match_id} className="border-t border-[color:var(--border)]">
                          <td className="px-4 py-2.5"><div className="text-[color:var(--text)]">{m.home || '—'} vs {m.away || '—'}</div><div className="text-[12px] text-[color:var(--muted)]">{[m.date, m.league].filter(Boolean).join(' · ')}</div></td>
                          <td className="px-2 py-2.5 tabular-nums">{m.home_score}–{m.away_score}</td>
                          <td className="px-2 py-2.5 tabular-nums">{m.goals}</td><td className="px-2 py-2.5 tabular-nums">{m.assists}</td>
                          <td className="px-4 py-2.5">{m.yellow ? `${m.yellow}🟨 ` : ''}{m.red ? `${m.red}🟥` : ''}{!m.yellow && !m.red ? '—' : ''}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </SectionCard>
            <p className="text-[12px] text-[color:var(--muted)] m-0">Fouls are counted from cards shown. Market value: {player.market_value != null && player.market_value !== '' ? fmtMoney(player.market_value) : '—'}.</p>
          </>
        )}

        {tab === 'history' && (
          <SectionCard title="Club history" subtitle="Every spell, newest first" noPad>
            {history.length === 0 ? <p className="p-4 m-0 text-[13px] text-[color:var(--muted)]">No history yet.</p> : history.map(h => (
              <div key={h.id} className="flex items-center gap-3 px-4 py-3 border-b last:border-b-0 border-[color:var(--border)]">
                <div className="flex-1 min-w-0">
                  <div className="text-[14px] text-[color:var(--text)] truncate">{h.club}{!h.left_at && <span className="ml-2 text-[11px] font-semibold rounded-md px-1.5 py-0.5 bg-green-500/15 text-[color:var(--green)]">Current</span>}</div>
                  <div className="text-[12px] text-[color:var(--muted)]">{fmtDate(h.joined_at)} → {h.left_at ? fmtDate(h.left_at) : 'present'}{h.note ? ` · ${h.note}` : ''}</div>
                </div>
              </div>
            ))}
          </SectionCard>
        )}

        {tab === 'edit' && can_edit && <EditForm player={player} onSaved={reload} />}
        {tab === 'transfer' && can_edit && <TransferForm player={player} onDone={() => { reload(); setTab('history'); }} />}
      </div>
    </PageShell>
  );
}

// ── Edit: every column of the players table ─────────────────────────────────
function EditForm({ player, onSaved }: { player: PlayerProfile['player']; onSaved: () => void }) {
  const [f, setF] = useState({
    name: player.name ?? '', nick_name: player.nick_name ?? '', position: player.position ?? POSITIONS[2],
    age: player.age != null ? String(player.age) : '', nationality: player.nationality ?? '',
    jersey_number: player.jersey_number != null ? String(player.jersey_number) : '',
    market_value: player.market_value != null && player.market_value !== '' ? String(Math.round(Number(player.market_value))) : '',
    role: player.role ?? '',
  });
  // The photo is uploaded, never typed in as a link.
  const [photo, setPhoto] = useState<File | null>(null);
  const [removePhoto, setRemovePhoto] = useState(false);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const set = (k: keyof typeof f, v: string) => setF(p => ({ ...p, [k]: v }));

  const save = async () => {
    if (!f.name.trim()) return setMsg({ ok: false, text: 'Enter a name.' });
    setSaving(true); setMsg(null);
    try {
      await updatePlayer(player.id, {
        name: f.name.trim(), nick_name: f.nick_name.trim() || null, position: f.position,
        age: f.age ? Number(f.age) : null, nationality: f.nationality.trim() || null,
        jersey_number: f.jersey_number ? Number(f.jersey_number) : null,
        market_value: f.market_value ? Number(f.market_value) : null,
        role: f.role.trim() || null,
      }, photo ? { profile_image: photo } : removePhoto ? { profile_image: 'remove' } : undefined);
      setMsg({ ok: true, text: 'Player updated.' });
      onSaved();
    } catch (e: any) { setMsg({ ok: false, text: e?.message || 'Could not save.' }); }
    finally { setSaving(false); }
  };

  const L = ({ t, children }: { t: string; children: React.ReactNode }) => <label className="flex flex-col gap-1"><span className="text-[12px] font-medium text-[color:var(--text2)]">{t}</span>{children}</label>;
  return (
    <SectionCard title="Edit player">
      <form noValidate onSubmit={e => { e.preventDefault(); save(); }} className="p-4 grid gap-3 sm:grid-cols-2">
        <L t="Full name *"><input className={inputCls} value={f.name} onChange={e => set('name', e.target.value)} /></L>
        <L t="Nickname"><input className={inputCls} maxLength={20} value={f.nick_name} onChange={e => set('nick_name', e.target.value)} /></L>
        <L t="Position"><select className={inputCls} value={f.position} onChange={e => set('position', e.target.value)}>{POSITIONS.map(p => <option key={p}>{p}</option>)}</select></L>
        <L t="Jersey number"><input className={inputCls} inputMode="numeric" maxLength={2} value={f.jersey_number} onChange={e => set('jersey_number', e.target.value.replace(/\D/g, ''))} /></L>
        <L t="Age"><input className={inputCls} inputMode="numeric" maxLength={2} value={f.age} onChange={e => set('age', e.target.value.replace(/\D/g, ''))} /></L>
        <L t="Nationality"><input className={inputCls} value={f.nationality} onChange={e => set('nationality', e.target.value)} /></L>
        <L t="Market value (KES)"><input className={inputCls} inputMode="numeric" value={f.market_value} onChange={e => set('market_value', e.target.value.replace(/\D/g, ''))} /></L>
        <L t="Squad role (e.g. captain)"><input className={inputCls} value={f.role} onChange={e => set('role', e.target.value)} /></L>
        <div className="sm:col-span-2">
          <ImagePicker label="Photo" shape="round" current={player.profile_url} file={photo} removed={removePhoto}
            onPick={p => { setPhoto(p); setRemovePhoto(false); }} onRemove={() => setRemovePhoto(true)} />
        </div>
        <div className="sm:col-span-2 flex items-center gap-3">
          <Btn type="submit" className="!h-11 sm:!h-9" loading={saving}>Save changes</Btn>
          {msg && <span role="status" className={`text-[13px] ${msg.ok ? 'text-[color:var(--green)]' : 'text-[color:var(--red)]'}`}>{msg.text}</span>}
        </div>
      </form>
    </SectionCard>
  );
}

// ── Transfer: find the new club by name ─────────────────────────────────────
function TransferForm({ player, onDone }: { player: PlayerProfile['player']; onDone: () => void }) {
  const [text, setText] = useState('');
  const term = useDebounced(text, 300);
  const [results, setResults] = useState<ClubLookup[]>([]);
  const [picked, setPicked] = useState<ClubLookup | null>(null);
  const [jersey, setJersey] = useState('');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (picked || term.trim().length < 2) { setResults([]); return; }
    let live = true;
    lookupClubs(term.trim()).then(r => { if (live) setResults(r.filter(c => c.id !== player.club_id)); }).catch(() => { if (live) setResults([]); });
    return () => { live = false; };
  }, [term, picked, player.club_id]);

  const go = async () => {
    if (!picked) return;
    setBusy(true); setError('');
    try { await transferPlayer(player.id, { club_id: picked.id, jersey_number: jersey ? Number(jersey) : null, note: note.trim() || undefined }); onDone(); }
    catch (e: any) { setError(e?.message || 'Transfer failed.'); }
    finally { setBusy(false); }
  };

  const noResults = useMemo(() => !picked && term.trim().length >= 2 && results.length === 0, [picked, term, results]);
  return (
    <SectionCard title="Transfer to another club" subtitle={`${player.name} is at ${player.club?.name ?? 'no club'} now`}>
      <div className="p-4 flex flex-col gap-3 max-w-xl">
        {picked ? (
          <div className="flex items-center justify-between gap-3 rounded-lg border border-green-500/30 bg-green-500/10 px-4 py-3">
            <span className="text-[14px] font-medium text-[color:var(--text)]">{picked.name}{picked.city ? ` · ${picked.city}` : ''}</span>
            <button type="button" onClick={() => { setPicked(null); setText(''); }} className="min-h-11 px-2 border-none bg-transparent cursor-pointer text-[13px] text-[color:var(--muted)] underline">Change</button>
          </div>
        ) : (
          <>
            <label className="flex flex-col gap-1"><span className="text-[12px] font-medium text-[color:var(--text2)]">Search the new club by name</span>
              <input className={inputCls} value={text} onChange={e => setText(e.target.value)} placeholder="e.g. Gor Mahia" autoComplete="off" /></label>
            {results.length > 0 && (
              <ul className="m-0 p-0 list-none rounded-lg border border-[color:var(--border)] divide-y divide-[color:var(--border)]">
                {results.map(c => <li key={c.id}><button type="button" onClick={() => setPicked(c)} className="w-full text-left px-3 py-2.5 min-h-11 bg-transparent border-none cursor-pointer text-[14px] text-[color:var(--text)] hover:bg-[color:var(--surface2)]">{c.name}{c.city && <span className="text-[color:var(--muted)]"> · {c.city}</span>}</button></li>)}
              </ul>
            )}
            {noResults && <p className="text-[12px] text-[color:var(--muted)] m-0">No club with that name. Create it first from Clubs &amp; Leagues.</p>}
          </>
        )}
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1"><span className="text-[12px] font-medium text-[color:var(--text2)]">New jersey no. <span className="font-normal text-[color:var(--muted)]">· optional</span></span>
            <input className={inputCls} inputMode="numeric" maxLength={2} value={jersey} onChange={e => setJersey(e.target.value.replace(/\D/g, ''))} /></label>
          <label className="flex flex-col gap-1"><span className="text-[12px] font-medium text-[color:var(--text2)]">Note <span className="font-normal text-[color:var(--muted)]">· optional</span></span>
            <input className={inputCls} maxLength={255} value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. loan, free transfer" /></label>
        </div>
        {error && <p role="alert" className="text-[13px] text-[color:var(--red)] m-0">{error}</p>}
        <div><Btn className="!h-11 sm:!h-9" disabled={!picked} loading={busy} onClick={go}>Transfer player</Btn></div>
      </div>
    </SectionCard>
  );
}
