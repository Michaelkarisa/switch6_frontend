'use client';

import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { onReset } from './cache-registry';
import { toast } from './toast';

/* ─────────────────────────────────────────────────────────────
 * App-wide data cache (a small, dependency-free stale-while-revalidate layer).
 *
 *  • useQuery(key, fetcher)   – cached by key; shared between every component and page.
 *  • Fresh data (younger than `staleTime`) is never refetched, so going back to a page
 *    is instant and makes no request. Older data is shown immediately and refreshed
 *    silently in the background.
 *  • Identical in-flight requests are merged into one.
 *  • optimistic(...)          – update the cache first, call the server, roll back this
 *    change only if the server refuses.
 *  • Everything is cleared when the auth token changes (see cache-registry).
 * ───────────────────────────────────────────────────────────── */

interface Entry<T = unknown> { data: T | undefined; error: Error | null; updatedAt: number; fetching: boolean }

const EMPTY: Entry = { data: undefined, error: null, updatedAt: 0, fetching: false };
const entries = new Map<string, Entry>();
const subs = new Map<string, Set<() => void>>();
const inflight = new Map<string, Promise<void>>();
const fetchers = new Map<string, () => Promise<unknown>>();

export const DEFAULT_STALE_MS = 5 * 60_000;

const get = <T,>(key: string) => (entries.get(key) ?? EMPTY) as Entry<T>;
const notify = (key: string) => subs.get(key)?.forEach(l => l());
function put(key: string, patch: Partial<Entry>) {
  entries.set(key, { ...get(key), ...patch });
  notify(key);
}

/** Fetch (or join the request already running) and store the result. Never throws — errors are stored on the entry. */
export function fetchQuery<T>(key: string, fetcher: () => Promise<T>): Promise<void> {
  const running = inflight.get(key);
  if (running) return running;
  fetchers.set(key, fetcher);
  put(key, { fetching: true });
  const p = fetcher()
    .then(data => { put(key, { data, error: null, updatedAt: Date.now(), fetching: false }); })
    .catch(e => { put(key, { error: e instanceof Error ? e : new Error(String(e)), fetching: false }); })
    .finally(() => { inflight.delete(key); });
  inflight.set(key, p);
  return p;
}

const matches = (key: string, prefix: string) => key === prefix || key.startsWith(prefix + ':') || key.startsWith(prefix + '?');

/** Mark matching entries stale. Ones currently on screen refetch now; the rest refetch the next time they're opened. */
export function invalidateQueries(prefix: string) {
  for (const key of [...entries.keys()]) {
    if (!matches(key, prefix)) continue;
    entries.set(key, { ...get(key), updatedAt: 0 });
    const f = fetchers.get(key);
    if (f && (subs.get(key)?.size ?? 0) > 0) fetchQuery(key, f);
  }
}

export function setQueryData<T>(key: string, updater: T | ((prev: T | undefined) => T)) {
  const e = get<T>(key);
  const data = typeof updater === 'function' ? (updater as (p: T | undefined) => T)(e.data) : updater;
  put(key, { data, updatedAt: e.updatedAt || Date.now() });
}

export const getQueryData = <T,>(key: string) => get<T>(key).data;

/** Reset (used on logout / user switch). */
export function clearQueries() {
  entries.clear(); inflight.clear(); fetchers.clear();
  subs.forEach(set => set.forEach(l => l()));
}
onReset(clearQueries);

/**
 * Promise-style cached read for code that isn't a component (effects, event handlers):
 * returns fresh cached data instantly, otherwise fetches and caches it.
 */
export async function ensureQuery<T>(key: string, fetcher: () => Promise<T>, staleTime = DEFAULT_STALE_MS): Promise<T> {
  const e = get<T>(key);
  if (e.data !== undefined && Date.now() - e.updatedAt <= staleTime) return e.data;
  await fetchQuery(key, fetcher);
  const after = get<T>(key);
  if (after.data === undefined) throw after.error ?? new Error('Request failed');
  return after.data;
}

/* ── Hook ────────────────────────────────────────────────────── */

export interface UseQueryOptions {
  /** How long data counts as fresh (no request at all). Default 5 min. */
  staleTime?: number;
  enabled?: boolean;
  /** Keep showing the previous key's data while a new key loads (filters, pagination). */
  keepPrevious?: boolean;
}

export function useQuery<T>(key: string | null, fetcher: () => Promise<T>, opts: UseQueryOptions = {}) {
  const { staleTime = DEFAULT_STALE_MS, enabled = true, keepPrevious = false } = opts;
  const fetcherRef = useRef(fetcher); fetcherRef.current = fetcher;

  const subscribe = useCallback((l: () => void) => {
    if (!key) return () => {};
    let set = subs.get(key); if (!set) { set = new Set(); subs.set(key, set); }
    set.add(l);
    return () => { set!.delete(l); };
  }, [key]);

  const entry = useSyncExternalStore(subscribe, () => (key ? get<T>(key) : (EMPTY as Entry<T>)), () => EMPTY as Entry<T>);

  useEffect(() => {
    if (!key || !enabled) return;
    const e = get(key);
    if (e.fetching) return;
    const stale = Date.now() - e.updatedAt > staleTime;
    if (e.data === undefined || stale) fetchQuery(key, () => fetcherRef.current());
  }, [key, enabled, staleTime]);

  const previous = useRef<T | undefined>(undefined);
  if (entry.data !== undefined) previous.current = entry.data;
  const data = entry.data !== undefined ? entry.data : keepPrevious ? previous.current : undefined;

  const refetch = useCallback(() => (key ? fetchQuery(key, () => fetcherRef.current()) : Promise.resolve()), [key]);
  const setData = useCallback((u: T | ((p: T | undefined) => T)) => { if (key) setQueryData<T>(key, u); }, [key]);

  return {
    data,
    error: entry.error,
    /** No data to show yet (first load). */
    isLoading: !!key && enabled && data === undefined && !entry.error,
    /** A request is running (first load or silent background refresh). */
    isFetching: entry.fetching,
    /** When the data was last fetched (ms since epoch), 0 if never. */
    updatedAt: entry.updatedAt,
    refetch,
    setData,
  };
}

/* ── Optimistic mutations ────────────────────────────────────── */

/**
 * Apply `fn` to cached data right now. Returns an undo that restores the previous value —
 * but only if nothing else changed that entry in the meantime; otherwise it refetches to reconcile.
 */
export function patchQuery<T>(key: string, fn: (prev: T) => T): () => void {
  const before = get<T>(key).data;
  if (before === undefined) return () => {};
  const after = fn(before);
  put(key, { data: after });
  return () => {
    if (get<T>(key).data === after) put(key, { data: before });
    else invalidateQueries(key);
  };
}

export const combineUndo = (...undos: Array<() => void>) => () => { undos.reverse().forEach(u => u()); };

export type Outcome<R> = { ok: true; data: R } | { ok: false; message: string };

export async function optimistic<R>(o: {
  /** Update the cache; return how to undo it. */
  apply: () => () => void;
  run: () => Promise<R>;
  /** Key prefixes to mark stale after the server accepts the change. */
  invalidate?: string[];
  successMessage?: string;
  failureMessage?: string;
  /** Set when the caller shows the error itself (e.g. by reopening a form). */
  quiet?: boolean;
}): Promise<Outcome<R>> {
  const undo = o.apply();
  try {
    const data = await o.run();
    o.invalidate?.forEach(invalidateQueries);
    if (o.successMessage) toast.success(o.successMessage);
    return { ok: true, data };
  } catch (e) {
    undo();
    const message = e instanceof Error && e.message ? e.message : o.failureMessage || 'That didn’t work — your change was undone.';
    if (!o.quiet) toast.error(message);
    return { ok: false, message };
  }
}

/** Stable cache keys, so every screen that needs the same data shares one entry. */
export const qk = {
  myMatches:      (uid: string) => `matches:mine:${uid}`,
  match:          (id: string)  => `match:${id}`,
  matchAnalytics: (id: string)  => `match-analytics:${id}`,
  clubPlayers:    (id: string)  => `club-players:${id}`,
  revenue:        ()            => 'revenue:summary',
  sharedLineups:  ()            => 'shared-lineups',
};
