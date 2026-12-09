// Unsaved modal form values, kept at module level so they survive closing a modal
// and navigating between pages. A draft is cleared only when its save succeeds.
const drafts = new Map<string, unknown>();

export const getDraft = <T,>(key: string) => drafts.get(key) as T | undefined;
export const setDraft = (key: string, value: unknown) => { drafts.set(key, value); };
export const clearDraft = (key: string) => { drafts.delete(key); };
export const clearAllDrafts = () => { drafts.clear(); };

export const draftKeys = {
  edit:     (type: 'club' | 'league', id: string) => `edit:${type}:${id}`,
  transfer: (type: 'club' | 'league', id: string) => `transfer:${type}:${id}`,
  member:   (clubId: string) => `member:${clubId}`,
};

// ─────────────────────────────────────────────────────────────────────────────
// Persisted drafts (localStorage). Unlike the in-memory drafts above these survive a refresh,
// a crashed tab, a dropped connection or a phone locking: "Create match" and friends can be
// picked up exactly where they were left. Cleared when the form is saved or discarded.
// ─────────────────────────────────────────────────────────────────────────────
const PREFIX = 'dimbacast:draft:';
const MAX_AGE_MS = 7 * 24 * 3600 * 1000;   // a week-old half-filled form is more annoying than helpful

export function loadPersisted<T>(key: string): T | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (!raw) return null;
    const { savedAt, value } = JSON.parse(raw) as { savedAt: number; value: T };
    if (Date.now() - savedAt > MAX_AGE_MS) { window.localStorage.removeItem(PREFIX + key); return null; }
    return value;
  } catch { return null; }
}

export function savePersisted(key: string, value: unknown): void {
  if (typeof window === 'undefined') return;
  try { window.localStorage.setItem(PREFIX + key, JSON.stringify({ savedAt: Date.now(), value })); } catch { /* storage full / blocked: ignore */ }
}

export function clearPersisted(key: string): void {
  if (typeof window === 'undefined') return;
  try { window.localStorage.removeItem(PREFIX + key); } catch { /* ignore */ }
}

export const persistedKeys = {
  createMatch: (userId: string) => `create-match:${userId}`,
};
