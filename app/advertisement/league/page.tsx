'use client';

import Link from 'next/link';
import { PageShell, EmptyState, LinkBtn, Icon, Btn } from '@/components/ui';
import { Stat } from '@/components/stats-ui';
import { ROLES, fmtMoney } from '@/lib/api/core';
import { getLeagueCampaigns } from '@/lib/api/league';
import { useQuery } from '@/lib/query';
import { useRoleGuard } from '@/lib/auth';
import { PERIOD_LABEL } from '@/lib/ad-wizard';

const STATUS: Record<string, { label: string; cls: string }> = {
  bidding:   { label: 'Bidding open',      cls: 'bg-amber-500/12 border-amber-500/40' },
  running:   { label: 'Season in progress', cls: 'bg-green-500/12 border-green-500/40' },
  completed: { label: 'Season complete',   cls: 'bg-[color:var(--surface3)] border-[color:var(--border)]' },
};

/** League-sponsored campaigns: season-long, confined to a league. Not the same as general campaigns. */
export default function LeagueCampaigns() {
  useRoleGuard([ROLES.ADVERTISER, ROLES.SUPERADMIN, ROLES.ADMIN_FINANCE, ROLES.ADMIN]);
  const q = useQuery('league-campaigns', getLeagueCampaigns, { staleTime: 30_000 });
  const rows = q.data ?? [];

  return (
    <PageShell title="League campaigns">
      <div className="fluid-pad flex flex-col gap-4 pb-10">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <p className="text-[13px] text-[color:var(--muted)] mt-0.5 mb-0 max-w-xl">
              A league sponsorship belongs to one league and plays in every match of its season until the league is complete. General campaigns, by contrast, can run in any league and stop after the number of matches you chose.
            </p>
          </div>
          <LinkBtn href="/advertisement/new" className="!h-11 sm:!h-9" icon={<Icon name="add-circle" size={15} />}>Sponsor a league</LinkBtn>
        </div>

        {q.isLoading ? (
          <div className="flex flex-col gap-3" aria-busy="true">{[0, 1].map(i => <div key={i} className="h-36 rounded-xl bg-[color:var(--surface2)] animate-pulse" />)}</div>
        ) : q.error ? (
          <div className="flex flex-col items-center gap-3">
            <EmptyState icon="error" title="We couldn’t load your league campaigns" subtitle={q.error.message} />
            <Btn onClick={() => q.refetch()} icon={<Icon name="refresh" size={14} />}>Try again</Btn>
          </div>
        ) : rows.length === 0 ? (
          <EmptyState icon="advertisement" title="No league campaigns yet" subtitle="Sponsor a league to run your ad through a whole season." />
        ) : (
          <ul className="flex flex-col gap-3 m-0 p-0 list-none">
            {rows.map(({ campaign: c, summary: s }) => {
              const st = STATUS[c.status] ?? STATUS.running;
              return (
                <li key={c.id}>
                  <Link href={`/advertisement/league/${c.id}`} className="broadcast-card rounded-xl p-4 flex flex-col gap-3 no-underline">
                    <div className="flex items-start justify-between gap-3 flex-wrap">
                      <div className="min-w-0">
                        <h2 className="text-[15px] font-semibold text-[color:var(--text)] m-0 truncate">{c.title}</h2>
                        <p className="text-[12px] text-[color:var(--muted)] m-0 mt-0.5">
                          {c.leagues.join(', ') || 'League'} · {c.periods.map(p => PERIOD_LABEL[p]).join(', ')}
                        </p>
                      </div>
                      <span className={`text-[11px] font-semibold rounded-md border px-2 py-0.5 text-[color:var(--text)] ${st.cls}`}>{st.label}</span>
                    </div>

                    <div>
                      <div className="flex justify-between text-[12px] text-[color:var(--muted)] mb-1">
                        <span>Season progress</span><span>{s.matches_played} of {s.matches_total} matches played</span>
                      </div>
                      <div className="h-2 rounded-full bg-[color:var(--surface3)] overflow-hidden" role="progressbar" aria-valuenow={s.season_progress} aria-valuemin={0} aria-valuemax={100} aria-label="Season progress">
                        <div className="h-full bg-[color:var(--green)]" style={{ width: `${s.season_progress}%` }} />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                      <Stat label="Impressions" value={s.impressions.toLocaleString()} />
                      <Stat label="Audience reached" value={s.views.toLocaleString()} />
                      <Stat label="Matches reached" value={`${s.matches_reached}`} sub={`of ${s.matches_total}`} />
                      <Stat label="Invested" value={fmtMoney(s.spend)} />
                    </div>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </PageShell>
  );
}
