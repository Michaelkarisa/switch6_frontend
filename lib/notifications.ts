// ─── Notifications — plain polling (no websockets) ───────────────────────────
// A single loop runs in the background every 5 seconds and asks
//   GET /v1/user/notifications?page=1&per_page=10
// for the 10 latest notifications. Older ones are fetched on demand with the
// "Load more" button (page 2, 3, ...). Critical messages (password reset, ...)
// are also e-mailed by the backend, so nothing depends on this loop.
'use client';

import { fetchNotifications, getAuthToken, hasRole, ROLES, markAllNotificationsRead, markNotificationRead, type ServerNotification } from './api';
import { invalidateQueries, qk } from './query';

export type NotificationType = 'live' | 'match' | 'alert' | 'info' | 'success';

export interface AppNotification {
  id: string;
  type: NotificationType;
  title: string;
  message: string;
  timestamp: number;
  read: boolean;
  matchId?: string;
  /** Where tapping goes. Only set for items that point at something (a match); others just get marked read. */
  href?: string;
}

export interface NotificationState {
  items: AppNotification[];
  unread: number;
  hasMore: boolean;
  loadingMore: boolean;
  /** Last page the user has asked for with "Load more" (page 1 is always refreshed by the poll). */
  loadedPages: number;
}

export const POLL_INTERVAL_MS = 5000;
const PAGE_SIZE = 10;
const EVENT_NAME = 'dimbacast:notifications';

let state: NotificationState = { items: [], unread: 0, hasMore: false, loadingMore: false, loadedPages: 1 };
let timer: ReturnType<typeof setInterval> | null = null;
let subscribers = 0;
let inFlight = false;

function emit() {
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(EVENT_NAME, { detail: state }));
}
function setState(patch: Partial<NotificationState>) {
  state = { ...state, ...patch };
  emit();
}

function resolveType(n: ServerNotification): NotificationType {
  const k = `${n.kind} ${n.title}`.toLowerCase();
  if (k.includes('live'))                          return 'live';
  if (k.includes('match'))                         return 'match';
  if (k.includes('fail') || k.includes('alert'))   return 'alert';
  if (k.includes('success') || k.includes('payment') || k.includes('verified') || k.includes('approved')) return 'success';
  return 'info';
}

/** Match notifications open the matches list with that match highlighted; people who can't see matches get no link. */
export function matchHref(matchId: string): string {
  return `/matches?highlight=${encodeURIComponent(matchId)}`;
}
const canOpenMatches = () => hasRole(ROLES.BROADCASTER, ROLES.SUPERADMIN, ROLES.ADMIN, ROLES.ADMIN_CONTENT);

function toApp(n: ServerNotification): AppNotification {
  const matchId = n.match_id ?? undefined;
  return {
    id: n.id,
    type: resolveType(n),
    title: n.title || 'Notification',
    message: n.message || '',
    timestamp: n.created_at ? new Date(n.created_at).getTime() : Date.now(),
    read: n.read,
    matchId,
    href: matchId && canOpenMatches() ? matchHref(matchId) : undefined,
  };
}

/** Newest first, de-duplicated by id. */
function merge(first: AppNotification[], rest: AppNotification[]): AppNotification[] {
  const seen = new Set<string>();
  return [...first, ...rest]
    .filter(n => (seen.has(n.id) ? false : (seen.add(n.id), true)))
    .sort((a, b) => b.timestamp - a.timestamp);
}

// ─── Reads ────────────────────────────────────────────────────────────────────
export function getNotificationState(): NotificationState { return state; }

export function onNotifications(cb: (s: NotificationState) => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = (e: Event) => cb((e as CustomEvent<NotificationState>).detail);
  window.addEventListener(EVENT_NAME, handler);
  return () => window.removeEventListener(EVENT_NAME, handler);
}

// ─── The poll ─────────────────────────────────────────────────────────────────
async function pollOnce() {
  if (inFlight || !getAuthToken()) return;
  if (typeof document !== 'undefined' && document.hidden) return;   // don't poll a background tab
  inFlight = true;
  try {
    const page = await fetchNotifications(1, PAGE_SIZE);
    const fresh = page.items.map(toApp);

    // Something new arrived → anything cached about matches / revenue may be stale.
    const known = new Set(state.items.map(i => i.id));
    const arrived = state.items.length > 0 ? fresh.filter(n => !known.has(n.id)) : [];
    arrived.forEach(n => {
      if (n.matchId) { invalidateQueries(qk.match(n.matchId)); invalidateQueries(qk.matchAnalytics(n.matchId)); }
    });
    if (arrived.length) { invalidateQueries('matches'); invalidateQueries('dashboard'); invalidateQueries('revenue'); }

    // Keep older pages the user already pulled in; page 1 is replaced by the fresh copy.
    const firstIds = new Set(fresh.map(n => n.id));
    const older = state.items.filter(n => !firstIds.has(n.id) && state.loadedPages > 1);
    setState({
      items: merge(fresh, older),
      unread: page.unread,
      hasMore: state.loadedPages > 1 ? state.hasMore : page.hasMore,
    });
  } catch {
    /* network blip: try again on the next tick */
  } finally {
    inFlight = false;
  }
}

/** Start the background loop. Every caller gets a stop function; the loop stops with the last one. */
export function startNotificationPolling(): () => void {
  if (typeof window === 'undefined') return () => {};
  subscribers += 1;
  if (!timer) {
    void pollOnce();
    timer = setInterval(() => { void pollOnce(); }, POLL_INTERVAL_MS);
    document.addEventListener('visibilitychange', onVisible);
  }
  return () => {
    subscribers = Math.max(0, subscribers - 1);
    if (subscribers === 0) stopNotificationPolling();
  };
}

function onVisible() { if (!document.hidden) void pollOnce(); }

export function stopNotificationPolling() {
  if (timer) { clearInterval(timer); timer = null; }
  if (typeof document !== 'undefined') document.removeEventListener('visibilitychange', onVisible);
  subscribers = 0;
  state = { items: [], unread: 0, hasMore: false, loadingMore: false, loadedPages: 1 };
  emit();
}

// ─── "Load more" ─────────────────────────────────────────────────────────────
export async function loadMoreNotifications() {
  if (state.loadingMore || !state.hasMore) return;
  setState({ loadingMore: true });
  try {
    const next = state.loadedPages + 1;
    const page = await fetchNotifications(next, PAGE_SIZE);
    setState({
      items: merge(state.items, page.items.map(toApp)),
      loadedPages: next,
      hasMore: page.hasMore,
      unread: page.unread,
      loadingMore: false,
    });
  } catch {
    setState({ loadingMore: false });
  }
}

// ─── Actions (optimistic, then tell the server) ──────────────────────────────
export async function markRead(id: string) {
  const target = state.items.find(n => n.id === id);
  if (!target || target.read) return;
  setState({ items: state.items.map(n => (n.id === id ? { ...n, read: true } : n)), unread: Math.max(0, state.unread - 1) });
  try { await markNotificationRead(id); } catch { void pollOnce(); }
}

export async function markAllRead() {
  setState({ items: state.items.map(n => ({ ...n, read: true })), unread: 0 });
  try { await markAllNotificationsRead(); } catch { void pollOnce(); }
}
