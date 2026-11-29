'use client';

import { useEffect, useRef } from 'react';
import { onReset } from './cache-registry';

/**
 * Remembers how far each page was scrolled, so coming back to it (Back button, a "back" link, returning after saving)
 * puts you where you were instead of at the top.
 *
 * The app scrolls inside <main>, not the window, so the browser and Next can't do this for us.
 *
 * • Position is saved while you scroll, never when the page unmounts: by then the element is detached and reads 0.
 * • A page is restored whenever a position was saved for it, unless you arrived by clicking its sidebar item
 *   (forgetScroll), which means "start this section fresh".
 * • Content usually arrives after the page mounts, so restoring retries until the page is tall enough (about 3 s),
 *   and gives up the moment you scroll yourself.
 */
const positions = new Map<string, number>();

onReset(() => positions.clear());

/** Call when a link means "open this section from the top" (the sidebar). */
export function forgetScroll(path: string) {
  positions.delete(path);
}

export function useScrollMemory(key: string) {
  const ref = useRef<HTMLElement>(null);
  // Decided once per mount, so React StrictMode's second effect run (dev) restores the same position.
  const target = useRef<number | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (target.current === null) target.current = positions.get(key) ?? 0;
    const goal = target.current;

    let tracking = goal === 0;        // don't record while we are still jumping to the saved spot
    let userMoved = false;
    let frame = 0;

    const onScroll = () => { if (tracking) positions.set(key, el.scrollTop); };
    const onUser = () => { userMoved = true; tracking = true; cancelAnimationFrame(frame); };
    el.addEventListener('scroll', onScroll, { passive: true });
    el.addEventListener('wheel', onUser, { passive: true });
    el.addEventListener('touchstart', onUser, { passive: true });
    el.addEventListener('keydown', onUser);

    if (goal > 0) {
      const started = Date.now();
      const tryRestore = () => {
        if (userMoved) return;
        el.scrollTop = goal;
        // The page may not be tall enough yet (data still loading): try again next frame.
        if (Math.abs(el.scrollTop - goal) > 2 && Date.now() - started < 3000) frame = requestAnimationFrame(tryRestore);
        else tracking = true;
      };
      frame = requestAnimationFrame(tryRestore);
    }

    return () => {
      cancelAnimationFrame(frame);
      el.removeEventListener('scroll', onScroll);
      el.removeEventListener('wheel', onUser);
      el.removeEventListener('touchstart', onUser);
      el.removeEventListener('keydown', onUser);
    };
  }, [key]);

  return ref;
}
