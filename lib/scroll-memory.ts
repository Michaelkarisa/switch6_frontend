'use client';

import { useEffect, useRef } from 'react';
import { onReset } from './cache-registry';

/**
 * Remembers how far each page was scrolled so Back returns to the same spot.
 * The app scrolls inside <main>, not the window, so the browser/Next can't do this for us.
 * Positions are restored only on back/forward (popstate); a fresh link click starts at the top.
 */
const positions = new Map<string, number>();
let poppedNavigation = false;

onReset(() => positions.clear());
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => { poppedNavigation = true; });
}

export function useScrollMemory(key: string) {
  const ref = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const wasBack = poppedNavigation;
    poppedNavigation = false;

    const target = wasBack ? positions.get(key) ?? 0 : 0;
    let stop = false, userScrolled = false;

    const onScroll = () => { if (!stop) return; positions.set(key, el.scrollTop); };
    const markUser = () => { userScrolled = true; stop = true; };
    el.addEventListener('wheel', markUser, { passive: true });
    el.addEventListener('touchstart', markUser, { passive: true });
    el.addEventListener('keydown', markUser);
    el.addEventListener('scroll', onScroll, { passive: true });

    if (target > 0) {
      // Content usually loads after mount, so keep trying until the page is tall enough (or ~3s).
      const started = Date.now();
      const tryRestore = () => {
        if (userScrolled) return;
        el.scrollTop = target;
        if (Math.abs(el.scrollTop - target) > 2 && Date.now() - started < 3000) requestAnimationFrame(tryRestore);
        else stop = true;
      };
      requestAnimationFrame(tryRestore);
    } else {
      stop = true;
    }

    return () => {
      positions.set(key, el.scrollTop);   // final position when leaving
      el.removeEventListener('wheel', markUser);
      el.removeEventListener('touchstart', markUser);
      el.removeEventListener('keydown', markUser);
      el.removeEventListener('scroll', onScroll);
    };
  }, [key]);

  return ref;
}
