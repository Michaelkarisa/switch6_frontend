'use client';

import { useState } from 'react';
import { WizardShell, ChoiceCard, NextBtn, STEP_HREF } from '@/components/ad-wizard-ui';
import { Btn } from '@/components/ui';
import { ROLES, isBroadcaster, getSelfAdUsage, getAdvertiserProfile, applyForLeagueSponsor, fmtMoney } from '@/lib/api';
import { useRoleGuard } from '@/lib/auth';
import { useQuery } from '@/lib/query';
import { wizard, setWizard, type AdType } from '@/lib/ad-wizard';

/** Step 2 — how will this ad run? Broadcasters promote on their own matches; advertisers buy slots, bid, or sponsor a league. */
export default function NewAdType() {
  useRoleGuard([ROLES.ADVERTISER, ROLES.BROADCASTER, ROLES.SUPERADMIN, ROLES.ADMIN_FINANCE, ROLES.ADMIN]);
  const s = wizard.use(st => st);
  const broadcaster = typeof window !== 'undefined' && isBroadcaster();

  const usageQ   = useQuery('ads:self-usage', getSelfAdUsage, { staleTime: 30_000, enabled: broadcaster });
  const profileQ = useQuery('advertiser:profile', getAdvertiserProfile, { staleTime: 30_000, enabled: !broadcaster });
  const usage = usageQ.data;
  const profile = profileQ.data;
  const [applying, setApplying] = useState(false);
  const [applyMsg, setApplyMsg] = useState('');

  const choose = (type: AdType) => setWizard({ type });
  const nextHref = s.type === 'bid' ? STEP_HREF.bid : s.type === 'league' ? STEP_HREF.league : s.type === 'self' ? STEP_HREF.self : STEP_HREF.general;

  // Broadcasters: one choice, "my matches". It needs the Pro plan unless it's a donation banner (own designer).
  if (broadcaster) {
    const allowed = usage?.ads_enabled ?? false;
    return (
      <WizardShell step="type" title="Promote on your matches" subtitle="Your ad plays only on matches you created. Other broadcasters’ matches are off limits."
        back={{ href: STEP_HREF.creative }}
        next={<NextBtn href={STEP_HREF.self} disabled={!allowed} >Next: when it plays <span aria-hidden="true">→</span></NextBtn>}
        hint={!allowed && usage ? 'Your plan doesn’t include self-sponsorship ads.' : undefined}>
        <div role="radiogroup" aria-label="Campaign type" className="flex flex-col gap-3">
          <ChoiceCard selected={allowed && s.type === 'self'} disabled={!allowed} onSelect={() => choose('self')}
            title="Show on my matches" badge={usage ? `${usage.free_remaining} free left this month` : 'Pro plan'}
            description={`Before the match, at half-time or at full-time. The first ${usage?.free_limit ?? 10} ads each month are free, then ${fmtMoney(usage?.extra_price ?? 50)} per ad. Nobody else can bid on or buy your matches through this ad.`}>
            {usage && !allowed && (
              <p className="text-[12px] text-[color:var(--muted)] mt-2 mb-0">
                Self ads need the Pro plan. On Standard you can still post donation banners. <a className="text-[color:var(--green)] underline" href="/payment">See plans</a> · <a className="text-[color:var(--green)] underline" href="/advertisement/new/banner">Make a donation banner</a>
              </p>
            )}
          </ChoiceCard>
        </div>
      </WizardShell>
    );
  }

  const imageOnly = s.mediaType === 'video';
  const bidBlocked = imageOnly ? 'Bid slots need an image or banner. Go back to change your creative.' : '';
  const sponsor = profile?.is_league_sponsor;
  const leagueBlocked = imageOnly ? bidBlocked : !sponsor ? 'League sponsorship is for vetted advertisers.' : '';

  const apply = async () => {
    setApplying(true); setApplyMsg('');
    try { await applyForLeagueSponsor(); setApplyMsg('Application sent. A finance admin will review it and you’ll get a notification.'); profileQ.refetch(); }
    catch (e: any) { setApplyMsg(e?.message || 'Could not send your application.'); }
    finally { setApplying(false); }
  };

  return (
    <WizardShell step="type" title="How do you want to run it?" subtitle="Choose one way for this ad."
      back={{ href: STEP_HREF.creative }}
      next={<NextBtn href={nextHref} disabled={!s.type}>Next <span aria-hidden="true">→</span></NextBtn>}
      hint={!s.type ? 'Choose an option to continue.' : undefined}>

      <div role="radiogroup" aria-label="Campaign type" className="flex flex-col gap-3">
        <ChoiceCard selected={s.type === 'general'} onSelect={() => choose('general')}
          title="General campaign" badge="Fixed price"
          description="Pick the slots you want and how many matches to appear in. You see the exact price before you pay." />
        <ChoiceCard selected={s.type === 'bid'} disabled={!!bidBlocked} onSelect={() => choose('bid')}
          title="Bid for a match" badge="Name your price"
          description="Choose specific matches and bid for the slot you want. The highest bidders win the limited places in each slot.">
          {bidBlocked && <p className="text-[12px] text-[color:var(--muted)] mt-2 mb-0">{bidBlocked}</p>}
        </ChoiceCard>
        <ChoiceCard selected={s.type === 'league'} disabled={!!leagueBlocked} onSelect={() => choose('league')}
          title="Sponsor a league" badge={`From ${fmtMoney(50000)} per slot`}
          description="Your ad plays in every match of the league, in the periods you choose. Each period has a limited number of sponsor places.">
          {leagueBlocked && <p className="text-[12px] text-[color:var(--muted)] mt-2 mb-0">{leagueBlocked}</p>}
        </ChoiceCard>
      </div>

      {profile && !sponsor && !imageOnly && (
        <div className="broadcast-card rounded-xl p-4 flex flex-col gap-2">
          <p className="text-[13px] text-[color:var(--text)] m-0">
            {profile.league_sponsor_requested_at ? 'Your league sponsor application is waiting for review.' : 'Want to sponsor leagues? We vet league sponsors before they can bid.'}
          </p>
          {!profile.league_sponsor_requested_at && (
            <div><Btn variant="outline" loading={applying} onClick={apply}>Apply as league sponsor</Btn></div>
          )}
          {applyMsg && <p role="status" className="text-[12px] text-[color:var(--muted)] m-0">{applyMsg}</p>}
        </div>
      )}
    </WizardShell>
  );
}
