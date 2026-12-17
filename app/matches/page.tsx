'use client';

import { Suspense, useEffect, useRef, useState, useMemo } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { PageShell, MatchesListSkeleton, EmptyState, StatusBadge, Icon } from '@/components/ui';
import { UserPrefs, getBillingOptions, getMatchesByAuthorId, getReceivedSharedLineups, importSharedLineup, deleteSharedLineup, type MatchData, type ShareLineupData } from '@/lib/api';
import { useQuery, qk, patchQuery, optimistic, invalidateQueries } from '@/lib/query';
import { useViewState } from '@/lib/view-state';
import { useRoleGuard, usePermissions } from '@/lib/auth';
import { ROLES } from '@/lib/api';
import { ImageIcon } from 'lucide-react';

const FILTERS = [
  { key: 'all',       label: 'All'       },
  { key: 'live',      label: 'Live'      },
  { key: 'scheduled', label: 'Scheduled' },
  { key: 'completed', label: 'Completed'  },
  { key: 'cancelled', label: 'Cancelled' },
];

const PAGE_SIZE = 20;

function TeamBadge({ name }: { name?: string }) {
  return (
    <div className="w-8 h-8 rounded-lg bg-[color:var(--surface3)] border border-[color:var(--border)] flex items-center justify-center font-semibold text-sm text-[color:var(--green)] shrink-0 sm:w-9 sm:h-9">
      {name?.[0]?.toUpperCase() ?? '?'}
    </div>
  );
}

function ScoreDisplay({ homeScore, awayScore, status }: {
  homeScore?: number | null; awayScore?: number | null; status?: string;
}) {
  const isFinished = status === 'completed';
  const hasScores  = homeScore != null && awayScore != null;
  if (!hasScores && !isFinished) {
    return <span className="text-[12px] font-medium text-[color:var(--muted)] px-2 py-1 rounded-md bg-[color:var(--surface2)] sm:px-3 sm:text-[13px]">VS</span>;
  }
  return (
    <div className="flex items-center gap-1.5 px-2 py-1 rounded-md bg-[color:var(--surface3)] border border-[color:var(--border)] sm:gap-2 sm:px-3 sm:py-1.5">
      <span className={`text-[13px] font-bold sm:text-[15px] ${isFinished && (homeScore ?? 0) > (awayScore ?? 0) ? 'text-[color:var(--green)]' : 'text-[color:var(--text)]'}`}>
        {homeScore ?? 0}
      </span>
      <span className="text-[color:var(--faint)] text-[11px]">•</span>
      <span className={`text-[13px] font-bold sm:text-[15px] ${isFinished && (awayScore ?? 0) > (homeScore ?? 0) ? 'text-[color:var(--green)]' : 'text-[color:var(--text)]'}`}>
        {awayScore ?? 0}
      </span>
    </div>
  );
}

// useSearchParams needs a Suspense boundary above it.
export default function MatchesPage() {
  return <Suspense fallback={null}><MatchesContent /></Suspense>;
}

function MatchesContent() {
  useRoleGuard([ROLES.BROADCASTER, ROLES.SUPERADMIN, ROLES.ADMIN_CONTENT, ROLES.ADMIN]);
  const router = useRouter();
  const can    = usePermissions();
  const highlightParam = useSearchParams().get('highlight');
  const [highlightId, setHighlightId] = useState<string | null>(null);
  const handled = useRef<string | null>(null);

  // Filter / search / page are remembered, so coming back from a match restores the list as you left it.
  // An admin pilot can switch pay-per-match off for some clubs; then the match card has no Pay button.
  const billingQ = useQuery('pay:billing-options', getBillingOptions, { staleTime: 60_000 });
  const perMatchOn = billingQ.data?.per_match !== false;
  const [filter, setFilter] = useViewState('matches:filter', 'all');
  const [search, setSearch] = useViewState('matches:search', '');
  const [page,   setPage]   = useViewState('matches:page', 1);
  const changeFilter = (f: string) => { setFilter(f); setPage(1); };
  const changeSearch = (v: string) => { setSearch(v); setPage(1); };

  // Cached + shared with the dashboard — no request when it's already loaded.
  const uid = typeof window === 'undefined' ? null : UserPrefs.get()?.id ?? null;
  const matchesQ = useQuery(uid ? qk.myMatches(uid) : null, () => getMatchesByAuthorId(uid!), { staleTime: 60_000 });
  const allMatches = useMemo(() => Object.values(matchesQ.data ?? {}), [matchesQ.data]);
  const loading = !uid || matchesQ.isLoading;

  // Shared lineups (only fetched once the panel is opened, then cached)
  const [sharedOpen,   setSharedOpen]   = useState(false);
  const sharedQ = useQuery(qk.sharedLineups(), getReceivedSharedLineups, { enabled: sharedOpen, staleTime: 60_000 });
  const sharedLoading = sharedOpen && sharedQ.isLoading;
  const sharedLineups: ShareLineupData[] = sharedQ.data ?? [];
  const [importingId,  setImportingId]  = useState<string | null>(null);
  const [importTarget, setImportTarget] = useState('');

  useEffect(() => { if (!UserPrefs.get()) router.replace('/login'); }, [router]);

  const filtered = useMemo(() => allMatches.filter(m => {
    const matchesFilter = filter === 'all' || m.status?.toLowerCase() === filter;
    const matchesSearch = !search ||
      [m.homeTeam?.name ?? m.home_club?.name ?? '—', m.awayTeam?.name ?? m.away_club?.name ?? '—', m.league.name, m.stadium]
        .some(v => v?.toLowerCase().includes(search.toLowerCase()));
    return matchesFilter && matchesSearch;
  }), [allMatches, filter, search]);

  // Opened from a notification (?highlight=<id>): clear the filter and search, jump to the page that
  // holds the match, scroll to it and flash it. Runs once per link; the param is then dropped from the URL.
  useEffect(() => {
    if (!highlightParam || loading || handled.current === highlightParam) return;
    handled.current = highlightParam;
    const idx = [...allMatches].findIndex(m => m.id === highlightParam);
    router.replace('/matches', { scroll: false });
    if (idx === -1) return;                       // not one of this person's matches: just show the list
    setFilter('all'); setSearch('');
    setPage(Math.floor(idx / PAGE_SIZE) + 1);
    setHighlightId(highlightParam);
  }, [highlightParam, loading, allMatches, router, setFilter, setSearch, setPage]);

  useEffect(() => {
    if (!highlightId) return;
    const t = setTimeout(() => document.getElementById(`match-${highlightId}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 80);
    const off = setTimeout(() => setHighlightId(null), 3500);
    return () => { clearTimeout(t); clearTimeout(off); };
  }, [highlightId]);

  const totalPages  = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginated   = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const shareToWhatsApp = (match: MatchData) => {
    const hs = match.homeTeam?.goals ?? '–';
    const as_ = match.awayTeam?.goals ?? '–';
    const text = `🏟️ *${match.homeTeam?.name ?? match.home_club?.name ?? '—'}* ${hs} – ${as_} *${match.awayTeam?.name ?? match.away_club?.name ?? '—'}*\n🏆 ${match.league?.name ?? 'League'}\n📅 ${match.date}${match.time ? ` at ${match.time}` : ''}\n📍 ${match.stadium ?? ''}\n⚽ Status: ${match.status?.toUpperCase() ?? ''}\n🔗 ID: ${match.id}`;
    window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, '_blank');
  };

  const loadSharedLineups = () => setSharedOpen(true);

  // Only matches the recipient owns that actually field the shared club —
  // mirrors the backend's own validation so the picker can't offer an
  // invalid target.
  const eligibleTargetsFor = (share: ShareLineupData) =>
    allMatches.filter(m => m.homeTeam?.id === share.club_id || m.awayTeam?.id === share.club_id);

  const handleImport = async (share: ShareLineupData) => {
    if (!importTarget) return;
    setImportingId(share.id);
    try {
      await importSharedLineup(share.id, importTarget);
      invalidateQueries('match'); // the target match's lineup just changed
      const target = allMatches.find(m => m.id === importTarget);
      setSharedOpen(false);
      router.push(`/matches/${target?.slug ?? importTarget}/lineup`);
    } catch (e: any) {
      alert(e.message || 'Could not import this lineup. Please try again.');
    } finally {
      setImportingId(null);
      setImportTarget('');
    }
  };

  // Optimistic: the card disappears at once; it comes back (with a message) if the server refuses.
  const handleDismissShare = (share: ShareLineupData) =>
    optimistic({
      apply: () => patchQuery<ShareLineupData[]>(qk.sharedLineups(), list => list.filter(s => s.id !== share.id)),
      run: () => deleteSharedLineup(share.id),
      failureMessage: 'Couldn’t dismiss that shared lineup — it was restored.',
    });

  return (
    <PageShell title="Matches">
      <div className="fluid-pad flex flex-col gap-4 pb-10">

        {/* Header */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <p className="text-[13px] text-[color:var(--muted)] mt-0.5">
              {filtered.length} match{filtered.length !== 1 ? 'es' : ''}
              {filtered.length !== allMatches.length ? ` of ${allMatches.length}` : ''}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={loadSharedLineups}
              className="flex items-center gap-2 px-3.5 h-9 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[color:var(--text)] text-[13px] font-medium cursor-pointer hover:border-green-500/40 transition-colors">
              <Icon name="share" size={14} /> Shared lineups
            </button>
            {can.createMatch && (
              <Link href="/matches/create"
                className="flex items-center gap-2 px-4 h-9 rounded-lg border-none bg-[color:var(--green)] text-white text-[13px] font-semibold no-underline cursor-pointer">
                <Icon name="add-circle" size={14} /> Create match
              </Link>
            )}
          </div>
        </div>

        {/* Filters: search full-width on mobile, inline on sm */}
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="relative flex items-center">
            <span className="absolute left-3 text-[color:var(--faint)]"><Icon name="search" size={14} /></span>
            <input value={search} onChange={e => changeSearch(e.target.value)}
              placeholder="Search home or away team…"
              className="h-9 w-full pl-9 pr-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[13px] text-[color:var(--text)] outline-none sm:w-56" />
          </div>
          {/* Filter pills: scrollable row on mobile */}
          <div className="flex gap-1 overflow-x-auto p-1 bg-[color:var(--surface2)] rounded-xl scrollbar-none">
            {FILTERS.map(f => (
              <button key={f.key} onClick={() => changeFilter(f.key)}
                className={`whitespace-nowrap px-3 h-7 rounded-lg text-[12px] font-medium cursor-pointer border-none transition-all ${filter === f.key ? 'bg-[color:var(--surface)] text-[color:var(--text)] shadow-sm' : 'bg-transparent text-[color:var(--muted)]'}`}>
                {f.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <MatchesListSkeleton />
        ) : filtered.length === 0 ? (
          <EmptyState
            icon="soccer"
            title="No matches found"
            subtitle={search || filter !== 'all' ? 'Try adjusting your filters.' : 'Create your first match to get started.'}
            action={can.createMatch ? { label: 'Create match', href: '/matches/create' } : undefined}
          />
        ) : (
          <>
            <div className="flex flex-col gap-2">
              {paginated.map(match => (
                <div key={match.id} id={`match-${match.id}`} className={`broadcast-card rounded-lg px-3 py-3 flex items-center gap-2 sm:px-4 sm:gap-4 transition-shadow duration-500 ${highlightId === match.id ? 'ring-2 ring-[color:var(--green)] shadow-[0_0_0_6px_rgba(34,197,94,.12)]' : ''}`}>
                  <TeamBadge name={match.homeTeam?.name ?? match.home_club?.name ?? '—'} />
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-1.5 mb-0.5 flex-wrap">
                      <span className="font-medium text-[13px] text-[color:var(--text)] truncate">
                        {match.homeTeam?.name ?? match.home_club?.name ?? '—'} vs {match.awayTeam?.name ?? match.away_club?.name ?? '—'}
                      </span>
                      <StatusBadge status={match.status} />
                      {match.flagged && (
                        <span title="Flagged for misconduct. This match earns no ad revenue." className="px-2 py-px rounded-full text-[10px] font-bold uppercase border border-red-500/30 bg-red-500/10 text-[color:var(--red)]">Flagged</span>
                      )}
                    </div>
                    <div className="text-[11px] text-[color:var(--muted)] truncate">
                      {match.league.name} · {match.date}{match.time ? ` · ${match.time}` : ''}
                    </div>
                    {/* Stadium on its own line on very small screens */}
                    {match.stadium && (
                      <div className="text-[11px] text-[color:var(--faint)] truncate sm:hidden">{match.stadium}</div>
                    )}
                  </div>

                  <ScoreDisplay homeScore={match.homeTeam?.goals} awayScore={match.awayTeam?.goals} status={match.status} />

                  <div className="flex items-center gap-1 shrink-0">
                    <button onClick={() => shareToWhatsApp(match)} title="Share on WhatsApp" aria-label="Share on WhatsApp"
                      className="tap w-7 h-7 grid place-items-center rounded-lg border-none bg-green-500/10 text-[color:var(--green)] cursor-pointer hover:bg-green-500/20 transition-colors sm:w-8 sm:h-8">
                      <Icon name="share" size={13} />
                    </button>
                    {can.manageLineups && (
                      <Link href={`/matches/${match.slug}/lineup`} title="Lineup" 
                        className="tap w-7 h-7 grid place-items-center rounded-lg no-underline bg-[color:var(--surface2)] text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--surface3)] transition-colors sm:w-8 sm:h-8">
                        <img src={'/lineup.png'} alt='lineup' height={20} width={20} color='white'/>
                      </Link>
                    )}
                    {can.editMatch && (
                      <Link href={`/matches/${match.slug}/edit`} title="Edit match" aria-label="Edit match"
                        className="tap w-7 h-7 grid place-items-center rounded-lg no-underline bg-[color:var(--surface2)] text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--surface3)] transition-colors sm:w-8 sm:h-8">
                        <Icon name="edit" size={13} />
                      </Link>
                    )}
                    {perMatchOn && ['scheduled', 'upcoming', 'live'].includes((match.status ?? '').toLowerCase()) && !match.is_league_fixture && (
                      <Link href={`/payment?match=${match.id}`} title="Pay for this match (video quality and ads)" aria-label="Pay for this match"
                        className="tap w-7 h-7 grid place-items-center rounded-lg no-underline bg-green-500/10 text-[color:var(--green)] hover:bg-green-500/20 transition-colors sm:w-8 sm:h-8">
                        <Icon name="payment" size={13} />
                      </Link>
                    )}
                    {match.status === 'completed' && (
                      <Link href={`/matches/${match.slug}/replay`} title={match.has_replay ? 'Watch replay and events' : 'Match events'} aria-label={match.has_replay ? 'Watch replay and events' : 'Match events'}
                        className="tap w-7 h-7 grid place-items-center rounded-lg no-underline bg-[color:var(--surface2)] text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--surface3)] transition-colors sm:w-8 sm:h-8">
                        <Icon name="play" size={13} />
                      </Link>
                    )}
                     <Link href={`/matches/${match.slug}/analytics`} title="Match Analytics" aria-label="Match analytics"
                        className="tap w-7 h-7 grid place-items-center rounded-lg no-underline bg-[color:var(--surface2)] text-[color:var(--muted)] hover:text-[color:var(--text)] hover:bg-[color:var(--surface3)] transition-colors sm:w-8 sm:h-8">
                        <Icon name="analytics" size={13} />
                      </Link>
                  </div>
                </div>
              ))}
            </div>

            {/* Pagination: compact on mobile */}
            {totalPages > 1 && (
              <div className="flex items-center justify-between pt-1 flex-wrap gap-2">
                <span className="text-[12px] text-[color:var(--muted)]">
                  Page {currentPage} of {totalPages} · {filtered.length} matches
                </span>
                <div className="flex gap-1.5 flex-wrap">
                  <button onClick={() => setPage(p => p - 1)} disabled={currentPage <= 1}
                    className="px-3 h-8 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[12px] text-[color:var(--text)] cursor-pointer disabled:opacity-40">
                    ←
                  </button>
                  {Array.from({ length: Math.min(5, totalPages) }, (_, i) => {
                    const pg = currentPage <= 3 ? i + 1
                      : currentPage >= totalPages - 2 ? totalPages - 4 + i
                      : currentPage - 2 + i;
                    if (pg < 1 || pg > totalPages) return null;
                    return (
                      <button key={pg} onClick={() => setPage(pg)}
                        className={`w-8 h-8 rounded-lg border text-[12px] cursor-pointer transition-colors ${pg === currentPage ? 'border-green-500/40 bg-green-500/10 text-[color:var(--green)] font-semibold' : 'border-[color:var(--border)] bg-[color:var(--surface2)] text-[color:var(--muted)]'}`}>
                        {pg}
                      </button>
                    );
                  })}
                  <button onClick={() => setPage(p => p + 1)} disabled={currentPage >= totalPages}
                    className="px-3 h-8 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[12px] text-[color:var(--text)] cursor-pointer disabled:opacity-40">
                    →
                  </button>
                </div>
              </div>
            )}
          </>
        )}
      </div>

      {sharedOpen && (
        <div className="fixed inset-0 z-[200] flex items-center justify-center bg-black/45 backdrop-blur-sm" onClick={() => setSharedOpen(false)}>
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-md mx-4 rounded-xl broadcast-card overflow-hidden max-h-[80vh] flex flex-col">
            <div className="flex items-center justify-between px-5 py-4 border-b border-[color:var(--border)] shrink-0">
              <div className="text-[15px] font-semibold text-[color:var(--text)]">Shared lineups</div>
              <button onClick={() => setSharedOpen(false)} aria-label="Close shared lineups" className="w-8 h-8 rounded-md grid place-items-center text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer border-none bg-transparent">
                <Icon name="close" size={16} />
              </button>
            </div>

            <div className="p-4 overflow-y-auto flex flex-col gap-2.5">
              {sharedLoading ? (
                <div className="text-[13px] text-[color:var(--muted)] text-center py-6">Loading…</div>
              ) : sharedLineups.length === 0 ? (
                <div className="text-[13px] text-[color:var(--muted)] text-center py-6">
                  No lineups have been shared with you yet.
                </div>
              ) : (
                sharedLineups.map(share => {
                  const targets = eligibleTargetsFor(share);
                  const isChoosing = importingId === null && targets.length > 0;
                  return (
                    <div key={share.id} className="rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] p-3.5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[13px] font-medium text-[color:var(--text)]">
                            {share.club?.name ?? 'A lineup'}
                          </div>
                          <div className="text-[11px] text-[color:var(--muted)] mt-0.5">
                            Shared by {share.sender?.name ?? 'a broadcaster'}
                            {share.match && ` · from ${share.match.homeTeam?.name ?? share.match.home_club?.name ?? '—'} vs ${share.match.awayTeam?.name ?? share.match.away_club?.name ?? '—'}`}
                          </div>
                          {share.status === 'imported' && (
                            <span className="inline-block mt-1.5 text-[10px] font-semibold uppercase tracking-[.04em] text-green-400">Imported</span>
                          )}
                        </div>
                        <button onClick={() => handleDismissShare(share)} title="Dismiss" aria-label="Dismiss shared lineup"
                          className="w-7 h-7 shrink-0 rounded-md grid place-items-center text-[color:var(--faint)] hover:text-[color:var(--text)] cursor-pointer border-none bg-transparent">
                          <Icon name="close" size={12} />
                        </button>
                      </div>

                      {share.status !== 'imported' && (
                        targets.length === 0 ? (
                          <p className="text-[11px] text-[color:var(--faint)] mt-2.5">
                            You don't have any matches involving {share.club?.name ?? 'this club'} to import into yet.
                          </p>
                        ) : (
                          <div className="mt-2.5 flex items-center gap-2">
                            <select
                              value={importingId === share.id ? importTarget : ''}
                              onChange={(e) => { setImportingId(share.id); setImportTarget(e.target.value); }}
                              className="flex-1 h-8 px-2 rounded-md border border-[color:var(--border)] bg-[color:var(--surface)] text-[12px] text-[color:var(--text)] outline-none"
                            >
                              <option value="">Choose a match…</option>
                              {targets.map(m => (
                                <option key={m.id} value={m.id}>
                                  {m.homeTeam?.name ?? m.home_club?.name ?? '—'} vs {m.awayTeam?.name ?? m.away_club?.name ?? '—'} · {m.date}
                                </option>
                              ))}
                            </select>
                            <button
                              onClick={() => handleImport(share)}
                              disabled={importingId !== share.id || !importTarget}
                              className="h-8 px-3 rounded-md border-none bg-[color:var(--green)] text-white text-[12px] font-semibold cursor-pointer disabled:opacity-40"
                            >
                              Import
                            </button>
                          </div>
                        )
                      )}
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </PageShell>
  );
}
