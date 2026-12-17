'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getConsentState, saveConsent } from '@/lib/consent';
import { getAuthToken, updateConsent } from '@/lib/api';
import { LEGAL_VERSION } from '@/lib/legal';

/**
 * Cookie choices. "Reject" and "Accept" are the same size and weight on purpose: refusing must be as easy as agreeing.
 * Nothing optional runs until the person says yes. Strictly necessary storage (sign-in, security, your own display
 * choices) needs no consent and is always on. Signed-in people also get the choice written to their consent record.
 */
export function CookieConsent() {
  const [show, setShow] = useState(false);
  const [customising, setCustomising] = useState(false);
  const [analytics, setAnalytics] = useState(false);

  useEffect(() => {
    const current = getConsentState();
    setShow(current === null);
    setAnalytics(current?.analytics ?? false);
    const reopen = () => { setAnalytics(getConsentState()?.analytics ?? false); setCustomising(true); setShow(true); };   // "Cookie settings" links
    window.addEventListener('dimbacast-open-cookie-settings', reopen);
    return () => window.removeEventListener('dimbacast-open-cookie-settings', reopen);
  }, []);

  if (!show) return null;

  const choose = (allowAnalytics: boolean) => {
    saveConsent(allowAnalytics);
    setShow(false); setCustomising(false);
    if (getAuthToken()) updateConsent('cookies_analytics', allowAnalytics, LEGAL_VERSION).catch(() => { /* kept locally; recorded next time */ });
  };
  const btn = 'h-11 sm:h-9 px-4 rounded-lg text-[13px] font-medium cursor-pointer border border-[color:var(--border)] bg-[color:var(--surface2)] text-[color:var(--text)] hover:bg-[color:var(--surface3)]';

  return (
    <div role="dialog" aria-live="polite" aria-label="Cookie choices"
      className="fixed inset-x-3 bottom-3 sm:left-auto sm:right-4 sm:bottom-4 sm:max-w-md z-[1000] rounded-xl border border-[color:var(--border)] bg-[color:var(--surface)] shadow-[var(--shadow-xl)] p-4"
      style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
      <p className="text-[13px] text-[color:var(--text)] m-0 font-medium">Your cookie choices</p>
      <p className="text-[12px] leading-relaxed text-[color:var(--muted)] mt-1 mb-3">
        We always use the storage needed to keep you signed in and secure. We would also like to count which features are used so we can improve them, but only if you agree.
        You can change this at any time in Settings. See our <Link href="/privacy#cookies" className="text-[color:var(--green)]">Privacy Policy</Link>.
      </p>

      {customising && (
        <div className="mb-3 flex flex-col gap-2">
          <div className="flex items-start justify-between gap-3 rounded-lg border border-[color:var(--border)] p-3">
            <div className="min-w-0">
              <div className="text-[13px] font-medium text-[color:var(--text)]">Strictly necessary</div>
              <div className="text-[12px] text-[color:var(--muted)]">Sign-in, security and your display choices. Always on.</div>
            </div>
            <span className="text-[12px] font-medium text-[color:var(--muted)] shrink-0 mt-0.5">Always on</span>
          </div>
          <label className="flex items-start justify-between gap-3 rounded-lg border border-[color:var(--border)] p-3 cursor-pointer">
            <div className="min-w-0">
              <div className="text-[13px] font-medium text-[color:var(--text)]">Usage analytics</div>
              <div className="text-[12px] text-[color:var(--muted)]">Anonymous counts of which features are used. Off unless you turn it on.</div>
            </div>
            <input type="checkbox" checked={analytics} onChange={e => setAnalytics(e.target.checked)} className="mt-1 h-4 w-4 shrink-0 accent-[color:var(--green)]" aria-label="Usage analytics" />
          </label>
        </div>
      )}

      <div className="flex gap-2 flex-wrap justify-end">
        {customising ? (
          <button onClick={() => choose(analytics)} className={btn}>Save my choices</button>
        ) : (
          <>
            <button onClick={() => setCustomising(true)} className={btn}>Customise</button>
            <button onClick={() => choose(false)} className={btn}>Reject optional</button>
            <button onClick={() => choose(true)} className={btn}>Accept all</button>
          </>
        )}
      </div>
    </div>
  );
}
