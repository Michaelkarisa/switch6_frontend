'use client';

import { useState } from 'react';
import { Btn, Icon } from '@/components/ui';

/**
 * Prev / Next with feedback: while the next page is loading the button you pressed shows a spinner
 * and both are disabled, so a press never looks like it did nothing.
 */
export function Pagination({ children, onPrev, onNext, prevDisabled, nextDisabled, busy = false }: {
  /** e.g. "Page 2 of 5 · 93 users" */
  children?: React.ReactNode;
  onPrev: () => void;
  onNext: () => void;
  prevDisabled?: boolean;
  nextDisabled?: boolean;
  busy?: boolean;
}) {
  const [last, setLast] = useState<'prev' | 'next' | null>(null);

  // One page only (Prev and Next are both disabled): no buttons and no "Page 1 of 1".
  if (prevDisabled && nextDisabled) return null;

  return (
    <div className="flex items-center justify-between gap-3 flex-wrap px-4 py-3 border-t border-[color:var(--border)]">
      <span className="text-[12px] text-[color:var(--muted)]" aria-live="polite">{children}</span>
      <div className="flex gap-2">
        <Btn variant="secondary" size="sm" className="!h-11 sm:!h-8 min-w-[84px]"
          loading={busy && last === 'prev'} disabled={prevDisabled || busy}
          icon={busy && last === 'prev' ? undefined : <Icon name="arrow-back" size={13} />}
          onClick={() => { setLast('prev'); onPrev(); }}>
          Prev
        </Btn>
        <Btn variant="secondary" size="sm" className="!h-11 sm:!h-8 min-w-[84px]"
          loading={busy && last === 'next'} disabled={nextDisabled || busy}
          onClick={() => { setLast('next'); onNext(); }}>
          Next <span aria-hidden="true">→</span>
        </Btn>
      </div>
    </div>
  );
}

/** Footer for a usePaged() list. Renders nothing when everything fits on one page. */
export function PagedFooter({ paged, noun }: { paged: { page: number; pages: number; total: number; prev: () => void; next: () => void }; noun: string }) {
  if (paged.pages <= 1) return null;
  return (
    <Pagination onPrev={paged.prev} onNext={paged.next} prevDisabled={paged.page <= 1} nextDisabled={paged.page >= paged.pages}>
      Page {paged.page} of {paged.pages} · {paged.total} {noun}
    </Pagination>
  );
}
