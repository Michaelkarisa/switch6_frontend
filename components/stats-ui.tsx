'use client';

import Link from 'next/link';
import { Icon, StatusBadge } from '@/components/ui';
import type { MatchRow } from '@/lib/api';

// Full class strings so Tailwind always generates them (no dynamic `var(--${x})` interpolation).
const TONES = {
  green: 'text-[color:var(--green)]',
  red:   'text-[color:var(--red)]',
  gold:  'text-[color:var(--gold)]',
  none:  'text-[color:var(--text)]',
} as const;

export function Stat({ label, value, sub, tone = 'none', title, wrap, className = '', children }: {
  label: string; value?: React.ReactNode; sub?: React.ReactNode; tone?: keyof typeof TONES; title?: string; wrap?: boolean; className?: string; children?: React.ReactNode;
}) {
  return (
    <div className={`broadcast-card rounded-lg px-4 py-3 min-w-0 ${className}`}>
      <div className="text-[12px] font-medium text-[color:var(--muted)]">{label}</div>
      {value !== undefined && (
        <div title={title}
          className={`font-semibold tracking-tight mt-0.5 ${wrap ? 'text-[17px] leading-snug line-clamp-2 break-words' : 'text-[22px] leading-tight truncate'} ${TONES[tone]}`}>{value}</div>
      )}
      {sub && <div className="text-[12px] text-[color:var(--muted)] mt-0.5">{sub}</div>}
      {children}
    </div>
  );
}

const FORM_CLS = {
  W: 'bg-green-500/15 text-[color:var(--text)]',
  D: 'bg-[color:var(--surface3)] text-[color:var(--text)]',
  L: 'bg-red-500/15 text-[color:var(--text)]',
} as const;
const FORM_WORD = { W: 'win', D: 'draw', L: 'loss' } as const;

export function FormPills({ form }: { form: ('W' | 'D' | 'L')[] }) {
  if (!form.length) return <span className="text-[12px] text-[color:var(--muted)]">No completed matches yet</span>;
  return (
    <div className="flex gap-1" role="img" aria-label={`Last ${form.length} results, oldest first: ${form.map(f => FORM_WORD[f]).join(', ')}`}>
      {form.map((f, i) => (
        <span key={i} aria-hidden="true"
          className={`w-6 h-6 grid place-items-center rounded-md text-[11px] font-bold ${FORM_CLS[f]} ${f === 'W' ? 'ring-1 ring-green-500/40' : f === 'L' ? 'ring-1 ring-red-500/40' : ''}`}>{f}</span>
      ))}
    </div>
  );
}

export function MatchLine({ m }: { m: MatchRow }) {
  const done = m.status === 'completed';
  return (
    <div className="flex items-center gap-3 px-4 py-3 border-b last:border-b-0 border-[color:var(--border)]">
      <div className="flex-1 min-w-0">
        <div className="text-[13px] font-medium text-[color:var(--text)] truncate">
          {m.home.name ?? '—'} vs {m.away.name ?? '—'}
        </div>
        <div className="text-[12px] text-[color:var(--muted)] truncate">
          {[m.league, m.date, m.time].filter(Boolean).join(' · ')}
        </div>
      </div>
      {done && <span className="text-[14px] font-bold tabular-nums text-[color:var(--text)]">{m.home.goals} – {m.away.goals}</span>}
      <StatusBadge status={m.status} />
    </div>
  );
}

/** Client-side back link — a plain <a> would reload the app and discard the cached data. */
export function PageHeader({ title, subtitle, backHref, backLabel = 'Clubs & Leagues', children }: {
  title: string; subtitle?: string; backHref: string; backLabel?: string; children?: React.ReactNode;
}) {
  return (
    <div className="flex items-end justify-between flex-wrap gap-3">
      <div className="min-w-0">
        <Link href={backHref}
          className="inline-flex items-center gap-1 -ml-1 pr-2 min-h-[44px] sm:min-h-[32px] text-[13px] text-[color:var(--muted)] no-underline hover:text-[color:var(--text)]">
          <Icon name="arrow-back" size={16} />{backLabel}
        </Link>
        <h1 className="text-[22px] font-semibold tracking-[-0.03em] text-[color:var(--text)] m-0 break-words">{title}</h1>
        {subtitle && <p className="text-[13px] text-[color:var(--muted)] mt-0.5 mb-0">{subtitle}</p>}
      </div>
      <div className="flex items-center gap-2 w-full sm:w-auto">{children}</div>
    </div>
  );
}
