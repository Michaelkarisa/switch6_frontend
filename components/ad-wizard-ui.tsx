'use client';

import { useEffect, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { VettingNotice, useAdvertiserVetting } from '@/components/vetting-notice';
import { PageShell, Icon, LinkBtn, Btn } from '@/components/ui';
import { wizard, type WizardState } from '@/lib/ad-wizard';
import { UserPrefs } from '@/lib/api';

export const STEP_HREF = {
  creative: '/advertisement/new',
  type:     '/advertisement/new/type',
  general:  '/advertisement/new/general',
  bid:      '/advertisement/new/bid',
  league:   '/advertisement/new/league',
  self:     '/advertisement/new/self',
  review:   '/advertisement/new/review',
} as const;

type StepKey = 'creative' | 'type' | 'slots' | 'review';

/** Where a deep link / page reload should send you if an earlier step hasn't been completed. */
export function firstIncompleteStep(s: WizardState, upTo: StepKey): string | null {
  if (upTo === 'creative') return null;
  if (!s.title.trim() || !s.file) return STEP_HREF.creative;
  if (upTo === 'type') return null;
  if (!s.type) return STEP_HREF.type;
  if (upTo === 'slots') return null;
  if (s.type === 'general' && s.slots.length === 0) return STEP_HREF.general;
  if (s.type === 'bid' && s.basket.length === 0) return STEP_HREF.bid;
  if (s.type === 'league' && s.leagueBasket.length === 0) return STEP_HREF.league;
  if (s.type === 'self' && s.slots.length === 0) return STEP_HREF.self;
  return null;
}

export function WizardShell({ step, title, subtitle, back, next, hint, wide = false, children }: {
  step: StepKey;
  title: string;
  subtitle?: string;
  back?: { href: string; label?: string };
  next?: React.ReactNode;
  /** Shown under the buttons when "Next" isn't available yet. */
  hint?: string;
  wide?: boolean;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const state = wizard.use(s => s);

  // Landing mid-way (reload, bookmark) → start from the first step that still needs doing.
  useEffect(() => {
    if (!UserPrefs.get()) { router.replace('/login'); return; }
    const redirect = firstIncompleteStep(wizard.get(), step);
    if (redirect) router.replace(redirect);
  }, [router, step]);

  const steps: { key: StepKey; label: string }[] = [
    { key: 'creative', label: 'Your ad' },
    { key: 'type',     label: 'Campaign type' },
    { key: 'slots',    label: state.type === 'bid' || state.type === 'league' ? 'Your bids' : state.type === 'self' ? 'When it plays' : 'Slots & matches' },
    { key: 'review',   label: 'Review & pay' },
  ];
  const current = steps.findIndex(s => s.key === step);

  return (
    <PageShell title="Create ad" back={false}>
      <div className={`fluid-pad flex flex-col gap-5 pb-28 sm:pb-10 mx-auto w-full ${wide ? 'max-w-5xl' : 'max-w-2xl'}`}>
        {/* Progress */}
        <nav aria-label="Progress">
          <p className="text-[12px] text-[color:var(--muted)] m-0 mb-2 sm:hidden">
            Step {current + 1} of {steps.length} · {steps[current].label}
          </p>
          <ol className="flex items-center gap-0 m-0 p-0 list-none">
            {steps.map((s, i) => {
              const done = i < current, active = i === current;
              return (
                <li key={s.key} className={`flex items-center ${i < steps.length - 1 ? 'flex-1' : ''}`} aria-current={active ? 'step' : undefined}>
                  <span className={`w-7 h-7 shrink-0 rounded-full grid place-items-center text-[12px] font-semibold border
                    ${done ? 'bg-[color:var(--green)] border-[color:var(--green)] text-white' : active ? 'border-[color:var(--green)] text-[color:var(--green)] bg-green-500/10' : 'border-[color:var(--border)] text-[color:var(--muted)]'}`}>
                    {done ? <Icon name="check" size={14} /> : i + 1}
                  </span>
                  <span className={`hidden sm:inline ml-2 text-[13px] whitespace-nowrap ${active ? 'font-semibold text-[color:var(--text)]' : 'text-[color:var(--muted)]'}`}>{s.label}</span>
                  {i < steps.length - 1 && <span className={`flex-1 h-px mx-2 sm:mx-3 ${done ? 'bg-[color:var(--green)]' : 'bg-[color:var(--border)]'}`} />}
                </li>
              );
            })}
          </ol>
        </nav>

        <VettingNotice />

        <header>
          <h1 className="text-[22px] font-semibold tracking-[-0.03em] text-[color:var(--text)] m-0">{title}</h1>
          {subtitle && <p className="text-[14px] text-[color:var(--muted)] mt-1 mb-0">{subtitle}</p>}
        </header>

        {children}

        {/* Navigation: pinned to the thumb on phones */}
        <div className="fixed bottom-0 inset-x-0 z-20 px-4 pt-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] bg-[color:var(--bg)]/95 backdrop-blur border-t border-[color:var(--border)]
                        sm:static sm:z-auto sm:p-0 sm:bg-transparent sm:backdrop-blur-none sm:border-0">
          <div className={`flex items-center justify-between gap-3 mx-auto ${wide ? 'max-w-5xl' : 'max-w-2xl'}`}>
            {back
              ? <LinkBtn href={back.href} variant="ghost" size="lg" className="!min-w-[96px]" icon={<Icon name="arrow-back" size={15} />}>{back.label ?? 'Back'}</LinkBtn>
              : <span />}
            {next}
          </div>
          {hint && <p className="text-[12px] text-[color:var(--muted)] text-right mt-1.5 mb-0">{hint}</p>}
        </div>
      </div>
    </PageShell>
  );
}

/** Primary "Next" button: shows a spinner until the next step has actually loaded. */
export function NextBtn({ href, disabled, children }: { href: string; disabled?: boolean; children: React.ReactNode }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  // An advertiser still being vetted (or rejected / suspended) can't create ads, so the wizard won't go on.
  const { blockedReason } = useAdvertiserVetting();
  return (
    <Btn size="lg" disabled={disabled || !!blockedReason} loading={pending} onClick={() => start(() => router.push(href))}>
      {children}
    </Btn>
  );
}

/** Selectable card (radio semantics) used for choices. */
export function ChoiceCard({ selected, disabled, onSelect, title, description, badge, children }: {
  selected: boolean; disabled?: boolean; onSelect: () => void;
  title: string; description: string; badge?: string; children?: React.ReactNode;
}) {
  return (
    <button type="button" role="radio" aria-checked={selected} disabled={disabled} onClick={onSelect}
      className={`text-left w-full rounded-xl border-2 p-4 transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-55
        ${selected ? 'border-[color:var(--green)] bg-green-500/[0.07]' : 'border-[color:var(--border)] bg-[color:var(--surface)] hover:border-[color:var(--green)]/40'}`}>
      <div className="flex items-start gap-3">
        <span className={`mt-0.5 w-5 h-5 shrink-0 rounded-full border-2 grid place-items-center ${selected ? 'border-[color:var(--green)]' : 'border-[color:var(--border)]'}`} aria-hidden="true">
          {selected && <span className="w-2.5 h-2.5 rounded-full bg-[color:var(--green)]" />}
        </span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[15px] font-semibold text-[color:var(--text)]">{title}</span>
            {badge && <span className="text-[11px] font-semibold rounded-md px-1.5 py-0.5 bg-[color:var(--surface3)] text-[color:var(--muted)]">{badge}</span>}
          </div>
          <p className="text-[13px] text-[color:var(--muted)] mt-1 mb-0">{description}</p>
          {children}
        </div>
      </div>
    </button>
  );
}
