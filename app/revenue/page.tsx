'use client';

import { useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { PageShell, SectionHeader, EmptyState, Icon } from '@/components/ui';
import { useRoleGuard } from '@/lib/auth';
import { usePaged } from '@/lib/use-paged';
import { PayoutStatusBar } from '@/components/payout-status';
import { PagedFooter } from '@/components/pagination';
import {
  UserPrefs, getRevenueSummary,
  type MatchRevenueRow, ROLES,
} from '@/lib/api';
import { useQuery, qk } from '@/lib/query';

const PERIOD_LABEL: Record<string, string> = {
  before_match: 'Before match',
  halftime:     'Half-time',
  fulltime:     'Full-time',
  first_half:   'First half',
  second_half:  'Second half',
  general:      'General campaigns',
};

const fmtKes = (n: number) => `KES ${n.toLocaleString()}`;

export default function RevenuePage() {
  useRoleGuard([ROLES.BROADCASTER, ROLES.SUPERADMIN, ROLES.ADMIN_CONTENT, ROLES.ADMIN]);
  const router = useRouter();

  // Cached + shared with the dashboard: opening this page after the dashboard makes no request.
  const uid = typeof window === 'undefined' ? null : UserPrefs.get()?.id ?? null;
  const q = useQuery(uid ? qk.revenue() : null, getRevenueSummary, { staleTime: 120_000 });
  const summary = q.data ?? null;
  const loading = !uid || q.isLoading;

  useEffect(() => { if (!UserPrefs.get()) router.replace('/login'); }, [router]);

  // Group revenue rows by match so each match shows its before/half/full breakdown together.
  const byMatch = useMemo(() => {
    const groups = new Map<string, MatchRevenueRow[]>();
    (summary?.matches ?? []).forEach(row => {
      const list = groups.get(row.match_id) ?? [];
      list.push(row);
      groups.set(row.match_id, list);
    });
    return Array.from(groups.entries());
  }, [summary]);

  const withheldTotal = summary?.total_withheld ?? 0;
  // The platform's own share: what is neither yours nor withheld.
  const platformTotal = (summary?.total_gross ?? 0) - (summary?.total_earned ?? 0) - withheldTotal;

  const pagedMatches = usePaged(byMatch, 'revenue:matches', 8);

  return (
    <PageShell title="Revenue">
      <div className="fluid-pad flex w-full flex-col gap-4 pb-10">
        <div>
          <div className="text-[11px] font-medium uppercase tracking-[.04em] text-[color:var(--muted)]">Ad revenue share</div>
          <p className="mt-2 text-[13px] text-[color:var(--muted)]">
            How your matches are performing in match bid and general campaign revenue, and what you can expect to be paid.
          </p>
        </div>

        {!loading && summary && !summary.enabled && (
          <div className="rounded-lg border border-[color:var(--gold)]/30 bg-[color:var(--gold)]/10 px-4 py-3 text-[13px] text-[color:var(--text)]">
            Revenue sharing isn't switched on for your account yet. Figures below will start counting once it is.
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {[0, 1, 2].map(i => (
              <div key={i} className="broadcast-card h-24 animate-pulse rounded-lg" />
            ))}
          </div>
        ) : (
          <>
            {/* KPI cards */}
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
              <div className="flex flex-col gap-3 rounded-lg p-3.5 broadcast-card sm:p-5">
                <div className="flex items-center justify-between">
                  <div className="grid h-9 w-9 place-items-center rounded-lg" style={{ background: 'var(--blue)20', color: 'var(--blue)' }}>
                    <Icon name="chart" size={17} />
                  </div>
                  <span className="text-[11px] font-medium uppercase tracking-wide text-[color:var(--muted)]">Total</span>
                </div>
                <div>
                  <div className="font-mono text-[26px] font-semibold leading-none tracking-[-0.04em] text-[color:var(--text)] sm:text-[32px]">
                    {fmtKes(summary?.total_gross ?? 0)}
                  </div>
                  <div className="mt-1 text-xs text-[color:var(--muted)]">Gross ad revenue across your matches</div>
                </div>
              </div>

              <div className="flex flex-col gap-3 rounded-lg p-3.5 broadcast-card sm:p-5">
                <div className="flex items-center justify-between">
                  <div className="grid h-9 w-9 place-items-center rounded-lg" style={{ background: 'var(--green)20', color: 'var(--green)' }}>
                    <Icon name="payment" size={17} />
                  </div>
                  <span className="text-[11px] font-medium uppercase tracking-wide text-[color:var(--muted)]">Yours</span>
                </div>
                <div>
                  <div className="font-mono text-[26px] font-semibold leading-none tracking-[-0.04em] text-[color:var(--green)] sm:text-[32px]">
                    {fmtKes(summary?.total_earned ?? 0)}
                  </div>
                  <div className="mt-1 text-xs text-[color:var(--muted)]">What you're expected to be paid</div>
                  {withheldTotal > 0 && <div className="mt-1 text-xs text-[color:var(--red)]">{fmtKes(withheldTotal)} withheld</div>}
                </div>
              </div>

              <div className="flex flex-col gap-3 rounded-lg p-3.5 broadcast-card sm:p-5">
                <div className="flex items-center justify-between">
                  <div className="grid h-9 w-9 place-items-center rounded-lg" style={{ background: 'var(--muted)20', color: 'var(--muted)' }}>
                    <Icon name="chart" size={17} />
                  </div>
                  <span className="text-[11px] font-medium uppercase tracking-wide text-[color:var(--muted)]">Platform</span>
                </div>
                <div>
                  <div className="font-mono text-[26px] font-semibold leading-none tracking-[-0.04em] text-[color:var(--text)] sm:text-[32px]">
                    {fmtKes(platformTotal)}
                  </div>
                  <div className="mt-1 text-xs text-[color:var(--muted)]">Platform's share of the same revenue</div>
                </div>
              </div>
            </div>

            {!!summary?.leagues?.length && (
              <div className="flex flex-col gap-2">
                <SectionHeader title="League sponsorship" subtitle="League bids, less the 10% platform share. Paid to you as league owner." />
                {summary.leagues.map(l => (
                  <div key={l.id} className="broadcast-card rounded-lg p-4">
                    <div className="flex justify-between gap-2 text-[14px] font-semibold text-[color:var(--text)]">
                      <span>{l.league?.name}</span><span className="font-mono text-[color:var(--green)]">{fmtKes(l.owner_amount)}</span>
                    </div>
                    <div className="text-[11px] text-[color:var(--muted)]">of {fmtKes(l.gross_amount)} in league bids</div>
                    <PayoutStatusBar kind="league" id={l.league_id} payout={l} />
                  </div>
                ))}
              </div>
            )}

            {byMatch.length === 0 ? (
              <EmptyState
                icon="chart"
                title="No ad revenue yet"
                subtitle="Once advertisers win bid slots on your matches, the revenue split shows up here."
              />
            ) : (
              <div className="flex flex-col gap-2">
                <SectionHeader title="By match" subtitle="Match bids by ad period, plus general campaigns" />
                {pagedMatches.rows.map(([matchId, rows]) => {
                  const match = rows[0].match;
                  const matchGross = rows.reduce((s, r) => s + r.gross_amount, 0);
                  const matchEarned = rows.reduce((s, r) => s + r.broadcaster_amount, 0);
                  const matchWithheld = rows.reduce((s, r) => s + (r.withheld_amount ?? 0), 0);
                  const withheldWhy = rows.find(r => r.withheld_reason)?.withheld_reason ?? null;
                  return (
                    <div key={matchId} className="broadcast-card rounded-lg p-4">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="text-[14px] font-semibold text-[color:var(--text)]">
                            {match?.homeTeam?.name ?? match?.home_club?.name ?? '—'} <span className="text-[color:var(--muted)]">vs</span> {match?.awayTeam?.name ?? match?.away_club?.name ?? '—'}
                          </div>
                          <div className="mt-0.5 text-xs text-[color:var(--muted)]">{match?.date}{match?.stadium ? ` · ${match.stadium}` : ''}</div>
                        </div>
                        <div className="text-right shrink-0">
                          <div className="font-mono text-[15px] font-semibold text-[color:var(--green)]">{fmtKes(matchEarned)}</div>
                          <div className="text-[11px] text-[color:var(--muted)]">of {fmtKes(matchGross)} total</div>
                          {matchWithheld > 0 && <div className="text-[11px] text-[color:var(--red)]">{fmtKes(matchWithheld)} withheld</div>}
                        </div>
                      </div>

                      {matchWithheld > 0 && (
                        <p className="mt-2 mb-0 text-[12px] text-[color:var(--red)]">
                          {withheldWhy && withheldWhy !== 'Flagged for misconduct'
                            ? <>Ad revenue is switched off for this match: {withheldWhy}.</>
                            : <>This match was flagged for misconduct, so it earns no ad revenue.</>}{' '}
                          The {fmtKes(matchWithheld)} you would have earned is withheld. Ask support if you think this is a mistake.
                        </p>
                      )}

                      <PayoutStatusBar kind="match" id={matchId} payout={rows[0]} />

                      <div className="mt-3 grid gap-2 sm:grid-cols-3">
                        {rows.map(row => (
                          <div key={row.id} className="rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] p-2.5">
                            <div className="text-[11px] font-semibold uppercase tracking-[.04em] text-[color:var(--muted)]">
                              {PERIOD_LABEL[row.period] ?? row.period}
                            </div>
                            <div className="mt-1 font-mono text-[15px] font-semibold text-[color:var(--text)]">{fmtKes(row.broadcaster_amount)}</div>
                            <div className="mt-0.5 text-[11px] text-[color:var(--muted)]">
                              {row.share_percent}% of {fmtKes(row.gross_amount)}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
                <div className="rounded-lg overflow-hidden"><PagedFooter paged={pagedMatches} noun="matches" /></div>
              </div>
            )}
          </>
        )}
      </div>
    </PageShell>
  );
}
