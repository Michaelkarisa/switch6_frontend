'use client';

import { useEffect, useId, useRef, useState } from 'react';

export interface RowMenuItem { label: string; onSelect: () => void; danger?: boolean; icon?: React.ReactNode }

/** Labelled overflow menu: replaces a cluster of icon-only buttons on small screens (Hick / Fitts). */
export function RowMenu({ label, items }: { label: string; items: RowMenuItem[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    const away = (e: MouseEvent | TouchEvent) => { if (!ref.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') { setOpen(false); ref.current?.querySelector<HTMLElement>('button')?.focus(); } };
    document.addEventListener('mousedown', away); document.addEventListener('touchstart', away); document.addEventListener('keydown', esc);
    ref.current?.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('touchstart', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  return (
    <div ref={ref} className="relative shrink-0">
      <button type="button" aria-haspopup="menu" aria-expanded={open} aria-controls={id} aria-label={label}
        onClick={() => setOpen(o => !o)}
        className="w-11 h-11 grid place-items-center rounded-lg border-none cursor-pointer bg-transparent text-[color:var(--muted)] hover:bg-[color:var(--surface2)] hover:text-[color:var(--text)]">
        <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
          <circle cx="12" cy="5" r="1.8" /><circle cx="12" cy="12" r="1.8" /><circle cx="12" cy="19" r="1.8" />
        </svg>
      </button>
      {open && (
        <div id={id} role="menu" aria-label={label}
          className="absolute right-0 top-full mt-1 z-30 min-w-[200px] py-1 rounded-xl border border-[color:var(--border)] bg-[color:var(--surface)] shadow-xl">
          {items.map((it, i) => (
            <div key={it.label}>
              {it.danger && i > 0 && <div role="separator" className="my-1 h-px bg-[color:var(--border)]" />}
              <button type="button" role="menuitem" onClick={() => { setOpen(false); it.onSelect(); }}
                className={`w-full min-h-[44px] px-4 flex items-center gap-3 text-left text-[14px] border-none bg-transparent cursor-pointer hover:bg-[color:var(--surface2)] ${it.danger ? 'text-[color:var(--red)]' : 'text-[color:var(--text)]'}`}>
                {it.icon}{it.label}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
