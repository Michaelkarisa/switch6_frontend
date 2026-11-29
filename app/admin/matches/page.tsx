'use client';

import { useState } from 'react';
import { useQuery, patchQuery, optimistic } from '@/lib/query';
import { useViewState, useOnChange } from '@/lib/view-state';
import { useDebounced } from '@/lib/use-debounced';
import { withoutItem } from '@/lib/paged';
import { TransferOwnershipModal } from '@/components/admin/transfer-ownership-modal';
import { Modal, Field, ErrorLine } from '@/components/club-modals';
import { toast } from '@/lib/toast';
import { PageShell, Icon, StatusBadge, Btn } from '@/components/ui';
import { Pagination } from '@/components/pagination';

import { useRoleGuard } from '@/lib/auth';

import {
  adminGetMatches,
  adminForceDeleteMatch,
  adminSoftDeleteMatch,
  adminGetTrashedMatches,
  adminRestoreMatch,
  adminFlagMatch,
  adminClearMatchFlag,
  type MatchData,
  type Paginated,
  ROLES,
} from '@/lib/api';

type Tab = 'active' | 'trash';
type Filter = { status: string; author_id: string; from: string; to: string; page: number };

export default function AdminMatchesPage() {
  useRoleGuard([ROLES.SUPERADMIN, ROLES.ADMIN_CONTENT, ROLES.ADMIN]);

  // Tab + filters remembered; every page of results cached.
  const [tab,    setTab]    = useViewState<Tab>('admin:matches:tab', 'active');
  const [filter, setFilter] = useViewState<Filter>('admin:matches:filter', { status: '', author_id: '', from: '', to: '', page: 1 });
  const [actionError, setError] = useState('');
  const [flagging, setFlagging] = useState<{ match: MatchData; clear: boolean } | null>(null);
  const [acting,   setActing]   = useState<string | null>(null);
  const [reassign, setReassign] = useState<{ matchId: string; newAuthorId: string } | null>(null);
  const [confirm,  setConfirm]  = useState<{ matchId: string; action: 'softDelete' | 'force' | 'restore' } | null>(null);

  // Search by home or away team: remembered, debounced, and back to page 1 only when the text changes.
  const [text, setText] = useViewState('admin:matches:text', '');
  const term = useDebounced(text.trim(), 300);
  useOnChange(() => setFilter(f => ({ ...f, page: 1 })), [term]);

  const params: Record<string, string> = { page: String(filter.page), per_page: '20' };
  if (term)             params.search    = term;
  if (filter.status)    params.status    = filter.status;
  if (filter.author_id) params.author_id = filter.author_id;
  if (filter.from)      params.from      = filter.from;
  if (filter.to)        params.to        = filter.to;
  const key = `admin:matches:${tab}:${new URLSearchParams(params).toString()}`;
  const q = useQuery(key, () => (tab === 'trash' ? adminGetTrashedMatches(params) : adminGetMatches(params)), { staleTime: 30_000, keepPrevious: true });
  const result: Paginated<MatchData> | null = q.data ?? null;
  const loading = q.isLoading;
  const error = actionError || (q.error ? q.error.message : '');


  /** Optimistic row change: apply now, call the server, undo + show the error if it refuses. */
  const act = async (id: string, apply: () => () => void, call: () => Promise<unknown>) => {
    setActing(id); setError('');
    const r = await optimistic({ apply, run: call, invalidate: ['admin:matches', 'matches'], quiet: true });
    if (!r.ok) setError(r.message);
    setActing(null); setConfirm(null);
  };
  const dropRow = (id: string) => patchQuery<Paginated<MatchData>>(key, p => withoutItem(p, id));

  // Soft delete (move to trash), restore, force delete: the row leaves this list immediately.
  const handleSoftDelete   = (id: string) => act(id, () => dropRow(id), () => adminSoftDeleteMatch(id));
  const handleRestore      = (id: string) => act(id, () => dropRow(id), () => adminRestoreMatch(id));
  const handleForceDelete  = (id: string) => act(id, () => dropRow(id), () => adminForceDeleteMatch(id));

  const matches = result?.data ?? [];
  const meta    = result?.meta;

  return (
    <PageShell title="All Matches">
      <div className="fluid-pad flex flex-col gap-4 pb-10">

        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            {meta && <p className="text-[13px] text-[color:var(--muted)] mt-0.5">{meta.total} total</p>}
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 p-1 bg-[color:var(--surface2)] rounded-xl w-fit">
          {(['active', 'trash'] as Tab[]).map(t => (
            <button key={t} onClick={() => { setTab(t); setFilter(f => ({ ...f, page: 1 })); }}
              className={`flex items-center gap-1.5 px-4 h-8 rounded-lg text-[13px] font-medium cursor-pointer border-none transition-all capitalize ${tab === t ? 'bg-[color:var(--surface)] text-[color:var(--text)] shadow-sm' : 'bg-transparent text-[color:var(--muted)]'}`}>
              {t === 'trash' && <Icon name="delete" size={12} />}
              {t === 'trash' ? 'Deleted' : 'Active'}
            </button>
          ))}
        </div>

        {/* Filters */}
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-end">
          <div className="relative flex items-center sm:w-64">
            <span className="absolute left-3 text-[color:var(--faint)]"><Icon name="search" size={14} /></span>
            <input type="search" value={text} onChange={e => setText(e.target.value)} placeholder="Search home or away team…" aria-label="Search by home or away team"
              className="h-9 w-full pl-9 pr-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[13px] text-[color:var(--text)] outline-none" />
          </div>
          {tab === 'active' && (
            <select value={filter.status}
              onChange={e => setFilter(f => ({ ...f, status: e.target.value, page: 1 }))}
              className="h-9 px-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[13px] text-[color:var(--text)] outline-none cursor-pointer">
              <option value="">All statuses</option>
              {['scheduled','live','completed','cancelled'].map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          )}
          <fieldset className="m-0 p-0 border-none min-w-0">
            <legend className="p-0 mb-1 text-[11px] font-medium text-[color:var(--muted)]">Match date</legend>
            <div className="flex items-center gap-2 flex-wrap">
              <label className="flex items-center gap-1.5 text-[12px] text-[color:var(--muted)]">From
                <input type="date" value={filter.from} max={filter.to || undefined} onChange={e => setFilter(f => ({ ...f, from: e.target.value, page: 1 }))}
                  className="h-9 px-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[13px] text-[color:var(--text)] outline-none" />
              </label>
              <label className="flex items-center gap-1.5 text-[12px] text-[color:var(--muted)]">To
                <input type="date" value={filter.to} min={filter.from || undefined} onChange={e => setFilter(f => ({ ...f, to: e.target.value, page: 1 }))}
                  className="h-9 px-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[13px] text-[color:var(--text)] outline-none" />
              </label>
            </div>
          </fieldset>
        </div>

        {tab === 'trash' && (
          <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-orange-500/30 bg-orange-500/[.07] text-orange-400 text-[13px]">
            <Icon name="delete" size={14} />
            Showing deleted matches — restore to recover, or permanently delete to remove forever.
          </div>
        )}

        {error && <div className="px-4 py-3 rounded-xl border border-red-500/30 bg-red-500/[.08] text-[color:var(--red)] text-[13px]">{error}</div>}

        <div className="broadcast-card rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table data-keep="4,5" className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-[color:var(--border)]">
                  {['Match', 'League', 'Date', 'Status', 'Score', 'Author', 'Actions'].map(h => (
                    <th key={h} className="text-left px-4 py-3 text-[11px] font-semibold uppercase tracking-[.05em] text-[color:var(--muted)]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  Array.from({ length: 8 }).map((_, i) => (
                    <tr key={i}>{Array.from({ length: 7 }).map((_, j) => (
                      <td key={j} className="px-4 py-3"><div className="h-4 rounded bg-[color:var(--surface3)] animate-pulse" /></td>
                    ))}</tr>
                  ))
                ) : matches.length === 0 ? (
                  <tr><td colSpan={7} className="px-4 py-10 text-center text-[color:var(--muted)]">
                    {tab === 'trash' ? 'Nothing deleted' : 'No matches found'}
                  </td></tr>
                ) : matches.map((m: MatchData) => (
                  <tr key={m.id} className={`border-b border-[color:var(--border)] last:border-0 hover:bg-[color:var(--surface2)] transition-colors ${tab === 'trash' ? 'opacity-70' : ''}`}>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[color:var(--text)]">
                        {m.homeTeam?.name ?? m.home_club?.name ?? '—'} vs {m.awayTeam?.name ?? m.away_club?.name ?? '—'}
                      </div>
                      <div className="text-[11px] text-[color:var(--muted)] font-mono">{m.id.slice(0, 8)}…</div>
                    </td>
                    <td className="px-4 py-3 text-[color:var(--text2)]">
                      {typeof m.league === 'object' && m.league !== null
                        ? (m.league as { leaguename?: string; name?: string }).leaguename
                          ?? (m.league as { name?: string }).name
                          ?? 'Freindly'
                        : (m.league as string) ?? 'Freindly'}
                    </td>
                    <td className="px-4 py-3 text-[color:var(--muted)]">{new Date(m.match_date??'').toLocaleDateString() ?? '—'} . {new Date(m.match_date??'').toLocaleTimeString()}</td>
                    <td className="px-4 py-3">
                      {tab === 'trash'
                        ? <span className="px-2 py-px rounded-full text-[10px] font-bold uppercase border border-orange-500/30 bg-orange-500/10 text-orange-400">Deleted</span>
                        : <StatusBadge status={m.status} />
                      }
                      {(m.flagged_at || m.flagged) && (
                        <div className="mt-1"><span title={m.flag_reason ?? 'Flagged for misconduct'} className="px-2 py-px rounded-full text-[10px] font-bold uppercase border border-red-500/30 bg-red-500/10 text-[color:var(--red)]">Flagged · no revenue</span></div>
                      )}
                    </td>
                    <td className="px-4 py-3 font-mono text-[color:var(--text2)]">
                      {m.homeTeam?.goals ?? 0} – {m.awayTeam?.goals ?? 0}
                    </td>
                    <td className="px-4 py-3 text-[color:var(--muted)]">{m.author?.name ?? '—'}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        {tab === 'trash' ? (
                          <>
                            <button aria-label="Restore" title="Restore" onClick={() => setConfirm({ matchId: m.id, action: 'restore' })} disabled={acting === m.id}
                              className="w-8 h-8 grid place-items-center rounded-lg border-none bg-green-500/10 text-[color:var(--green)] cursor-pointer hover:bg-green-500/20 transition-colors disabled:opacity-50">
                              <Icon name="restore" size={13} />
                            </button>
                            <button aria-label="Delete permanently" title="Delete permanently" onClick={() => setConfirm({ matchId: m.id, action: 'force' })} disabled={acting === m.id}
                              className="w-8 h-8 grid place-items-center rounded-lg border-none bg-red-500/10 text-[color:var(--red)] cursor-pointer hover:bg-red-500/20 transition-colors disabled:opacity-50">
                              {acting === m.id ? <span className="spinner" /> : <Icon name="delete" size={13} />}
                            </button>
                          </>
                        ) : (
                          <>
                            <button aria-label={m.flagged_at ? 'Clear flag' : 'Flag match'} title={m.flagged_at ? 'Clear flag' : 'Flag match for misconduct (no ad revenue)'} onClick={() => setFlagging({ match: m, clear: !!m.flagged_at })}
                              className={`tap w-8 h-8 grid place-items-center rounded-lg border-none cursor-pointer transition-colors ${m.flagged_at ? 'bg-green-500/10 text-[color:var(--green)] hover:bg-green-500/20' : 'bg-orange-500/10 text-orange-400 hover:bg-orange-500/20'}`}>
                              <Icon name={m.flagged_at ? 'restore' : 'flag'} size={13} />
                            </button>
                            <button aria-label="Transfer ownership" title="Transfer ownership" onClick={() => setReassign({ matchId: m.id, newAuthorId: '' })}
                              className="w-8 h-8 grid place-items-center rounded-lg border-none bg-blue-500/10 text-[color:var(--blue)] cursor-pointer hover:bg-blue-500/20 transition-colors">
                              <Icon name="transfer" size={13} />
                            </button>
                            <button aria-label="Delete" title="Delete" onClick={() => setConfirm({ matchId: m.id, action: 'softDelete' })} disabled={acting === m.id}
                              className="w-8 h-8 grid place-items-center rounded-lg border-none bg-red-500/10 text-[color:var(--red)] cursor-pointer hover:bg-red-500/20 transition-colors disabled:opacity-50">
                              {acting === m.id ? <span className="spinner" /> : <Icon name="delete" size={13} />}
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {meta && meta.last_page > 1 && (
            <Pagination onPrev={() => setFilter(f => ({ ...f, page: f.page - 1 }))} onNext={() => setFilter(f => ({ ...f, page: f.page + 1 }))} prevDisabled={meta.current_page <= 1} nextDisabled={meta.current_page >= meta.last_page} busy={q.isFetching}>
                Page {meta.current_page} of {meta.last_page}
              </Pagination>
          )}
        </div>

        {/* Action confirm modal */}
        {confirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
            <div className="bg-[color:var(--surface)] rounded-2xl border border-[color:var(--border)] p-4 sm:p-6 w-full max-w-sm mx-4 shadow-2xl">
              <h3 className="text-[16px] font-semibold text-[color:var(--text)] mb-2">
                {confirm.action === 'softDelete' ? 'Delete match?' :
                 confirm.action === 'restore'    ? 'Restore match?'       :
                                                   'Delete match forever?'}
              </h3>
              <p className="text-[13px] text-[color:var(--muted)] mb-5">
                {confirm.action === 'softDelete' ? 'The match will be deleted. You can restore it from Deleted.' :
                 confirm.action === 'restore'    ? 'The match will be restored and visible again.' :
                                                   'This permanently deletes the match, all its lineups and scorers. This cannot be undone.'}
              </p>
              <div className="flex gap-2">
                <button onClick={() => setConfirm(null)} className="flex-1 h-9 rounded-lg border border-[color:var(--border)] bg-transparent text-[13px] text-[color:var(--text)] cursor-pointer">Cancel</button>
                <button
                  onClick={() => {
                    if (confirm.action === 'softDelete') handleSoftDelete(confirm.matchId);
                    if (confirm.action === 'restore')    handleRestore(confirm.matchId);
                    if (confirm.action === 'force')      handleForceDelete(confirm.matchId);
                  }}
                  disabled={acting === confirm.matchId}
                  className="flex-1 h-9 rounded-lg border-none text-white text-[13px] font-semibold cursor-pointer disabled:opacity-50"
                  style={{ background: confirm.action === 'restore' ? 'var(--green)' : 'var(--red)' }}>
                  {acting === confirm.matchId ? <span className="spinner" /> :
                    confirm.action === 'softDelete' ? 'Delete' :
                    confirm.action === 'restore'    ? 'Restore'       :
                                                      'Delete Forever'}
                </button>
              </div>
            </div>
          </div>
        )}

        {flagging && <FlagMatchModal match={flagging.match} clear={flagging.clear} onClose={() => setFlagging(null)} onDone={() => { setFlagging(null); q.refetch(); }} />}

        {reassign && (() => {
          const m = matches.find(x => x.id === reassign.matchId);
          const label = m ? `${(m as any).homeTeam?.name ?? (m as any).home_club?.name ?? 'Home'} vs ${(m as any).awayTeam?.name ?? (m as any).away_club?.name ?? 'Away'}` : 'this match';
          return <TransferOwnershipModal kind="match" id={reassign.matchId} name={label} currentOwnerId={(m as any)?.author_id}
            onClose={() => setReassign(null)} onDone={() => { setReassign(null); q.refetch(); }} />;
        })()}
      </div>
    </PageShell>
  );
}

const flagInput = 'w-full px-3 py-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[14px] text-[color:var(--text)] outline-none focus:border-green-500/50';

/** Flag a match for misconduct (or clear the flag). The reason is required: the broadcaster is told it. */
function FlagMatchModal({ match, clear, onClose, onDone }: { match: MatchData; clear: boolean; onClose: () => void; onDone: () => void }) {
  const name = `${match.homeTeam?.name ?? (match as any).home_club?.name ?? 'Home'} vs ${match.awayTeam?.name ?? (match as any).away_club?.name ?? 'Away'}`;
  const [text, setText] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const min = clear ? 5 : 10;

  const submit = async () => {
    if (text.trim().length < min) { setError(`Give a reason of at least ${min} characters.`); return; }
    setBusy(true); setError('');
    try {
      if (clear) { await adminClearMatchFlag(match.id, text.trim()); toast.success('Flag cleared. Ad revenue is restored.'); }
      else { await adminFlagMatch(match.id, text.trim()); toast.success('Match flagged. It earns no ad revenue.'); }
      onDone();
    } catch (e: any) { setError(e?.message || 'That did not work.'); }
    finally { setBusy(false); }
  };

  return (
    <Modal title={clear ? 'Clear flag' : 'Flag match'} onClose={onClose} onSubmit={submit}>
      <p className="text-[13px] text-[color:var(--text)] m-0">
        {clear
          ? <>Clearing the flag on <strong>{name}</strong> restores the broadcaster’s ad revenue for this match.</>
          : <>Flag <strong>{name}</strong> for misconduct. Sponsors may see it as bad for their brand, so <strong>the broadcaster earns no ad revenue for this match</strong>. The broadcaster is told the reason.{match.is_league_fixture ? ' This is a league match, so the broadcasters’ matches for it are flagged too.' : ''}</>}
      </p>
      <Field label={clear ? 'Why is the flag being cleared?' : 'What happened?'} required>
        <textarea className={flagInput} rows={3} maxLength={1000} value={text} onChange={e => setText(e.target.value)}
          placeholder={clear ? 'e.g. Appeal upheld: the incident was outside the match' : 'e.g. Players and staff brawled on the pitch; the referee abandoned the match'} />
      </Field>
      <ErrorLine msg={error} />
      <div className="flex justify-end gap-2">
        <Btn variant="ghost" className="!h-11 sm:!h-9" onClick={onClose}>Cancel</Btn>
        <Btn type="submit" variant={clear ? 'primary' : 'danger'} className="!h-11 sm:!h-9" loading={busy}>{clear ? 'Clear flag' : 'Flag match'}</Btn>
      </div>
    </Modal>
  );
}
