'use client';

import { useState, useRef, useEffect } from 'react';
import { Home, Plane, Trophy, X } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { PageShell, Icon } from '@/components/ui';
import { invalidateQueries } from '@/lib/query';
import { loadPersisted, savePersisted, clearPersisted, persistedKeys } from '@/lib/drafts';
import { searchClubsCached, searchLeaguesCached, searchRefereesCached } from '@/lib/queries';
import { refreshListsIfLoaded } from '@/lib/management-store';
import { useRoleGuard } from '@/lib/auth';
import {
  UserPrefs,
  searchClubs,
  searchLeagues,
  searchReferees,
  addClub,
  addReferee,
  addLeague,
  addMatch,
  getLeagueFixtures,
  type LeagueFixtureOption,
  ROLES,
  type Club,
  type Referee,
  type League,
} from '@/lib/api';

const FORMATIONS = ['4-3-3', '4-4-2', '4-2-3-1', '3-5-2', '3-4-3', '5-3-2', '4-5-1', '4-1-4-1'];
const STATUSES = ['upcoming', 'scheduled', 'live'];

export default function CreateMatchPage() {
  useRoleGuard([ROLES.BROADCASTER, ROLES.SUPERADMIN, ROLES.ADMIN_CONTENT, ROLES.ADMIN]);
  const router = useRouter();

  const [venue, setVenue] = useState('');
  const [date, setDate] = useState('');
  const [time, setTime] = useState('');
  const [status, setStatus] = useState('upcoming');
  const [homeFormation, setHomeFormation] = useState('4-4-2');
  const [awayFormation, setAwayFormation] = useState('4-4-2');

  const [homeClub, setHomeClub] = useState<Club | null>(null);
  const [awayClub, setAwayClub] = useState<Club | null>(null);
  const [referee, setReferee] = useState<Referee | null>(null);
  const [league, setLeague] = useState<League | null>(null);
  const [leagueType, setLeagueType] = useState<'League' | 'Friendly'>('League');

  // League fixtures (the league's official match). Optional: reference one, or create this as the fixture itself.
  const [fixtures, setFixtures] = useState<LeagueFixtureOption[]>([]);
  const [fixtureId, setFixtureId] = useState<string | null>(null);
  const [asFixture, setAsFixture] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');

  const [clubQuery, setClubQuery] = useState('');
  const [clubResults, setClubResults] = useState<Club[]>([]);
  const [clubTarget, setClubTarget] = useState<'home' | 'away' | null>(null);
  const [clubSearched, setClubSearched] = useState(false);

  const [refQuery, setRefQuery] = useState('');
  const [refResults, setRefResults] = useState<Referee[]>([]);
  const [refSearched, setRefSearched] = useState(false);

  const [leagueQuery, setLeagueQuery] = useState('');
  const [leagueResults, setLeagueResults] = useState<League[]>([]);
  const [leagueSearched, setLeagueSearched] = useState(false);

  const [showNewClub, setShowNewClub] = useState(false);
  const [newClubName, setNewClubName] = useState('');
  const [newClubCity, setNewClubCity] = useState('');
  const [newClubStadium, setNewClubStadium] = useState('');
  const [newClubUrl, setNewClubUrl] = useState('');
  const [savingClub, setSavingClub] = useState(false);

  const [showNewRef, setShowNewRef] = useState(false);
  const [newRefName, setNewRefName] = useState('');
  const [savingRef, setSavingRef] = useState(false);

  const [showNewLeague, setShowNewLeague] = useState(false);
  const [newLeagueName, setNewLeagueName] = useState('');
  // The full league name is the name plus the season (e.g. "... Shield Cup 2026/2027"); region is required too.
  const [newLeagueSeason, setNewLeagueSeason] = useState(String(new Date().getFullYear()));
  const [newLeagueRegion, setNewLeagueRegion] = useState('National');
  const [savingLeague, setSavingLeague] = useState(false);

  const searchTimeout = useRef<NodeJS.Timeout | undefined>(undefined);

  // ── Draft: everything typed or picked here is saved as you go, so a refresh, crash or lost
  // connection doesn't send you back to the start. It is cleared when the match is created.
  const draftKey = persistedKeys.createMatch(UserPrefs.get()?.id ?? 'anon');
  const [draftRestored, setDraftRestored] = useState(false);
  const [draftReady, setDraftReady] = useState(false);
  useEffect(() => {
    const d = loadPersisted<{
      venue: string; date: string; time: string; status: string; homeFormation: string; awayFormation: string;
      homeClub: Club | null; awayClub: Club | null; referee: Referee | null; league: League | null; leagueType: 'League' | 'Friendly';
    }>(draftKey);
    if (d) {
      setVenue(d.venue ?? ''); setDate(d.date ?? ''); setTime(d.time ?? ''); setStatus(d.status ?? 'upcoming');
      setHomeFormation(d.homeFormation ?? '4-4-2'); setAwayFormation(d.awayFormation ?? '4-4-2');
      setHomeClub(d.homeClub ?? null); setAwayClub(d.awayClub ?? null); setReferee(d.referee ?? null);
      setLeague(d.league ?? null); setLeagueType(d.leagueType ?? 'League');
      setDraftRestored(true);
    }
    setDraftReady(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!draftReady) return;
    const empty = !venue && !date && !time && !homeClub && !awayClub && !referee && !league;
    if (empty) { clearPersisted(draftKey); return; }
    const t = setTimeout(() => savePersisted(draftKey, { venue, date, time, status, homeFormation, awayFormation, homeClub, awayClub, referee, league, leagueType }), 300);
    return () => clearTimeout(t);
  }, [draftReady, draftKey, venue, date, time, status, homeFormation, awayFormation, homeClub, awayClub, referee, league, leagueType]);
  const discardDraft = () => {
    clearPersisted(draftKey);
    setVenue(''); setDate(''); setTime(''); setStatus('upcoming'); setHomeFormation('4-4-2'); setAwayFormation('4-4-2');
    setHomeClub(null); setAwayClub(null); setReferee(null); setLeague(null); setLeagueType('League'); setDraftRestored(false);
  };

  const inputClass =
    'w-full h-[42px] px-3 rounded-[7px] border border-[var(--border)] bg-[var(--field-bg)] text-[14px] text-[var(--text)] font-normal outline-none placeholder:text-[var(--faint)] focus:border-[var(--green)] focus:ring-2 focus:ring-[var(--green)]/10';
  const labelClass = 'mb-1.5 block text-[12px] font-[500] tracking-[.03em] text-[var(--muted)]';
  const cardClass = 'relative mb-5 rounded-lg border border-[var(--border)] bg-[var(--card-bg)] p-6';
  const dropdownClass = 'mt-2 w-full max-h-56 overflow-y-auto rounded-lg border border-[var(--border)] bg-[var(--card-bg)] shadow-xl';
  const dropdownItemClass = 'cursor-pointer border-b border-[var(--border)] px-4 py-3 text-sm text-[var(--text)] transition hover:bg-green-500/10';

  const doSearchClub = (q: string, side: 'home' | 'away') => {
    setClubQuery(q);
    setClubTarget(side);
    setClubSearched(false);
    clearTimeout(searchTimeout.current);

    if (q.length < 2) { setClubResults([]); return; }

    searchTimeout.current = setTimeout(async () => {
      try {
        setClubResults(await searchClubsCached(q));
      } catch {
        setClubResults([]);
      } finally {
        setClubSearched(true);
      }
    }, 400);
  };

  const doSearchRef = (q: string) => {
    setRefQuery(q);
    setRefSearched(false);
    clearTimeout(searchTimeout.current);

    if (q.length < 2) { setRefResults([]); return; }

    searchTimeout.current = setTimeout(async () => {
      try {
        setRefResults(await searchRefereesCached(q));
      } catch {
        setRefResults([]);
      } finally {
        setRefSearched(true);
      }
    }, 400);
  };

  const doSearchLeague = (q: string) => {
    setLeagueQuery(q);
    setLeagueSearched(false);
    clearTimeout(searchTimeout.current);

    if (q.length < 2) { setLeagueResults([]); return; }

    searchTimeout.current = setTimeout(async () => {
      try {
        setLeagueResults(await searchLeaguesCached(q));
      } catch {
        setLeagueResults([]);
      } finally {
        setLeagueSearched(true);
      }
    }, 400);
  };

  const handleCreateClub = async () => {
    if (!newClubName) return;
    setSavingClub(true);
    try {
      const club = await addClub({
        name: newClubName,
        display_name: newClubName.trim().slice(0, 10),   // required by the API (max 10 characters)
        city: newClubCity,
        stadium: newClubStadium,
        logo_url: newClubUrl,
      });
      // New club exists now: cached searches and the management lists must include it.
      invalidateQueries('search:clubs'); refreshListsIfLoaded();
      if (clubTarget === 'home') setHomeClub(club);
      if (clubTarget === 'away') setAwayClub(club);
      setShowNewClub(false);
      setNewClubName('');
      setNewClubCity('');
      setNewClubStadium('');
      setNewClubUrl('');
      setClubQuery('');
      setClubResults([]);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSavingClub(false);
    }
  };

  const handleCreateRef = async () => {
    if (!newRefName) return;
    setSavingRef(true);
    try {
      setReferee(await addReferee({ name: newRefName }));
      invalidateQueries('search:referees');
      setShowNewRef(false);
      setNewRefName('');
      setRefQuery('');
      setRefResults([]);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSavingRef(false);
    }
  };

  const handleCreateLeague = async () => {
    if (!newLeagueName.trim()) return setError('Enter the league name.');
    if (!/^\d{4}(\/\d{4})?$/.test(newLeagueSeason.trim())) return setError('Season looks like 2026 or 2026/2027.');
    if (!newLeagueRegion.trim()) return setError('Enter the league’s region.');
    setSavingLeague(true);
    try {
      setLeague(await addLeague({ leaguename: newLeagueName.trim(), season: newLeagueSeason.trim(), region: newLeagueRegion.trim(), type: 'League' }));
      invalidateQueries('search:leagues'); refreshListsIfLoaded();
      setShowNewLeague(false);
      setNewLeagueName('');
      setLeagueQuery('');
      setLeagueResults([]);
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSavingLeague(false);
    }
  };

  // Once league, clubs and date/time are set, look for the league's own match at that exact time.
  useEffect(() => {
    setFixtureId(null);
    if (leagueType !== 'League' || !league || !homeClub || !awayClub || !date || !time || asFixture) { setFixtures([]); return; }
    let cancelled = false;
    const t = setTimeout(async () => {
      try {
        const list = await getLeagueFixtures(league.id, new Date(`${date}T${time}:00.000Z`).toISOString(), homeClub.id, awayClub.id);
        if (!cancelled) setFixtures(list.filter(f => !f.already_linked));
      } catch { if (!cancelled) setFixtures([]); }   // not required: no lookup just means create as usual
    }, 400);
    return () => { cancelled = true; clearTimeout(t); };
  }, [leagueType, league, homeClub, awayClub, date, time, asFixture]);

  const handleSubmit = async () => {
    if (!homeClub || !awayClub) return setError('Please select both home and away clubs');
    if (homeClub.id === awayClub.id) return setError('Home and away clubs cannot be the same');
    if (!date || !time) return setError('Please select a date and time');
    if (leagueType === 'League' && !league) return setError('Please select a league');

    setLoading(true);
    setError('');
    try {
      const user = UserPrefs.get();
      const matchDateTime = new Date(`${date}T${time}:00.000Z`).toISOString();
      new Date()
      await addMatch({
        authorid: user?.id,
        home_club_id: homeClub.id,
        away_club_id: awayClub.id,
        match_date: matchDateTime,
        status: status === 'upcoming' ? 'scheduled' : status,   // the API's name for an upcoming match
        venue,
        referee_id: referee?.id,
        league_id: leagueType === 'Friendly' ? null : league?.id,
        home_formation: homeFormation,
        away_formation: awayFormation,
        ...(asFixture ? { is_league_fixture: true } : {}),
        ...(!asFixture && fixtureId ? { league_match_id: fixtureId } : {}),
      });
      clearPersisted(draftKey);   // saved: the draft has done its job
      invalidateQueries('matches'); invalidateQueries('dashboard'); // the matches list and dashboard pick up the new match
      setSuccess(asFixture ? 'League match created. Each club’s match was created for its broadcaster.' : 'Match created successfully!');
      setTimeout(() => router.push('/matches'), 1500);
    } catch (e: any) {
      setError(e.message || 'Failed to create match');
    } finally {
      setLoading(false);
    }
  };

  const SelectedBox = ({
    name,
    icon,
    onClear,
  }: {
    name: string;
    icon?: React.ReactNode;
    onClear: () => void;
  }) => (
    <div className="flex items-center justify-between rounded-lg border border-green-500/30 bg-green-500/10 px-4 py-3">
      <span className="inline-flex items-center gap-2 font-black text-green-400">{icon}{name}</span>
      <button onClick={onClear} className="grid place-items-center text-slate-400 hover:text-red-400">
        <X size={15} />
      </button>
    </div>
  );

  return (
    <PageShell title="Create Match">
      <div className="w-full p-6 pb-10">
        <div className="mb-7">
          <p className="text-sm text-[var(--muted)]">Set up a new match, select clubs and configure details</p>
        </div>

        {draftRestored && (
          <div role="status" className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-blue-500/25 bg-blue-500/[.07] px-4 py-3 text-sm text-[var(--text)]">
            <span>We restored what you were working on. Your progress is saved automatically.</span>
            <button type="button" onClick={discardDraft} className="h-9 rounded-lg border border-[var(--border)] bg-transparent px-3 text-[13px] font-medium text-[var(--text)] cursor-pointer hover:bg-[var(--surface2)]">Start over</button>
          </div>
        )}

        {error && (
          <div className="mb-4 rounded-lg border border-red-500/20 bg-red-500/10 px-4 py-3 text-sm text-red-400">{error}</div>
        )}
        {success && (
          <div className="mb-4 rounded-lg border border-green-500/20 bg-green-500/10 px-4 py-3 text-sm text-green-400">{success}</div>
        )}

        {/* ── Teams ─────────────────────────────────────────── */}
        <div className={cardClass}>
          <h2 className="mb-3 text-[15px] font-medium text-[color:var(--text)] tracking-[-0.01em]">Teams</h2>

          <div className="grid grid-cols-1 gap-5 min-[450px]:grid-cols-2">
            {(['home', 'away'] as const).map(side => {
              const selectedClub = side === 'home' ? homeClub : awayClub;
              return (
                <div key={side}>
                  <label className={labelClass}>
                    <span className="inline-flex items-center gap-2">
                      {side === 'home' ? <Home size={14} /> : <Plane size={14} />}
                      {side === 'home' ? 'Home Club' : 'Away Club'}
                    </span>
                  </label>

                  {selectedClub ? (
                    <SelectedBox
                      name={selectedClub.name}
                      icon={side === 'home' ? <Home size={14} /> : <Plane size={14} />}
                      onClear={() => side === 'home' ? setHomeClub(null) : setAwayClub(null)}
                    />
                  ) : (
                    <div className="flex flex-col">
                      <input
                        placeholder="Search clubs..."
                        value={clubTarget === side ? clubQuery : ''}
                        onFocus={() => setClubTarget(side)}
                        onChange={e => doSearchClub(e.target.value, side)}
                        onBlur={() => setTimeout(() => { setClubResults([]); setClubTarget(null); }, 180)}
                        className={inputClass}
                      />
                      {clubTarget === side && clubQuery.length >= 2 && (
                        <div className={dropdownClass}>
                          {clubResults.length > 0 ? (
                            clubResults.map(c => (
                              <div
                                key={c.id}
                                onMouseDown={() => {
                                  if (side === 'home') setHomeClub(c);
                                  else setAwayClub(c);
                                  setClubResults([]);
                                  setClubQuery('');
                                  setClubTarget(null);
                                }}
                                className={dropdownItemClass}
                              >
                                <div className="font-black">{c.name}</div>
                                {c.city && <div className="mt-1 text-xs text-[var(--muted)]">{c.city}</div>}
                              </div>
                            ))
                          ) : clubSearched ? (
                            <div className="p-3">
                              <div className="mb-2 text-sm text-slate-400">No clubs found</div>
                              <button
                                onMouseDown={() => {
                                  setNewClubName(clubQuery);
                                  setClubTarget(side);
                                  setShowNewClub(true);
                                }}
                                className="w-full rounded-lg bg-green-500 px-3 py-2 text-xs font-black text-white hover:bg-green-400"
                              >
                                + Create "{clubQuery}"
                              </button>
                            </div>
                          ) : (
                            <div className="px-4 py-3 text-sm text-[var(--muted)]">Searching...</div>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                  <label className={`${labelClass} mt-4`}>Formation</label>
                  <select
                    value={side === 'home' ? homeFormation : awayFormation}
                    onChange={e => side === 'home' ? setHomeFormation(e.target.value) : setAwayFormation(e.target.value)}
                    className={inputClass}
                  >
                    {FORMATIONS.map(f => <option key={f} value={f}>{f}</option>)}
                  </select>
                </div>
              );
            })}
          </div>
        </div>

        {/* ── Match Details ──────────────────────────────────── */}
        <div className={cardClass}>
          <h2 className="mb-3 text-[15px] font-medium text-[color:var(--text)] tracking-[-0.01em]">Match Details</h2>

          <div className="grid grid-cols-1 gap-4 min-[450px]:grid-cols-2">
            <div>
              <label className={labelClass}>Date</label>
              <input type="date" value={date} onChange={e => setDate(e.target.value)} className={inputClass} />
            </div>
            <div>
              <label className={labelClass}>Time</label>
              <input type="time" value={time} onChange={e => setTime(e.target.value)} className={inputClass} />
            </div>
          </div>

          <div className="mt-4">
            <label className={labelClass}>Stadium / Venue</label>
            <input value={venue} onChange={e => setVenue(e.target.value)} placeholder="e.g. Kasarani Stadium" className={inputClass} />
          </div>

          <div className="mt-4">
            <label className={labelClass}>Status</label>
            <select value={status} onChange={e => setStatus(e.target.value)} className={inputClass}>
              {STATUSES.map(s => (
                <option key={s} value={s}>{s.charAt(0).toUpperCase() + s.slice(1)}</option>
              ))}
            </select>
          </div>
        </div>

        {/* ── League ────────────────────────────────────────── */}
        <div className={cardClass}>
          <h2 className="mb-3 text-[15px] font-medium text-[color:var(--text)] tracking-[-0.01em]">League</h2>

          <div className="mb-4 flex gap-3">
            {(['League', 'Friendly'] as const).map(t => (
              <button
                key={t}
                onClick={() => setLeagueType(t)}
                className={`rounded-lg px-5 py-2 text-sm font-bold transition ${
                  leagueType === t ? 'bg-green-500 text-white' : 'bg-[var(--field-bg)] text-slate-400 hover:text-slate-100'
                }`}
              >
                {t}
              </button>
            ))}
          </div>

          {leagueType === 'League' && (
            league ? (
              <SelectedBox name={(league as any).leaguename ?? league.name} icon={<Trophy size={14} />} onClear={() => setLeague(null)} />
            ) : (
              <div className="flex flex-col">
                <input
                  placeholder="Search leagues..."
                  value={leagueQuery}
                  onChange={e => doSearchLeague(e.target.value)}
                  onBlur={() => setTimeout(() => setLeagueResults([]), 180)}
                  className={inputClass}
                />
                {leagueQuery.length >= 2 && (
                  <div className={dropdownClass}>
                    {leagueResults.length > 0 ? (
                      leagueResults.map(lg => (
                        <div
                          key={lg.id}
                          onMouseDown={() => { setLeague(lg); setLeagueResults([]); setLeagueQuery(''); }}
                          className={dropdownItemClass}
                        >
                          <div className="font-black">{lg.name}</div>
                          {lg.type && <div className="mt-1 text-xs text-[var(--muted)]">{lg.type}</div>}
                        </div>
                      ))
                    ) : leagueSearched ? (
                      <div className="p-3">
                        <div className="mb-2 text-sm text-[var(--muted)]">No leagues found</div>
                        <button
                          onMouseDown={() => { setNewLeagueName(leagueQuery); setShowNewLeague(true); }}
                          className="w-full rounded-lg bg-green-500 px-3 py-2 text-xs font-black text-white hover:bg-green-400"
                        >
                          + Create "{leagueQuery}"
                        </button>
                      </div>
                    ) : (
                      <div className="px-4 py-3 text-sm text-[var(--muted)]">Searching...</div>
                    )}
                  </div>
                )}
              </div>
            )
          )}
        </div>

        {/* ── League match (optional) ───────────────────────── */}
        {leagueType === 'League' && league && (
          <div className={cardClass}>
            <h2 className="mb-1 text-[15px] font-medium text-[color:var(--text)] tracking-[-0.01em]">
              League match <span className="text-sm font-normal text-[var(--muted)]">(optional)</span>
            </h2>

            <label className="flex items-start gap-2 min-h-11 py-2 text-[13px] text-[color:var(--text)] cursor-pointer">
              <input type="checkbox" className="mt-1 w-4 h-4" checked={asFixture} onChange={e => setAsFixture(e.target.checked)} />
              <span>
                I manage this league: create the official league match
                <span className="block text-[12px] text-[var(--muted)]">Each club’s broadcaster gets their own match automatically. The league score is the average of their scores once played.</span>
              </span>
            </label>

            {!asFixture && fixtures.length > 0 && (
              <div className="mt-2 flex flex-col gap-2" role="radiogroup" aria-label="League matches at this time">
                <p className="text-[12px] text-[var(--muted)] m-0">The league has a match at this date and time. Link yours to it, or skip.</p>
                {fixtures.map(f => (
                  <label key={f.id} className={`flex items-center gap-3 min-h-11 px-3 rounded-lg border cursor-pointer text-[13px] text-[color:var(--text)] ${fixtureId === f.id ? 'border-green-500/50 bg-green-500/10' : 'border-[color:var(--border)]'}`}>
                    <input type="radio" name="league-match" checked={fixtureId === f.id} onChange={() => setFixtureId(f.id)} />
                    <span className="flex-1 min-w-0 truncate">{f.home.name} vs {f.away.name}{f.venue ? ` · ${f.venue}` : ''}</span>
                  </label>
                ))}
                {fixtureId && <button type="button" onClick={() => setFixtureId(null)} className="self-start text-[12px] text-[color:var(--green)] bg-transparent border-none cursor-pointer min-h-9">Don’t link</button>}
              </div>
            )}
          </div>
        )}

        {/* ── Referee ───────────────────────────────────────── */}
        <div className={cardClass}>
          <h2 className="mb-3 text-[15px] font-medium text-[color:var(--text)] tracking-[-0.01em]">
            Referee <span className="text-sm font-normal text-[var(--muted)]">(optional)</span>
          </h2>

          {referee ? (
            <SelectedBox name={referee.name} icon={<Icon name="shield" size={14} />} onClear={() => setReferee(null)} />
          ) : (
            <div className="flex flex-col">
              <input
                placeholder="Search referees..."
                value={refQuery}
                onChange={e => doSearchRef(e.target.value)}
                onBlur={() => setTimeout(() => setRefResults([]), 180)}
                className={inputClass}
              />
              {refQuery.length >= 2 && (
                <div className={dropdownClass}>
                  {refResults.length > 0 ? (
                    refResults.map(r => (
                      <div
                        key={r.id}
                        onMouseDown={() => { setReferee(r); setRefResults([]); setRefQuery(''); }}
                        className={dropdownItemClass}
                      >
                        <div className="font-black">{r.name}</div>
                        <div className="mt-1 text-xs text-[var(--muted)]">Referee</div>
                      </div>
                    ))
                  ) : refSearched ? (
                    <div className="p-3">
                      <div className="mb-2 text-sm text-[var(--muted)]">No referees found</div>
                      <button
                        onMouseDown={() => { setNewRefName(refQuery); setShowNewRef(true); }}
                        className="w-full rounded-lg bg-green-500 px-3 py-2 text-xs font-black text-white hover:bg-green-400"
                      >
                        + Create "{refQuery}"
                      </button>
                    </div>
                  ) : (
                    <div className="px-4 py-3 text-sm text-[var(--muted)]">Searching...</div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* ── Submit ────────────────────────────────────────── */}
        <div className="flex flex-wrap items-center justify-between gap-4 rounded-lg border border-[var(--border)] bg-gradient-to-br from-green-500/10 to-blue-600/10 p-6">
          <div>
            <div className="text-xs font-black uppercase tracking-wide text-[var(--muted)]">Final action</div>
            <div className="mt-1 text-[14px] font-[500] text-[var(--text)]">Confirm teams, date, venue and league before creating.</div>
          </div>
          <button
            onClick={handleSubmit}
            disabled={loading}
            className="inline-flex min-w-44 items-center justify-center gap-2 rounded-lg bg-green-500 px-5 py-3 text-sm font-black text-white transition hover:bg-green-400 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {loading ? <span className="spinner" /> : <><Icon name="add-circle" size={16} /> Create Match</>}
          </button>
        </div>
      </div>

      {/* ── Modals ────────────────────────────────────────────── */}
      {showNewClub && (
        <Modal title="Create New Club" onClose={() => setShowNewClub(false)}>
          <Field label="Club Name *" value={newClubName} onChange={setNewClubName} inputClass={inputClass} labelClass={labelClass} />
          <Field label="City" value={newClubCity} onChange={setNewClubCity} inputClass={inputClass} labelClass={labelClass} />
          <Field label="Stadium" value={newClubStadium} onChange={setNewClubStadium} inputClass={inputClass} labelClass={labelClass} />
          <Field label="Logo URL" value={newClubUrl} onChange={setNewClubUrl} inputClass={inputClass} labelClass={labelClass} />
          <ModalActions onCancel={() => setShowNewClub(false)} onConfirm={handleCreateClub} loading={savingClub} confirmText="Create Club" />
        </Modal>
      )}

      {showNewRef && (
        <Modal title="Create Referee" onClose={() => setShowNewRef(false)}>
          <Field label="Name *" value={newRefName} onChange={setNewRefName} inputClass={inputClass} labelClass={labelClass} />
          <ModalActions onCancel={() => setShowNewRef(false)} onConfirm={handleCreateRef} loading={savingRef} confirmText="Create" />
        </Modal>
      )}

      {showNewLeague && (
        <Modal title="Create League" onClose={() => setShowNewLeague(false)}>
          <Field label="League Name *" value={newLeagueName} onChange={setNewLeagueName} inputClass={inputClass} labelClass={labelClass} />
          <Field label="Season * (2026 or 2026/2027)" value={newLeagueSeason} onChange={setNewLeagueSeason} inputClass={inputClass} labelClass={labelClass} />
          <Field label="Region *" value={newLeagueRegion} onChange={setNewLeagueRegion} inputClass={inputClass} labelClass={labelClass} />
          {newLeagueName.trim() && <p className="text-[12px] text-[var(--muted)] m-0">Full name: <strong>{`${newLeagueName.trim()} ${newLeagueSeason.trim()}`.trim()}</strong></p>}
          <ModalActions onCancel={() => setShowNewLeague(false)} onConfirm={handleCreateLeague} loading={savingLeague} confirmText="Create" />
        </Modal>
      )}
    </PageShell>
  );
}

// ─────────────────────────────────────────────────────────────
// Sub-components
// ─────────────────────────────────────────────────────────────
function Field({
  label,
  value,
  onChange,
  inputClass,
  labelClass,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  inputClass: string;
  labelClass: string;
}) {
  return (
    <div className="mb-4">
      <label className={labelClass}>{label}</label>
      <input value={value} onChange={e => onChange(e.target.value)} className={inputClass} />
    </div>
  );
}

function Modal({
  title,
  children,
  onClose,
}: {
  title: string;
  children: React.ReactNode;
  onClose: () => void;
}) {
  return (
    <div
      className="fixed inset-0 z-[9000] flex items-center justify-center bg-black/70 p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md rounded-lg border border-[var(--border)] bg-[var(--card-bg)] p-8 shadow-2xl"
        onClick={e => e.stopPropagation()}
      >
        <h2 className="mb-3 text-[15px] font-medium text-[color:var(--text)] tracking-[-0.01em]">{title}</h2>
        {children}
      </div>
    </div>
  );
}

function ModalActions({
  onCancel,
  onConfirm,
  loading,
  confirmText,
}: {
  onCancel: () => void;
  onConfirm: () => void;
  loading: boolean;
  confirmText: string;
}) {
  return (
    <div className="mt-5 flex gap-3">
      <button
        onClick={onCancel}
        className="h-10 px-4 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[color:var(--text)] text-[14px] cursor-pointer hover:border-[color:var(--green)]/40 transition-colors"
      >
        Cancel
      </button>
      <button
        onClick={onConfirm}
        disabled={loading}
        className="rounded-lg bg-green-500 px-5 py-3 text-sm font-black text-white hover:bg-green-400 disabled:cursor-not-allowed disabled:opacity-70"
      >
        {loading ? 'Saving...' : confirmText}
      </button>
    </div>
  );
}