'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { getConsent, setConsent } from '@/lib/consent';

export function CookieConsent() {
  const [show, setShow] = useState(false);

  useEffect(() => {
    setShow(getConsent() === null);
    const reopen = () => setShow(true);               // lets a "Cookie settings" link bring it back
    window.addEventListener('dimbacast-open-cookie-settings', reopen);
    return () => window.removeEventListener('dimbacast-open-cookie-settings', reopen);
  }, []);

  if (!show) return null;
  const choose = (v: 'essential' | 'all') => { setConsent(v); setShow(false); };
  const btn = 'h-11 sm:h-9 px-4 rounded-lg text-[13px] font-medium cursor-pointer';

  return (
    <div role="dialog" aria-live="polite" aria-label="Cookie consent"
      className="fixed inset-x-3 bottom-3 sm:left-auto sm:right-4 sm:bottom-4 sm:max-w-md z-[1000] rounded-xl border border-[color:var(--border)] bg-[color:var(--surface)] shadow-[var(--shadow-xl)] p-4"
      style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
      <p className="text-[13px] text-[color:var(--text)] m-0 font-medium">We use cookies</p>
      <p className="text-[12px] leading-relaxed text-[color:var(--muted)] mt-1 mb-3">
        Essential cookies keep you signed in and remember your theme. Optional ones help us see which features are used so we can improve them.
        See our <Link href="/privacy" className="text-[color:var(--green)]">Privacy Policy</Link>.
      </p>
      <div className="flex gap-2 flex-wrap justify-end">
        <button onClick={() => choose('essential')} className={`${btn} border border-[color:var(--border)] bg-transparent text-[color:var(--text)]`}>Essential only</button>
        <button onClick={() => choose('all')} className={`${btn} border-none bg-[color:var(--green)] text-white`}>Accept all</button>
      </div>
    </div>
  );
}
