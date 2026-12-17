'use client';

import { LEGAL_VERSION } from './legal';

/**
 * Cookie / browser-storage consent.
 *   necessary: sign-in, security and your own display choices. Always on, needs no consent.
 *   analytics: optional usage statistics. Off until the person says yes.
 * The choice is stored with the version of the policy it was made under, so a changed policy asks again.
 */
export interface ConsentState { version: string; at: string; analytics: boolean }

const KEY = 'dimbacast-cookie-consent-v2';
const EVENT = 'dimbacast-consent-changed';

export function getConsentState(): ConsentState | null {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as ConsentState;
    return v && v.version === LEGAL_VERSION && typeof v.analytics === 'boolean' ? v : null;   // older policy: ask again
  } catch { return null; }
}

export function saveConsent(analytics: boolean): ConsentState {
  const state: ConsentState = { version: LEGAL_VERSION, at: new Date().toISOString(), analytics };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode: the choice just won't persist */ }
  window.dispatchEvent(new CustomEvent(EVENT, { detail: state }));
  return state;
}

/** Call before loading any non-essential tracking. */
export const analyticsAllowed = () => getConsentState()?.analytics === true;

export const onConsentChange = (fn: (v: ConsentState) => void) => {
  const h = (e: Event) => fn((e as CustomEvent<ConsentState>).detail);
  window.addEventListener(EVENT, h);
  return () => window.removeEventListener(EVENT, h);
};

/** Opens the cookie choices again (Settings, footers). */
export function openCookieSettings(): void {
  window.dispatchEvent(new Event('dimbacast-open-cookie-settings'));
}
