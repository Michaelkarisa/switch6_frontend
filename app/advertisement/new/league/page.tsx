'use client';

import { BidFeeSummary } from '@/components/bid-fee-summary';

import { useEffect, useMemo, useState } from 'react';
import { WizardShell, NextBtn, STEP_HREF } from '@/components/ad-wizard-ui';
import { Icon, Btn } from '@/components/ui';
import { ROLES, getLeagueBidLeagues, getLeagueAuctionStatus, fmtMoney, type BidPeriod, type LeagueAuctionStatus, type LeagueBidLeague, AD_PERIODS } from '@/lib/api';
import { useRoleGuard } from '@/lib/auth';
import { useQuery, ensureQuery } from '@/lib/query';
import { useDebounced } from '@/lib/use-debounced';
import { wizard, setWizard, PERIOD_LABEL } from '@/lib/ad-wizard';

const PERIODS: BidPeriod[] = AD_PERIODS;   // images only: before the match, either half, half-time, full-time
const inputCls = 'h-11 w-full px-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[14px] text-[color:var(--text)] outline-none focus:border-green-500/50 focus-visible:ring-2 focus-visible:ring-green-500/25';

/** Step 3 (league) — bid for sponsor slots across every match of a league. Minimum KES 50,000 per slot. */
export default function NewAdLeague() {
  useRoleGuard([ROLES.ADVERTISER]);
  const s = wizard.use(st => st);
  const [q, setQ] = useState('');
  const search = useDebounced(q, 300);
  const leaguesQ = useQuery(`league-bids:leagues:${search}`, () => getLeagueBidLeagues(search.trim() || undefined), { staleTime: 30_000, keepPrevious: true });
  const leagues: LeagueBidLeague[] = leaguesQ.data ?? [];

  const [status, setStatus] = useState<Record<string, LeagueAuctionStatus>>({});
  useEffect(() => {
    let cancelled = false;
    leagues.forEach(l => PERIODS.forEach(async p => {
      try {
        const st = await ensureQuery(`league-bids:status:${l.id}:${p}`, () => getLeagueAuctionStatus(l.id, p), 15_000);
        if (!cancelled) setStatus(prev => ({ ...prev, [`${l.id}:${p}`]: st }));
      } catch { /* falls back to the base price */ }
    }));
    return () => { cancelled = true; };
  }, [leagues]);

  const [amounts, setAmounts] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const BASE = 50000;
  const minimum = (id: string, p: BidPeriod) => status[`${id}:${p}`]?.minimum_next_bid ?? BASE;

  const add = (l: LeagueBidLeague, p: BidPeriod) => {
    const key = `${l.id}:${p}`;
    const st = status[key];
    const fail = (msg: string) => setErrors(e => ({ ...e, [key]: msg }));
    if (st?.bidding_closed) return fail('Bidding has closed for this slot.');
    const amount = Number(amounts[key]);
    const min = minimum(l.id, p);
    if (!amount || amount < min) return fail(st && st.current_highest > 0 ? `To lead, bid at least ${fmtMoney(min)}.` : `The minimum bid is ${fmtMoney(min)}.`);
    setErrors(e => { const { [key]: _x, ...rest } = e; return rest; });
    setWizard({ leagueBasket: [...s.leagueBasket, { key, league_id: l.id, period: p, amount, label: l.name }] });
    setAmounts(a => ({ ...a, [key]: '' }));
  };
  const remove = (key: string) => setWizard({ leagueBasket: s.leagueBasket.filter(b => b.key !== key) });
  const total = useMemo(() => s.leagueBasket.reduce((sum, b) => sum + b.amount, 0), [s.leagueBasket]);

  return (
    <WizardShell step="slots" wide title="Sponsor a league" subtitle="Your ad plays in every match of the league. Bids start at KES 50,000 per slot."
      back={{ href: STEP_HREF.type }}
      next={<NextBtn href={STEP_HREF.review} disabled={s.leagueBasket.length === 0}>Next: review <span aria-hidden="true">→</span></NextBtn>}
      hint={s.leagueBasket.length === 0 ? 'Add at least one bid to continue.' : undefined}>

      <div className="grid gap-5 lg:grid-cols-[1fr_320px] items-start">
        <div className="flex flex-col gap-4 min-w-0">
          <label className="flex flex-col gap-1">
            <span className="text-[12px] font-medium text-[color:var(--text2)]">Find a league</span>
            <input className={inputCls} value={q} placeholder="Search leagues" onChange={e => setQ(e.target.value)} />
          </label>

          {leaguesQ.isLoading ? (
            <div className="flex flex-col gap-3" aria-busy="true">{[0, 1].map(i => <div key={i} className="h-40 rounded-xl bg-[color:var(--surface2)] animate-pulse" />)}</div>
          ) : leagues.length === 0 ? (
            <div className="broadcast-card rounded-xl p-8 text-center text-[14px] text-[color:var(--muted)]">No leagues with upcoming matches{search ? ' match that search' : ''}.</div>
          ) : (
            <ul className="flex flex-col gap-3 m-0 p-0 list-none">
              {leagues.map(l => (
                <li key={l.id} className="broadcast-card rounded-xl p-4 flex flex-col gap-3">
                  <div>
                    <h3 className="text-[15px] font-semibold text-[color:var(--text)] m-0">{l.name}</h3>
                    <p className="text-[12px] text-[color:var(--muted)] m-0 mt-0.5">{l.upcoming_matches_count} upcoming {l.upcoming_matches_count === 1 ? 'match' : 'matches'}</p>
                  </div>
                  <ul className="flex flex-col divide-y divide-[color:var(--border)] m-0 p-0 list-none">
                    {PERIODS.map(p => {
                      const key = `${l.id}:${p}`;
                      const st = status[key];
                      const min = minimum(l.id, p);
                      const added = s.leagueBasket.find(b => b.key === key);
                      const open = st ? st.slots_total - st.bids_count : null;
                      return (
                        <li key={p} className="py-3 flex flex-col gap-2 sm:flex-row sm:items-start sm:gap-4">
                          <div className="sm:flex-1 min-w-0">
                            <div className="text-[14px] font-medium text-[color:var(--text)]">{PERIOD_LABEL[p]}</div>
                            <div className="text-[12px] text-[color:var(--muted)]">
                              {st?.bidding_closed ? 'Bidding closed'
                                : st && st.current_highest > 0 ? `Top bid ${fmtMoney(st.current_highest)} · beat it with ${fmtMoney(min)}`
                                : `No bids yet · from ${fmtMoney(min)}`}
                            </div>
                            {st && !st.bidding_closed && open !== null && (
                              <div className="text-[12px] mt-0.5 text-[color:var(--text)]">{open > 0 ? `${open} of ${st.slots_total} sponsor places open` : `All ${st.slots_total} places taken — outbid one to get in`}</div>
                            )}
                          </div>
                          <div className="flex flex-col gap-1.5 sm:w-[260px] sm:shrink-0">
                            {added ? (
                              <div className="flex items-center gap-2 min-h-11">
                                <span className="text-[13px] font-medium text-[color:var(--text)]">Added · {fmtMoney(added.amount)}</span>
                                <Btn variant="ghost" size="sm" className="!h-11 sm:!h-8" onClick={() => remove(key)}>Remove</Btn>
                              </div>
                            ) : (
                              <>
                                <div className="flex items-center gap-2">
                                  <input inputMode="numeric" aria-label={`Your bid for ${PERIOD_LABEL[p]} in ${l.name}`} aria-invalid={!!errors[key]}
                                    aria-describedby={errors[key] ? `err-${key}` : undefined} disabled={st?.bidding_closed}
                                    placeholder={`${min.toLocaleString()}+`} value={amounts[key] ?? ''}
                                    onChange={e => setAmounts(a => ({ ...a, [key]: e.target.value.replace(/\D/g, '') }))}
                                    onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); add(l, p); } }}
                                    className={`${inputCls} min-w-0 flex-1`} />
                                  <Btn size="md" className="!h-11 shrink-0" disabled={st?.bidding_closed} onClick={() => add(l, p)}>Add bid</Btn>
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

        <aside className="broadcast-card rounded-xl p-4 flex flex-col gap-3 lg:sticky lg:top-4" aria-label="Your league bids">
          <div className="flex items-baseline justify-between">
            <h2 className="text-[14px] font-semibold text-[color:var(--text)] m-0">Your bids</h2>
            <span className="text-[12px] text-[color:var(--muted)]">{s.leagueBasket.length} {s.leagueBasket.length === 1 ? 'slot' : 'slots'}</span>
          </div>
          {s.leagueBasket.length === 0 ? <p className="text-[13px] text-[color:var(--muted)] m-0">Bids you add appear here.</p> : (
            <ul className="flex flex-col gap-2 m-0 p-0 list-none">
              {s.leagueBasket.map(b => (
                <li key={b.key} className="flex items-center gap-2 text-[13px]">
                  <div className="flex-1 min-w-0">
                    <div className="text-[color:var(--text)] truncate">{b.label}</div>
                    <div className="text-[12px] text-[color:var(--muted)]">{PERIOD_LABEL[b.period]} · {fmtMoney(b.amount)}</div>
                  </div>
                  <button type="button" onClick={() => remove(b.key)} aria-label={`Remove bid for ${b.label}, ${PERIOD_LABEL[b.period]}`}
                    className="w-11 h-11 sm:w-8 sm:h-8 grid place-items-center rounded-lg border-none bg-transparent cursor-pointer hover:bg-[color:var(--surface2)]"><Icon name="close" size={15} /></button>
                </li>
              ))}
            </ul>
          )}
          <BidFeeSummary amounts={s.leagueBasket.map(b => b.amount)} />
        </aside>
      </div>
    </WizardShell>
  );
}
