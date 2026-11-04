'use client';

import { useSyncExternalStore } from 'react';

/**
 * Minimal external store (no dependency). State lives at module level, so it
 * survives client-side navigation — going back to a page re-reads the cache
 * instead of refetching.
 */
export function createStore<S extends object>(initial: S) {
  let state = initial;
  const listeners = new Set<() => void>();

  const get = () => state;
  const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l); }; };
  const set = (patch: Partial<S> | ((s: S) => Partial<S>)) => {
    state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
    listeners.forEach(l => l());
  };
  /** Subscribe a component to a slice. Selectors must return existing references (no fresh objects). */
  const use = <T,>(selector: (s: S) => T): T =>
    useSyncExternalStore(subscribe, () => selector(state), () => selector(initial));

  return { get, set, subscribe, use };
}
