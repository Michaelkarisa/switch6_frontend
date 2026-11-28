'use client';

import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { onReset } from './cache-registry';

/**
 * UI state that should survive navigation — selected tab, filter, search text, page number.
 * Lives at module level, so going to another page and coming back restores the screen as it was.
 * Cleared on logout / user switch.
 */
const values = new Map<string, unknown>();
const listeners = new Map<string, Set<() => void>>();

onReset(() => { values.clear(); listeners.forEach(set => set.forEach(l => l())); });

export function useViewState<T>(key: string, initial: T): [T, (next: T | ((prev: T) => T)) => void] {
  const subscribe = useCallback((l: () => void) => {
    let set = listeners.get(key); if (!set) { set = new Set(); listeners.set(key, set); }
    set.add(l);
    return () => { set!.delete(l); };
  }, [key]);

  const value = useSyncExternalStore(
    subscribe,
    () => (values.has(key) ? (values.get(key) as T) : initial),
    () => initial,
  );

  const set = useCallback((next: T | ((prev: T) => T)) => {
    const prev = values.has(key) ? (values.get(key) as T) : initial;
    const resolved = typeof next === 'function' ? (next as (p: T) => T)(prev) : next;
    if (Object.is(resolved, prev)) return;
    values.set(key, resolved);
    listeners.get(key)?.forEach(l => l());
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return [value, set];
}

/**
 * Run `fn` when `deps` change, but NOT on first mount. Use it to reset a page number when a filter changes:
 * a plain useEffect would also fire on mount and throw away the page you were on when you come back.
 */
export function useOnChange(fn: () => void, deps: unknown[]) {
  const prev = useRef(deps);
  useEffect(() => {
    if (prev.current.some((d, i) => !Object.is(d, deps[i]))) { prev.current = deps; fn(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}
