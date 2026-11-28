'use client';

import { WizardShell, NextBtn, STEP_HREF } from '@/components/ad-wizard-ui';
import { Icon } from '@/components/ui';
import { ROLES, getSelfAdUsage, fmtMoney, periodsForFormat, type BidPeriod } from '@/lib/api';
import { useRoleGuard } from '@/lib/auth';
import { useQuery } from '@/lib/query';
import { wizard, setWizard, PERIOD_LABEL, PERIOD_HINT } from '@/lib/ad-wizard';

/** Step 3 (self ad) — when it plays on the broadcaster's own matches, and what it costs. */
export default function NewAdSelf() {
  useRoleGuard([ROLES.BROADCASTER]);
  const s = wizard.use(st => st);
  const usageQ = useQuery('ads:self-usage', getSelfAdUsage, { staleTime: 30_000 });
  const usage = usageQ.data;

  // Video: before the match, half-time, full-time. Images may also play through either half (every 10 minutes).
  const PERIODS: BidPeriod[] = periodsForFormat(s.adFormat === 'video' ? 'video' : 'image');
  const billed = !!usage && usage.free_remaining <= 0;
  const toggle = (p: BidPeriod) => setWizard({ slots: s.slots.includes(p) ? s.slots.filter(x => x !== p) : [...s.slots, p] });
  const ready = s.slots.length > 0 && !!usage?.ads_enabled;

  return (
    <WizardShell step="slots" title="When should it play?" subtitle="It plays on every match you create, in the periods you choose."
      back={{ href: STEP_HREF.type }}
      next={<NextBtn href={STEP_HREF.review} disabled={!ready}>Next: review <span aria-hidden="true">→</span></NextBtn>}
      hint={!ready ? (usageQ.isLoading ? 'Loading…' : 'Choose at least one period to continue.') : undefined}>

      <fieldset className="border-0 p-0 m-0 flex flex-col gap-2">
        <legend className="text-[13px] font-medium text-[color:var(--text)] mb-1">Periods</legend>
        {PERIODS.map(p => {
          const on = s.slots.includes(p);
          return (
            <label key={p} className={`flex items-center gap-3 rounded-xl border-2 p-3.5 min-h-[64px] cursor-pointer transition-colors
              ${on ? 'border-[color:var(--green)] bg-green-500/[0.07]' : 'border-[color:var(--border)] bg-[color:var(--surface)] hover:border-[color:var(--green)]/40'}`}>
              <input type="checkbox" className="sr-only" checked={on} onChange={() => toggle(p)} />
              <span aria-hidden="true" className={`w-6 h-6 shrink-0 rounded-md border-2 grid place-items-center ${on ? 'bg-[color:var(--green)] border-[color:var(--green)] text-white' : 'border-[color:var(--border)]'}`}>
                {on && <Icon name="check" size={14} />}
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-[15px] font-semibold text-[color:var(--text)]">{PERIOD_LABEL[p]}</span>
                <span className="block text-[12px] text-[color:var(--muted)]">{PERIOD_HINT[p]}</span>
              </span>
            </label>
          );
        })}
      </fieldset>

      <section aria-live="polite" className="broadcast-card rounded-xl p-4 flex flex-col gap-1.5">
        <h2 className="text-[13px] font-semibold text-[color:var(--text)] m-0">Cost</h2>
        {!usage ? (
          <p className="text-[13px] text-[color:var(--muted)] m-0">Checking your monthly allowance…</p>
        ) : billed ? (
          <>
            <p className="text-[22px] font-semibold text-[color:var(--text)] tabular-nums m-0">{fmtMoney(usage.extra_price)}</p>
            <p className="text-[12px] text-[color:var(--muted)] m-0">You’ve used all {usage.free_limit} free ads this month. Each extra ad costs {fmtMoney(usage.extra_price)}, paid with M-Pesa.</p>
          </>
        ) : (
          <>
            <p className="text-[22px] font-semibold text-[color:var(--green)] m-0">Free</p>
            <p className="text-[12px] text-[color:var(--muted)] m-0">
              {usage.free_remaining} of {usage.free_limit} free ads left this month. Self ads aren’t billed because you keep the sponsorship revenue from your own matches.
            </p>
          </>
        )}
      </section>
    </WizardShell>
  );
}
