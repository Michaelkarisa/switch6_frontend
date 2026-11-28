'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PageShell } from '@/components/ui';
import { useRoleGuard } from '@/lib/auth';
import { UserPrefs, isAdmin, isAdvertiser, ROLES } from '@/lib/api';
import { AdvertiserOverview } from './_advertiser';
import { BroadcasterOverview } from './_broadcaster';

/** Every role lands on an overview of what matters to it. */
export default function Dashboard() {
  useRoleGuard([ROLES.BROADCASTER, ROLES.ADVERTISER, ROLES.SUPERADMIN, ROLES.ADMIN_FINANCE, ROLES.ADMIN_CONTENT, ROLES.ADMIN]);
  const router = useRouter();
  const [who, setWho] = useState<{ name: string; kind: 'advertiser' | 'broadcaster' } | null>(null);

  useEffect(() => {
    const user = UserPrefs.get();
    if (!user) { router.replace('/login'); return; }
    if (isAdmin()) { router.replace('/admin'); return; }   // admins have their own overview
    setWho({ name: user.name || 'there', kind: isAdvertiser() ? 'advertiser' : 'broadcaster' });
    // Notifications are polled by the bell in the top bar (every 5 s) on every page.
  }, [router]);

  return (
    <PageShell title={who?.kind === 'advertiser' ? 'Campaign overview' : who?.kind === 'broadcaster' ? 'Broadcast overview' : 'Overview'}>
      {who?.kind === 'advertiser' ? <AdvertiserOverview name={who.name} />
        : who?.kind === 'broadcaster' ? <BroadcasterOverview name={who.name} /> : null}
    </PageShell>
  );
}
