'use client';

import { FileDown } from 'lucide-react';

/**
 * "Download PDF" for long documents (Terms, Privacy). It opens the browser's print dialog with the
 * page laid out for paper (menus hidden, full length), where "Save as PDF" produces a file the user can
 * keep. The document title is set to the file name for the duration so the saved file is named sensibly.
 * Because it prints the live page, the PDF can never drift out of date with what is on screen.
 */
export function DownloadPdfButton({ fileName, label = 'Download PDF' }: { fileName: string; label?: string }) {
  const download = () => {
    const previous = document.title;
    document.title = fileName;
    const restore = () => { document.title = previous; window.removeEventListener('afterprint', restore); };
    window.addEventListener('afterprint', restore);
    window.print();
    setTimeout(restore, 4000);   // some browsers never fire afterprint
  };

  return (
    <button type="button" onClick={download}
      className="no-print inline-flex h-11 sm:h-9 items-center gap-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface)] px-3.5 text-[13px] font-medium text-[color:var(--text)] cursor-pointer hover:bg-[color:var(--surface2)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--blue)]">
      <FileDown size={15} aria-hidden="true" />{label}
    </button>
  );
}
