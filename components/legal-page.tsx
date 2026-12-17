'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { PageShell } from '@/components/ui';
import { openCookieSettings } from '@/lib/consent';
import { getAuthToken } from '@/lib/api';
import { BASE_URL } from '@/lib/api/core';
import { downloadPdf } from '@/lib/pdf';

interface Doc {
  version: string; title: string; effective_date: string; summary: string[] | null;
  sections: { id: string; title: string; html: string }[];
}

/** Terms / Privacy, read from the versioned legal_documents table. `?version=` shows an older one. */
export function LegalPage({ type, title }: { type: 'terms' | 'privacy'; title: string }) {
  const [doc, setDoc] = useState<Doc | null>(null);
  const [failed, setFailed] = useState(false);
  const [signedIn, setSignedIn] = useState(true);   // assume so until checked, to avoid a flash of "Create account"
  const [query, setQuery] = useState('');

  useEffect(() => {
    setSignedIn(!!getAuthToken());
    const v = new URLSearchParams(window.location.search).get('version');
    const q = v ? `?version=${encodeURIComponent(v)}` : '';
    setQuery(q);
    fetch(`${BASE_URL}/legal/${type}${q}`, { headers: { Accept: 'application/json' } })
      .then(r => (r.ok ? r.json() : Promise.reject()))
      .then(j => setDoc(j.data))
      .catch(() => setFailed(true));
  }, [type]);

  return (
    <PageShell title={title}>
      <div className="fluid-pad pb-12">
        <div className="mx-auto max-w-[800px] flex flex-col gap-3">
          {!doc ? (
            <div className="broadcast-card rounded-lg p-5 text-[13px] text-[color:var(--muted)]">
              {failed ? 'This document could not be loaded. Please refresh to try again.' : 'Loading…'}
            </div>
          ) : (
            <>
              <div className="broadcast-card rounded-lg p-4 flex flex-wrap items-center justify-between gap-3">
                <span className="text-[13px] text-[color:var(--muted)]">Version {doc.version} · Effective {doc.effective_date}</span>
                <button type="button" onClick={() => downloadPdf(`/legal/${type}/pdf${query}`, `DimbaCast-${type}-${doc.version}.pdf`)}
                  className="h-9 px-4 rounded-lg text-[13px] font-medium cursor-pointer border border-[color:var(--border)] bg-[color:var(--surface2)] text-[color:var(--text)]">
                  Download PDF
                </button>
              </div>
              {!!doc.summary?.length && (
                <ul className="legal-html rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] p-4">
                  {doc.summary.map(s => <li key={s}>{s}</li>)}
                </ul>
              )}
              {doc.sections.map(s => (
                <section key={s.id} id={s.id} className="broadcast-card rounded-lg p-4 sm:p-5 scroll-mt-20">
                  <h2 className="text-[15px] font-semibold text-[color:var(--text)] mb-3">{s.title}</h2>
                  <div className="legal-html"
                    onClick={e => { if ((e.target as HTMLElement).closest('[data-cookie-settings]')) openCookieSettings(); }}
                    dangerouslySetInnerHTML={{ __html: s.html }} />
                </section>
              ))}
            </>
          )}
          <div className="flex flex-wrap gap-4 px-1 text-[12px]">
            <Link href={type === 'terms' ? '/privacy' : '/terms'} className="text-[color:var(--muted)]">
              {type === 'terms' ? 'Privacy Policy' : 'Terms of Service'}
            </Link>
            {!signedIn && (
              <>
                <Link href="/register" className="text-[color:var(--green)] font-medium">Create account</Link>
                <Link href="/login" className="text-[color:var(--muted)]">Sign in</Link>
              </>
            )}
          </div>
        </div>
      </div>
    </PageShell>
  );
}
