'use client';

import { createStore } from './store';
import { toast } from './toast';
import { clearAllDrafts } from './drafts';
import { onReset } from './cache-registry';
import { invalidateQueries } from './query';

/** Every mutation resolves (never rejects) so callers can reopen their modal on failure. */
export type Result = { ok: true } | { ok: false; message: string };
const OK: Result = { ok: true };
const fail = (message: string): Result => ({ ok: false, message });
import {
  getMyClubs, getMyLeagues, getClubOverview, getLeagueOverview,
  updateClub, updateLeague, deleteClub, deleteLeague,
  transferClubOwnership, transferLeagueOwnership, addPlayer, addClubManager,
  type Club, type League, type ClubOverview, type LeagueOverview, type ClubPlayer, type ClubManager, type FileFields,
} from './api';

/* ─────────────────────────────────────────────────────────────
 * Cache for the club/league management screens.
 *  - Data is fetched once and reused when navigating back.
 *  - Mutations update the cache immediately (optimistic) and roll back
 *    only their own change if the server rejects them.
 *  - `force` (Refresh button) is the only way to refetch cached data.
 * ───────────────────────────────────────────────────────────── */

interface State {
  ownerId: string | null;
  clubs: Club[] | null;                          // null = not loaded yet
  leagues: League[] | null;
  clubOverviews: Record<string, ClubOverview>;
  leagueOverviews: Record<string, LeagueOverview>;
  /** List-screen view state, kept so Back returns to the same tab / search. */
  ui: { tab: 'clubs' | 'leagues'; search: string };
}

const empty: State = { ownerId: null, clubs: null, leagues: null, clubOverviews: {}, leagueOverviews: {}, ui: { tab: 'clubs', search: '' } };
export const mgmt = createStore<State>(empty);
onReset(() => { clearAllDrafts(); mgmt.set({ ...empty }); });

export const setUi = (patch: Partial<State['ui']>) => mgmt.set(s => ({ ui: { ...s.ui, ...patch } }));

/** `quiet`: the caller reopens a modal showing the error, so don't also toast it. */
/** `files`: picked images keyed by upload field (e.g. logo, profile_image); 'remove' clears a saved one. */
type Opts = { quiet?: boolean; files?: FileFields };

const inflight = new Map<string, Promise<unknown>>();
function dedupe<T>(key: string, fn: () => Promise<T>): Promise<T> {
  const existing = inflight.get(key);
  if (existing) return existing as Promise<T>;
  const p = fn().finally(() => inflight.delete(key));
  inflight.set(key, p);
  return p;
}

/** Call once the logged-in user is known; a different user starts with an empty cache. */
export function bindOwner(userId: string) {
  if (mgmt.get().ownerId !== userId) {
    inflight.clear();
    clearAllDrafts();
    mgmt.set({ ...empty, ownerId: userId });
  }
}

/* ── Loading (skipped when cached) ───────────────────────────── */

export async function loadLists(force = false): Promise<void> {
  const s = mgmt.get();
  if (!force && s.clubs && s.leagues) return;
  await dedupe('lists', async () => {
    const [clubs, leagues] = await Promise.all([getMyClubs(), getMyLeagues()]);
    mgmt.set({ clubs, leagues });
  });
}

export async function loadClub(id: string, force = false): Promise<void> {
  if (!force && mgmt.get().clubOverviews[id]) return;
  await dedupe(`club:${id}`, async () => {
    const data = await getClubOverview(id);
    mgmt.set(s => ({ clubOverviews: { ...s.clubOverviews, [id]: data } }));
  });
}

export async function loadLeague(id: string, force = false): Promise<void> {
  if (!force && mgmt.get().leagueOverviews[id]) return;
  await dedupe(`league:${id}`, async () => {
    const data = await getLeagueOverview(id);
    mgmt.set(s => ({ leagueOverviews: { ...s.leagueOverviews, [id]: data } }));
  });
}

/** After something elsewhere creates a club/league: refresh the lists in the background if they're loaded. */
export function refreshListsIfLoaded() {
  const s = mgmt.get();
  if (s.clubs !== null || s.leagues !== null) loadLists(true).catch(() => {});
}

/* ── Cache helpers ───────────────────────────────────────────── */

const patchClub = (id: string, patch: Partial<Club>) =>
  mgmt.set(s => ({
    clubs: s.clubs?.map(c => (c.id === id ? { ...c, ...patch } : c)) ?? null,
    clubOverviews: s.clubOverviews[id]
      ? { ...s.clubOverviews, [id]: { ...s.clubOverviews[id], club: { ...s.clubOverviews[id].club, ...patch } } }
      : s.clubOverviews,
  }));

const patchLeague = (id: string, patch: Partial<League>) =>
  mgmt.set(s => ({
    leagues: s.leagues?.map(l => (l.id === id ? { ...l, ...patch } : l)) ?? null,
    leagueOverviews: s.leagueOverviews[id]
      ? { ...s.leagueOverviews, [id]: { ...s.leagueOverviews[id], league: { ...s.leagueOverviews[id].league, ...patch } } }
      : s.leagueOverviews,
  }));

const without = <T,>(rec: Record<string, T>, key: string) => {
  const { [key]: _drop, ...rest } = rec;
  return rest;
};

const errMsg = (e: unknown, fallback: string) => (e instanceof Error && e.message ? e.message : fallback);

/* ── Optimistic mutations ────────────────────────────────────── */

export async function editClub(id: string, patch: Record<string, unknown>, opts: Opts = {}): Promise<Result> {
  const s = mgmt.get();
  const prev = (s.clubs?.find(c => c.id === id) ?? s.clubOverviews[id]?.club) as unknown as Record<string, unknown> | undefined;
  const before = Object.fromEntries(Object.keys(patch).map(k => [k, prev?.[k]]));

  patchClub(id, patch as Partial<Club>);
  try {
    const server = await updateClub(id, patch, opts.files);
    if (server) patchClub(id, server);
    toast.success('Club updated');
    return OK;
  } catch (e) {
    patchClub(id, before as Partial<Club>);
    const message = errMsg(e, 'Could not update the club — changes were reverted.');
    if (!opts.quiet) toast.error(message);
    return fail(message);
  }
}

export async function editLeague(id: string, patch: Record<string, unknown>, opts: Opts = {}): Promise<Result> {
  const s = mgmt.get();
  const prev = (s.leagues?.find(l => l.id === id) ?? s.leagueOverviews[id]?.league) as unknown as Record<string, unknown> | undefined;
  const before = Object.fromEntries(Object.keys(patch).map(k => [k, prev?.[k]]));

  patchLeague(id, patch as Partial<League>);
  try {
    const server = await updateLeague(id, patch, opts.files);
    if (server) patchLeague(id, server);
    toast.success('League updated');
    return OK;
  } catch (e) {
    patchLeague(id, before as Partial<League>);
    const message = errMsg(e, 'Could not update the league — changes were reverted.');
    if (!opts.quiet) toast.error(message);
    return fail(message);
  }
}

/** Remove a club from the cache now; put it back (same position) if `run` fails. */
async function dropClub(id: string, run: () => Promise<unknown>, okMsg: string, failMsg: string, opts: Opts = {}): Promise<Result> {
  const s = mgmt.get();
  const index = s.clubs?.findIndex(c => c.id === id) ?? -1;
  const item = index >= 0 ? s.clubs![index] : undefined;
  const overview = s.clubOverviews[id];

  mgmt.set(st => ({ clubs: st.clubs?.filter(c => c.id !== id) ?? null, clubOverviews: without(st.clubOverviews, id) }));
  try {
    await run();
    toast.success(okMsg);
    return OK;
  } catch (e) {
    mgmt.set(st => {
      const list = st.clubs ? [...st.clubs] : [];
      if (item && !list.some(c => c.id === id)) list.splice(Math.min(index, list.length), 0, item);
      return { clubs: list, clubOverviews: overview ? { ...st.clubOverviews, [id]: overview } : st.clubOverviews };
    });
    const message = errMsg(e, failMsg);
    if (!opts.quiet) toast.error(message);
    return fail(message);
  }
}

async function dropLeague(id: string, run: () => Promise<unknown>, okMsg: string, failMsg: string, opts: Opts = {}): Promise<Result> {
  const s = mgmt.get();
  const index = s.leagues?.findIndex(l => l.id === id) ?? -1;
  const item = index >= 0 ? s.leagues![index] : undefined;
  const overview = s.leagueOverviews[id];

  mgmt.set(st => ({ leagues: st.leagues?.filter(l => l.id !== id) ?? null, leagueOverviews: without(st.leagueOverviews, id) }));
  try {
    await run();
    toast.success(okMsg);
    return OK;
  } catch (e) {
    mgmt.set(st => {
      const list = st.leagues ? [...st.leagues] : [];
      if (item && !list.some(l => l.id === id)) list.splice(Math.min(index, list.length), 0, item);
      return { leagues: list, leagueOverviews: overview ? { ...st.leagueOverviews, [id]: overview } : st.leagueOverviews };
    });
    const message = errMsg(e, failMsg);
    if (!opts.quiet) toast.error(message);
    return fail(message);
  }
}

export const removeClub = (id: string) =>
  dropClub(id, () => deleteClub(id), 'Club deleted', 'Could not delete the club — it was restored.');

export const removeLeague = (id: string) =>
  dropLeague(id, () => deleteLeague(id), 'League deleted', 'Could not delete the league — it was restored.');

export const transferClub = (id: string, newOwnerId: string, newOwnerName: string, opts: Opts = {}) =>
  dropClub(id, () => transferClubOwnership(id, newOwnerId), `Club transferred to ${newOwnerName}`, 'Transfer failed — the club was restored.', opts);

export const transferLeague = (id: string, newOwnerId: string, newOwnerName: string, opts: Opts = {}) =>
  dropLeague(id, () => transferLeagueOwnership(id, newOwnerId), `League transferred to ${newOwnerName}`, 'Transfer failed — the league was restored.', opts);

/** Add a player/manager: appears (and counts update) immediately, removed again on failure. */
export async function addMember(clubId: string, role: 'player' | 'manager', payload: Record<string, unknown>, opts: Opts = {}): Promise<Result> {
  const tempId = `tmp-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const temp = { ...payload, id: tempId, club_id: clubId };

  const bump = (delta: number, swap?: (list: any[]) => any[]) =>
    mgmt.set(s => {
      const o = s.clubOverviews[clubId];
      const key = role === 'player' ? 'players_count' : 'managers_count';
      const listKey = role === 'player' ? 'players' : 'managers';
      return {
        clubs: s.clubs?.map(c => (c.id === clubId ? { ...c, [key]: Math.max(0, (c[key] ?? 0) + delta) } : c)) ?? null,
        clubOverviews: o
          ? { ...s.clubOverviews, [clubId]: { ...o, [key]: Math.max(0, o[key] + delta), [listKey]: swap ? swap(o[listKey]) : o[listKey] } }
          : s.clubOverviews,
      };
    });

  bump(1, list => [...list, temp]);
  try {
    const saved = role === 'player'
      ? await addPlayer({ ...payload, club_id: clubId }, opts.files)
      : await addClubManager({ ...payload, club_id: clubId }, opts.files);
    // swap the temporary row for the server's (real id), without touching counts
    mgmt.set(s => {
      const o = s.clubOverviews[clubId];
      if (!o) return {};
      const listKey = role === 'player' ? 'players' : 'managers';
      return {
        clubOverviews: { ...s.clubOverviews, [clubId]: { ...o, [listKey]: (o[listKey] as any[]).map(m => (m.id === tempId ? { ...m, ...saved } : m)) } },
      };
    });
    // The lineup editor reads the club's players from this cache: it must see the new player straight away.
    if (role === 'player') invalidateQueries('club-players');
    toast.success(role === 'player' ? 'Player added' : 'Manager added');
    return OK;
  } catch (e) {
    bump(-1, list => list.filter((m: ClubPlayer | ClubManager) => m.id !== tempId));
    const message = errMsg(e, `Could not add the ${role} — it was removed again.`);
    if (!opts.quiet) toast.error(message);
    return fail(message);
  }
}
