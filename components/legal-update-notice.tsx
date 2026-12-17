'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { getAuthToken, getPrivacyState, updateConsent } from '@/lib/api';
import { LEGAL_VERSION, LEGAL_DATE_LABEL } from '@/lib/legal';

/**
 * Shown to a signed-in person whose last agreement to the Terms and Privacy Policy was to an older version (or who
 * has none on record). It links to both documents and records their acceptance with the version. It never blocks
 * the app: they can keep working and decide later, and the notice returns until they do.
 */
export function LegalUpdateNotice() {
  const path = usePathname();
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [dismissed, setDismissed] = useState(false);

  useEffect(() => {
    if (!getAuthToken() || ['/', '/login', '/register', '/verify-email', '/terms', '/privacy'].includes(path)) { setShow(false); return; }
    let live = true;
    getPrivacyState()
      .then(s => { if (live) setShow(s.consents.terms_privacy?.version !== s.legal_version); })
      .catch(() => { if (live) setShow(false); });
    return () => { live = false; };
  }, [path]);

  if (!show || dismissed) return null;

  const accept = async () => {
    setBusy(true);
    try { await updateConsent('terms_privacy', true, LEGAL_VERSION); setShow(false); } catch { /* try again */ } finally { setBusy(false); }
  };

  return (
    <div role="region" aria-label="Updated terms"
      className="fixed inset-x-3 bottom-3 sm:left-4 sm:right-auto sm:bottom-4 sm:max-w-md z-[900] rounded-xl border border-[color:var(--border)] bg-[color:var(--surface)] shadow-[var(--shadow-xl)] p-4"
      style={{ paddingBottom: 'max(1rem, env(safe-area-inset-bottom))' }}>
      <p className="text-[13px] text-[color:var(--text)] m-0 font-medium">We updated our Terms and Privacy Policy</p>
      <p className="text-[12px] leading-relaxed text-[color:var(--muted)] mt-1 mb-3">
        Changes take effect {LEGAL_DATE_LABEL}. They explain how you can download or delete your data, how we handle it, and your cookie choices.
        Please read the <Link href="/terms" className="text-[color:var(--green)]">Terms</Link> and the <Link href="/privacy" className="text-[color:var(--green)]">Privacy Policy</Link>.
      </p>
      <div className="flex gap-2 justify-end flex-wrap">
        <button onClick={() => setDismissed(true)} className="h-11 sm:h-9 px-4 rounded-lg text-[13px] font-medium cursor-pointer border border-[color:var(--border)] bg-[color:var(--surface2)] text-[color:var(--text)]">Later</button>
        <button onClick={accept} disabled={busy} className="h-11 sm:h-9 px-4 rounded-lg text-[13px] font-medium cursor-pointer border-none bg-[color:var(--green)] text-white disabled:opacity-60">{busy ? 'Saving…' : 'I have read and accept'}</button>
      </div>
    </div>
  );
}
