'use client';

import type { ReactNode } from 'react';

export const compact = (n: number) => new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 }).format(n);
export const kes = (n: number) => `KES ${Math.round(n).toLocaleString()}`;
export const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
export const shortDay = (d: string) => new Date(d + 'T00:00:00').toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/** Titled card used for every dashboard section. */
export function Section({ title, subtitle, action, children, className = '' }: {
  title: string; subtitle?: string; action?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <section className={`broadcast-card rounded-xl flex flex-col min-w-0 ${className}`}>
      <header className="flex items-start justify-between gap-3 px-4 pt-4 pb-2">
        <div className="min-w-0">
          <h2 className="text-[14px] font-semibold text-[color:var(--text)] m-0">{title}</h2>
          {subtitle && <p className="text-[12px] text-[color:var(--muted)] m-0 mt-0.5">{subtitle}</p>}
        </div>
        {action}
      </header>
      <div className="px-4 pb-4 flex-1">{children}</div>
    </section>
  );
}

export const Empty = ({ children }: { children: ReactNode }) =>
  <p className="text-[13px] text-[color:var(--muted)] m-0 py-6 text-center">{children}</p>;

/** Thin horizontal bar, value as a share of `max`. */
export function Bar({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max > 0 ? Math.max(2, Math.round((value / max) * 100)) : 0;
  return (
    <div className="h-1.5 rounded-full bg-[color:var(--surface3)] overflow-hidden" role="img" aria-label={label}>
      <div className="h-full rounded-full bg-[color:var(--green)]" style={{ width: `${pct}%` }} />
    </div>
  );
}

export function DashboardSkeletonBlocks() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true" aria-label="Loading dashboard">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">{[0, 1, 2, 3].map(i => <div key={i} className="h-24 rounded-xl bg-[color:var(--surface2)] animate-pulse" />)}</div>
      <div className="h-64 rounded-xl bg-[color:var(--surface2)] animate-pulse" />
      <div className="grid gap-4 lg:grid-cols-2">{[0, 1].map(i => <div key={i} className="h-56 rounded-xl bg-[color:var(--surface2)] animate-pulse" />)}</div>
    </div>
  );
}
