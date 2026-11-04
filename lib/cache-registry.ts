// One switch to clear every client-side cache (query cache, management store, drafts).
// Called whenever the auth token changes — logout, login, admin impersonation — so one
// user's data is never shown to the next.
const resets = new Set<() => void>();

export const onReset = (fn: () => void) => { resets.add(fn); return () => { resets.delete(fn); }; };
export const resetAllCaches = () => { resets.forEach(fn => fn()); };
