'use client';

import { useEffect, useMemo, useState } from 'react';
import { WizardShell, NextBtn, STEP_HREF } from '@/components/ad-wizard-ui';
import { Icon, Btn } from '@/components/ui';
import {
  ROLES, getBidEligibleMatches, getBidBasePrice, getBidAuctionStatus, getClubs,
  type BidPeriod, type BidAuctionStatus, type Club, type MatchData,
  AD_PERIODS,
} from '@/lib/api';
import { useRoleGuard } from '@/lib/auth';
import { useQuery, ensureQuery } from '@/lib/query';
import { useViewState } from '@/lib/view-state';
import { BidFeeSummary } from '@/components/bid-fee-summary';
import { useDebounced } from '@/lib/use-debounced';
import { wizard, setWizard, PERIOD_LABEL, type BasketItem } from '@/lib/ad-wizard';

const PERIODS: BidPeriod[] = AD_PERIODS;   // images only: before the match, either half, half-time, full-time
const kes = (n: number) => `KES ${n.toLocaleString()}`;
const inputCls =
  'h-11 w-full px-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[14px] text-[color:var(--text)] outline-none focus:border-green-500/50 focus-visible:ring-2 focus-visible:ring-green-500/25';

const fmtDate = (m: MatchData) => {
  const d = m.date ? new Date(`${m.date.split('T')[0]}T${m.time || '00:00'}`) : null;
  return d && !isNaN(+d) ? d.toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '';
};

/** Step 3 (bid) — pick matches and slots, type what you'll pay. */
export default function NewAdBid() {
  useRoleGuard([ROLES.ADVERTISER, ROLES.SUPERADMIN, ROLES.ADMIN_FINANCE, ROLES.ADMIN]);
  const s = wizard.use(st => st);

  // Filters are remembered between visits.
  const [dateFilter, setDateFilter] = useViewState('bid:date', '');
  const [stadiumFilter, setStadiumFilter] = useViewState('bid:stadium', '');
  const [clubFilter, setClubFilter] = useViewState('bid:club', '');
  const stadium = useDebounced(stadiumFilter, 300);

  const clubsQ = useQuery('clubs:all', getClubs, { staleTime: 10 * 60_000 });
  const clubs: Club[] = clubsQ.data ?? [];

  const eligibleKey = `bid:eligible:${dateFilter}|${stadium.trim().toLowerCase()}|${clubFilter}`;
  const eligibleQ = useQuery(eligibleKey, () => getBidEligibleMatches({
    date: dateFilter || undefined, stadium: stadium.trim() || undefined, club_id: clubFilter || undefined,
  }), { staleTime: 30_000, keepPrevious: true });
  const matches: MatchData[] = eligibleQ.data ?? [];

  const pricesQ = useQuery('bid:base-prices', async () => {
    // Every period has its own starting price; in-match periods start higher because they repeat through the half.
    const prices = await Promise.all(AD_PERIODS.map(p => getBidBasePrice(p)));
    return Object.fromEntries(AD_PERIODS.map((p, i) => [p, prices[i]])) as Record<BidPeriod, number>;
  }, { staleTime: 10 * 60_000 });
  const base: Record<BidPeriod, number> = pricesQ.data ?? { before_match: 0, first_half: 0, halftime: 0, second_half: 0, fulltime: 0 };

  // Live price-to-beat for what's on screen.
  const [status, setStatus] = useState<Record<string, BidAuctionStatus>>({});
  useEffect(() => {
    let cancelled = false;
    matches.forEach(m => PERIODS.forEach(async p => {
      try {
        const st = await ensureQuery(`bid:status:${m.id}:${p}`, () => getBidAuctionStatus(m.id, p), 15_000);
        if (!cancelled) setStatus(prev => ({ ...prev, [`${m.id}:${p}`]: st }));
      } catch { /* the minimum falls back to the base price */ }
    }));
    return () => { cancelled = true; };
  }, [matches]);

  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const minimum = (matchId: string, p: BidPeriod) => status[`${matchId}:${p}`]?.minimum_next_bid ?? base[p];

  const add = (m: MatchData, p: BidPeriod) => {
    const key = `${m.id}:${p}`;
    const st = status[key];
    const fail = (msg: string) => { setErrors(e => ({ ...e, [key]: msg })); return; };
    if (st?.bidding_closed) return fail('Bidding has closed for this slot.');
    const amount = Number(amounts[key]);
    const min = minimum(m.id, p);
    if (!amount || amount < min) {
      return fail(st && st.current_highest > 0 ? `To lead, bid at least ${kes(min)}.` : `The minimum bid is ${kes(min)}.`);
    }
    setErrors(e => { const { [key]: _x, ...rest } = e; return rest; });
    const item: BasketItem = {
      key, match_id: m.id, period: p, amount,
      label: `${m.homeTeam?.name ?? m.home_club?.name ?? '—'} vs ${m.awayTeam?.name ?? m.away_club?.name ?? '—'}`, date: m.date ?? null,
    };
    setWizard({ basket: [...s.basket, item] });
    setAmounts(a => ({ ...a, [key]: '' }));
  };
  const remove = (key: string) => setWizard({ basket: s.basket.filter(b => b.key !== key) });

  const total = useMemo(() => s.basket.reduce((sum, b) => sum + b.amount, 0), [s.basket]);
  const ready = s.basket.length > 0;

  const basketCard = (
    <aside className="broadcast-card rounded-xl p-4 flex flex-col gap-3 lg:sticky lg:top-4" aria-label="Your bids">
      <div className="flex items-baseline justify-between">
        <h2 className="text-[14px] font-semibold text-[color:var(--text)] m-0">Your bids</h2>
        <span className="text-[12px] text-[color:var(--muted)]">{s.basket.length} {s.basket.length === 1 ? 'slot' : 'slots'}</span>
      </div>
      {s.basket.length === 0 ? (
        <p className="text-[13px] text-[color:var(--muted)] m-0">Bids you add appear here.</p>
      ) : (
        <ul className="flex flex-col gap-2 m-0 p-0 list-none">
          {s.basket.map(b => (
            <li key={b.key} className="flex items-center gap-2 text-[13px]">
              <div className="flex-1 min-w-0">
                <div className="text-[color:var(--text)] truncate">{b.label}</div>
                <div className="text-[12px] text-[color:var(--muted)]">{PERIOD_LABEL[b.period]} · {kes(b.amount)}</div>
              </div>
              <button type="button" onClick={() => remove(b.key)} aria-label={`Remove bid for ${b.label}, ${PERIOD_LABEL[b.period]}`}
                className="w-11 h-11 sm:w-8 sm:h-8 grid place-items-center rounded-lg border-none bg-transparent cursor-pointer hover:bg-[color:var(--surface2)]">
                <Icon name="close" size={15} />
              </button>
            </li>
          ))}
        </ul>
      )}
      <BidFeeSummary amounts={s.basket.map(b => b.amount)} />
    </aside>
  );

  return (
    <WizardShell step="slots" wide title="Place your bids" subtitle="Choose a match and slot, type what you’re willing to pay, then add it."
      back={{ href: STEP_HREF.type }}
      next={<NextBtn href={STEP_HREF.review} disabled={!ready}>Next: review <span aria-hidden="true">→</span></NextBtn>}
      hint={!ready ? 'Add at least one bid to continue.' : undefined}>

      <div className="grid gap-5 lg:grid-cols-[1fr_340px] items-start">
        <div className="flex flex-col gap-4 min-w-0">
          {/* Filters */}
          <section className="broadcast-card rounded-xl p-4 grid gap-3 sm:grid-cols-3" aria-label="Filter matches">
            <label className="flex flex-col gap-1"><span className="text-[12px] font-medium text-[color:var(--text2)]">Date</span>
              <input type="date" className={inputCls} value={dateFilter} onChange={e => setDateFilter(e.target.value)} /></label>
            <label className="flex flex-col gap-1"><span className="text-[12px] font-medium text-[color:var(--text2)]">Stadium</span>
              <input className={inputCls} value={stadiumFilter} placeholder="Any stadium" onChange={e => setStadiumFilter(e.target.value)} /></label>
            <label className="flex flex-col gap-1"><span className="text-[12px] font-medium text-[color:var(--text2)]">Club</span>
              <select className={inputCls} value={clubFilter} onChange={e => setClubFilter(e.target.value)}>
                <option value="">Any club</option>
                {clubs.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select></label>
          </section>

          {s.basket.length > 0 && <div className="lg:hidden">{basketCard}</div>}

          {/* Matches */}
          {eligibleQ.isLoading ? (
            <div className="flex flex-col gap-3" aria-busy="true">{[0, 1, 2].map(i => <div key={i} className="h-44 rounded-xl bg-[color:var(--surface2)] animate-pulse" />)}</div>
          ) : eligibleQ.error && matches.length === 0 ? (
            <div className="broadcast-card rounded-xl p-6 text-center flex flex-col items-center gap-3">
              <p className="text-[14px] text-[color:var(--text)] m-0">We couldn’t load matches.</p>
              <Btn variant="outline" loading={eligibleQ.isFetching} icon={<Icon name="refresh" size={14} />} onClick={eligibleQ.refetch}>Try again</Btn>
            </div>
          ) : matches.length === 0 ? (
            <div className="broadcast-card rounded-xl p-8 text-center text-[14px] text-[color:var(--muted)]">
              No matches are open for bidding{dateFilter || stadium || clubFilter ? ' with these filters' : ' right now'}.
            </div>
          ) : (
            <ul className={`flex flex-col gap-3 m-0 p-0 list-none transition-opacity ${eligibleQ.isFetching ? 'opacity-70' : ''}`} aria-busy={eligibleQ.isFetching}>
              {matches.map(m => (
                <li key={m.id} className="broadcast-card rounded-xl p-4 flex flex-col gap-3">
                  <div>
                    <h3 className="text-[15px] font-semibold text-[color:var(--text)] m-0">{m.homeTeam?.name ?? m.home_club?.name ?? '—'} vs {m.awayTeam?.name ?? m.away_club?.name ?? '—'}</h3>
                    <p className="text-[12px] text-[color:var(--muted)] m-0 mt-0.5">{[fmtDate(m), m.stadium, m.league?.name].filter(Boolean).join(' · ')}</p>
                  </div>
                  <ul className="flex flex-col divide-y divide-[color:var(--border)] m-0 p-0 list-none">
                    {PERIODS.map(p => {
                      const key = `${m.id}:${p}`;
                      const st = status[key];
                      const min = minimum(m.id, p);
                      const added = s.basket.find(b => b.key === key);
                      return (
                        <li key={p} className="py-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-4">
                          <div className="sm:flex-1 min-w-0">
                            <div className="text-[14px] font-medium text-[color:var(--text)]">{PERIOD_LABEL[p]}</div>
                            <div className="text-[12px] text-[color:var(--muted)]">
                              {st?.bidding_closed ? 'Bidding closed'
                                : st && st.current_highest > 0 ? `Top bid ${kes(st.current_highest)} · beat it with ${kes(min)}`
                                : `No bids yet · from ${kes(min)}`}
                            </div>
                            {st && !st.bidding_closed && st.slots_total != null && (
                              <div className="text-[12px] mt-0.5">
                                <span className={`inline-block rounded-md border px-1.5 py-0.5 font-medium text-[color:var(--text)] ${st.slots_total - (st.bids_count ?? 0) > 0 ? 'border-green-500/40 bg-green-500/10' : 'border-amber-500/40 bg-amber-500/10'}`}>
                                  {st.slots_total - (st.bids_count ?? 0) > 0
                                    ? `${st.slots_total - (st.bids_count ?? 0)} of ${st.slots_total} places open`
                                    : `All ${st.slots_total} places taken — outbid one to get in`}
                                </span>
                              </div>
                            )}
                          </div>
                          {/* Fixed-width controls column: the message sits under the field, so it never reflows the row. */}
                          <div className="flex flex-col gap-1.5 sm:w-[260px] sm:shrink-0">
                            {added ? (
                              <div className="flex items-center gap-2 min-h-11">
                                <span className="text-[13px] font-medium text-[color:var(--text)]">Added · {kes(added.amount)}</span>
                                <Btn variant="ghost" size="sm" className="!h-11 sm:!h-8" onClick={() => remove(key)}>Remove</Btn>
                              </div>
                            ) : (
                              <>
                                <div className="flex items-center gap-2">
                                  <input inputMode="numeric" aria-label={`Your bid for ${PERIOD_LABEL[p]}`} aria-invalid={!!errors[key]}
                                    aria-describedby={errors[key] ? `err-${key}` : undefined}
                                    disabled={st?.bidding_closed} placeholder={`${min.toLocaleString()}+`}
                                    value={amounts[key] ?? ''} onChange={e => setAmounts(a => ({ ...a, [key]: e.target.value.replace(/\D/g, '') }))}
                                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(m, p); } }}
                                    className={`${inputCls} min-w-0 flex-1`} />
                                  <Btn size="md" className="!h-11 shrink-0" disabled={st?.bidding_closed} onClick={() => add(m, p)}>Add bid</Btn>
                                </div>
                                {errors[key] && <p id={`err-${key}`} role="alert" className="text-[12px] leading-snug text-[color:var(--red)] m-0">{errors[key]}</p>}
                              </>
                            )}
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="hidden lg:block">{basketCard}</div>
      </div>
    </WizardShell>
  );
}
