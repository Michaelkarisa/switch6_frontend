'use client';

import { WizardShell, ChoiceCard, NextBtn, STEP_HREF } from '@/components/ad-wizard-ui';
import { ROLES, isBroadcaster } from '@/lib/api';
import { useRoleGuard } from '@/lib/auth';
import { wizard, setWizard, type AdType } from '@/lib/ad-wizard';

/** Step 2 — bid for specific slots, or buy a general campaign? */
export default function NewAdType() {
  useRoleGuard([ROLES.ADVERTISER, ROLES.BROADCASTER, ROLES.ADMIN, ROLES.SUPERADMIN]);
  const s = wizard.use(st => st);

  const broadcaster = typeof window !== 'undefined' && isBroadcaster();
  const bidBlocked = broadcaster ? 'Bidding is for advertisers.' : s.mediaType === 'video' ? 'Bid slots need an image. Go back to change your creative.' : '';

  const choose = (type: AdType) => setWizard({ type });

  return (
    <WizardShell step="type" title="How do you want to run it?" subtitle="You can choose one way for this ad."
      back={{ href: STEP_HREF.creative }}
      next={<NextBtn href={s.type === 'bid' ? STEP_HREF.bid : STEP_HREF.general} disabled={!s.type}>{s.type === 'bid' ? 'Next: place bids' : 'Next: choose slots'} <span aria-hidden="true">→</span></NextBtn>}
      hint={!s.type ? 'Choose an option to continue.' : undefined}>

      <div role="radiogroup" aria-label="Campaign type" className="flex flex-col gap-3">
        <ChoiceCard selected={s.type === 'general'} onSelect={() => choose('general')}
          title="General campaign" badge="Fixed price"
          description="Pick the slots you want and how many matches to appear in. You see the exact price before you pay." />
        <ChoiceCard selected={s.type === 'bid'} disabled={!!bidBlocked} onSelect={() => choose('bid')}
          title="Bid for slots" badge="Name your price"
          description="Choose specific matches and bid for the slot you want. The highest bidders win the limited places in each slot.">
          {bidBlocked && <p className="text-[12px] text-[color:var(--muted)] mt-2 mb-0">{bidBlocked}</p>}
        </ChoiceCard>
      </div>
    </WizardShell>
  );
}
