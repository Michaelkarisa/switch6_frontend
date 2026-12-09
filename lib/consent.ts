'use client';

/** Cookie / local-storage consent. "essential" = sign-in, theme and security only; "all" also allows usage analytics. */
export type Consent = 'essential' | 'all';
const KEY = 'dimbacast-cookie-consent';
const EVENT = 'dimbacast-consent-changed';

export function getConsent(): Consent | null {
  try { const v = localStorage.getItem(KEY); return v === 'essential' || v === 'all' ? v : null; } catch { return null; }
}
export function setConsent(v: Consent) {
  try { localStorage.setItem(KEY, v); } catch { /* private mode: the choice just won't persist */ }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: v }));
}
/** Call before loading any non-essential tracking. */
export const analyticsAllowed = () => getConsent() === 'all';
export const onConsentChange = (fn: (v: Consent) => void) => {
  const h = (e: Event) => fn((e as CustomEvent<Consent>).detail);
  window.addEventListener(EVENT, h);
  return () => window.removeEventListener(EVENT, h);
};
