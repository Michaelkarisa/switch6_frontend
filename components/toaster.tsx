'use client';

import { toastStore, dismiss } from '@/lib/toast';
import { Icon } from '@/components/ui';

export function Toaster() {
  const items = toastStore.use(s => s.items);
  if (!items.length) return null;
  return (
    <div className="fixed bottom-4 right-4 z-[300] flex flex-col gap-2 max-w-[calc(100vw-2rem)] sm:max-w-sm" role="status" aria-live="polite">
      {items.map(t => (
        <div key={t.id}
          className={`flex items-start gap-2 px-3 py-2.5 rounded-lg border text-[13px] shadow-lg bg-[color:var(--surface)] text-[color:var(--text)] ${t.kind === 'error' ? 'border-red-500/40' : 'border-green-500/40'}`}>
          <span className={`mt-0.5 ${t.kind === 'error' ? 'text-[color:var(--red)]' : 'text-[color:var(--green)]'}`}>
            <Icon name={t.kind === 'error' ? 'warning' : 'check'} size={14} />
          </span>
          <span className="flex-1">{t.message}</span>
          <button onClick={() => dismiss(t.id)} aria-label="Dismiss"
            className="border-none bg-transparent cursor-pointer text-[color:var(--muted)] hover:text-[color:var(--text)]">
            <Icon name="close" size={13} />
          </button>
        </div>
      ))}
    </div>
  );
}
