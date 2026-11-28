'use client';

import { WizardShell, NextBtn, STEP_HREF } from '@/components/ad-wizard-ui';
import { Icon } from '@/components/ui';
import { ROLES, getAdPricing, generalSlotsPrice, periodsForFormat, type BidPeriod } from '@/lib/api';
import { useRoleGuard } from '@/lib/auth';
import { useQuery } from '@/lib/query';
import { wizard, setWizard, adDuration, PERIOD_LABEL, PERIOD_HINT } from '@/lib/ad-wizard';

const kes = (n: number) => `KES ${n.toLocaleString()}`;

/** Step 3 (general) — choose slots and how many matches; the price follows from both. */
export default function NewAdGeneral() {
  useRoleGuard([ROLES.ADVERTISER]);
  const s = wizard.use(st => st);
  const pricingQ = useQuery('ads:pricing', getAdPricing, { staleTime: 10 * 60_000 });
  const pricing = pricingQ.data;

  const duration = adDuration(s);
  const fileType = s.mediaType ?? 'image';
  const maxMatches = pricing?.max_matches ?? 50;
  const priceTable = pricing ? pricing.slot_prices[fileType === 'video' ? 'video' : 'image'] : {};
  // Video takes the whole screen so it only runs at the three breaks; images may also run during either half.
  const slotOptions = periodsForFormat(fileType === 'video' ? 'video' : 'image');
  const overage = pricing && fileType === 'video' ? Math.max(0, duration - pricing.default_seconds) * pricing.price_per_second : 0;
  const selfOnly = false;
  const count = s.matchCount;
  const total = pricing ? generalSlotsPrice(pricing, fileType, duration, s.slots, count) : 0;

  const toggle = (slot: BidPeriod) =>
    setWizard({ slots: s.slots.includes(slot) ? s.slots.filter(x => x !== slot) : [...s.slots, slot] });
  const setCount = (n: number) => setWizard({ matchCount: Math.max(1, Math.min(maxMatches, Math.round(n) || 1)) });

  const ready = s.slots.length > 0 && !!pricing;

  return (
    <WizardShell step="slots" title="Choose your slots" subtitle="Pick when your ad plays and how many matches it should appear in."
      back={{ href: STEP_HREF.type }}
      next={<NextBtn href={STEP_HREF.review} disabled={!ready}>Next: review <span aria-hidden="true">→</span></NextBtn>}
      hint={!ready ? (pricingQ.isLoading ? 'Loading prices…' : 'Choose at least one slot to continue.') : undefined}>

      <fieldset className="border-0 p-0 m-0 flex flex-col gap-2">
        <legend className="text-[13px] font-medium text-[color:var(--text)] mb-1">When should it play?</legend>
        <p className="text-[12px] text-[color:var(--muted)] m-0 mb-1">
          {fileType === 'video'
            ? 'Video takes the whole screen, so it plays at the start, half-time and full-time. It costs more than an image because it gets the whole audience’s attention.'
            : `A side image takes a third of the screen, so it is cheaper than video. It shows when the match session goes live and can also repeat every ${pricing?.image_interval_minutes ?? 10} minutes during the first or second half.`}
        </p>
        {slotOptions.map(slot => {
          const on = s.slots.includes(slot);
          const price = pricing ? (priceTable[slot] ?? 0) + overage : null;
          return (
            <label key={slot}
              className={`flex items-center gap-3 rounded-xl border-2 p-3.5 min-h-[64px] cursor-pointer transition-colors
                ${on ? 'border-[color:var(--green)] bg-green-500/[0.07]' : 'border-[color:var(--border)] bg-[color:var(--surface)] hover:border-[color:var(--green)]/40'}`}>
              <input type="checkbox" className="sr-only" checked={on} onChange={() => toggle(slot)} />
              <span aria-hidden="true" className={`w-6 h-6 shrink-0 rounded-md border-2 grid place-items-center ${on ? 'bg-[color:var(--green)] border-[color:var(--green)] text-white' : 'border-[color:var(--border)]'}`}>
                {on && <Icon name="check" size={14} />}
              </span>
              <span className="flex-1 min-w-0">
                <span className="block text-[15px] font-semibold text-[color:var(--text)]">{PERIOD_LABEL[slot]}</span>
                <span className="block text-[12px] text-[color:var(--muted)]">{PERIOD_HINT[slot]}</span>
              </span>
              <span className="text-right shrink-0">
                <span className="block text-[14px] font-semibold text-[color:var(--text)] tabular-nums">{price === null ? '—' : kes(price)}</span>
                <span className="block text-[11px] text-[color:var(--muted)]">per match</span>
              </span>
            </label>
          );
        })}
      </fieldset>

      <div className="flex flex-col gap-2">
        <label htmlFor="match-count" className="text-[13px] font-medium text-[color:var(--text)]">How many matches?</label>
        <div className="flex items-center gap-2 flex-wrap">
          <button type="button" aria-label="One fewer match" disabled={selfOnly || s.matchCount <= 1} onClick={() => setCount(s.matchCount - 1)}
            className="w-11 h-11 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[20px] leading-none text-[color:var(--text)] cursor-pointer disabled:opacity-45">−</button>
          <input id="match-count" inputMode="numeric" value={count} disabled={selfOnly} aria-describedby="match-count-help" onChange={e => setCount(Number(e.target.value.replace(/\D/g, '')))}
            className="h-11 w-20 text-center rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[16px] font-semibold text-[color:var(--text)] outline-none focus:border-green-500/50 focus-visible:ring-2 focus-visible:ring-green-500/25 disabled:opacity-45 disabled:cursor-not-allowed" />
          <button type="button" aria-label="One more match" disabled={selfOnly || s.matchCount >= maxMatches} onClick={() => setCount(s.matchCount + 1)}
            className="w-11 h-11 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[20px] leading-none text-[color:var(--text)] cursor-pointer disabled:opacity-45">+</button>
          <div className="flex gap-1.5 ml-1 flex-wrap">
            {[1, 5, 10, 20].filter(n => n <= maxMatches).map(n => (
              <button key={n} type="button" disabled={selfOnly} onClick={() => setCount(n)} aria-pressed={count === n}
                className={`h-11 px-3 rounded-lg border text-[13px] font-medium cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${count === n ? 'border-green-500/50 bg-green-500/10 text-[color:var(--text)]' : 'border-[color:var(--border)] bg-[color:var(--surface2)] text-[color:var(--muted)]'}`}>
                {n}
              </button>
            ))}
          </div>
        </div>
        <p id="match-count-help" className="text-[12px] text-[color:var(--muted)] m-0">
          {`Your ad stops being picked once it has appeared in this many matches (up to ${maxMatches}).`}
        </p>
      </div>

      {/* Price */}
      <section aria-live="polite" className="broadcast-card rounded-xl p-4 flex flex-col gap-2">
        <h2 className="text-[13px] font-semibold text-[color:var(--text)] m-0">Your price</h2>
        {s.slots.length === 0 ? (
          <p className="text-[13px] text-[color:var(--muted)] m-0">Choose a slot to see the price.</p>
        ) : pricing && (
          <>
            {s.slots.map(slot => {
              const each = (priceTable[slot] ?? 0) + overage;
              return (
                <div key={slot} className="flex items-baseline justify-between gap-3 text-[13px]">
                  <span className="text-[color:var(--muted)]">{PERIOD_LABEL[slot]} · {kes(each)} × {count} {count === 1 ? 'match' : 'matches'}</span>
                  <span className="text-[color:var(--text)] tabular-nums">{kes(each * count)}</span>
                </div>
              );
            })}
            {overage > 0 && <p className="text-[12px] text-[color:var(--muted)] m-0">Includes {kes(overage)} per play for {duration - pricing.default_seconds}s beyond the first {pricing.default_seconds}s of your video.</p>}
            <div className="flex items-baseline justify-between gap-3 pt-2 mt-1 border-t border-[color:var(--border)]">
              <span className="text-[14px] font-semibold text-[color:var(--text)]">Total</span>
              <span className="text-[22px] font-semibold text-[color:var(--text)] tabular-nums">{kes(total)}</span>
            </div>
          </>
        )}
      </section>
    </WizardShell>
  );
}
