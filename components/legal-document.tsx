'use client';

import type { ReactNode } from 'react';

interface LegalSection {
  id: string;
  title: string;
  content: ReactNode;
}

/**
 * The printed / PDF version of a legal page (Terms, Privacy). It is a document, not a copy of the web page:
 * a title block, a table of contents, then plain numbered sections in a serif typeface. No icons, cards,
 * buttons or app chrome. It is invisible on screen and only shown when printing (see ".legal-doc" in globals.css).
 * It reuses the page's own section content, so the PDF can never drift out of date with the screen.
 */
export function LegalDocument({ title, effectiveDate, sections }: {
  title: string;
  effectiveDate: string;
  sections: LegalSection[];
}) {
  return (
    <div className="legal-doc" aria-hidden="true">
      <div className="legal-title legal-rule">
        <div className="legal-brand">DimbaCast Broadcast Studio</div>
        <h1>{title}</h1>
        <div className="legal-meta">Effective date: {effectiveDate}</div>
      </div>

      <p className="legal-note">
        This is a printed copy. The version published in the DimbaCast app is the current one and applies if the two ever differ.
      </p>

      <div className="legal-toc">
        <div className="legal-toc-title">Contents</div>
        <ol>
          {sections.map(s => <li key={s.id}>{s.title}</li>)}
        </ol>
      </div>

      {sections.map(s => (
        <div key={s.id} className="legal-section">
          <h2>{s.title}</h2>
          <div className="legal-body">{s.content}</div>
        </div>
      ))}

      <div className="legal-end legal-rule">
        DimbaCast Broadcast Studio · {title} · Effective {effectiveDate}
      </div>
    </div>
  );
}
