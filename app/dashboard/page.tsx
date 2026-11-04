'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PageShell } from '@/components/ui';
import { useRoleGuard } from '@/lib/auth';
import { startReverbListener, stopReverbListener, pushNotification } from '@/lib/notifications';
import { UserPrefs, isAdmin, isAdvertiser, ROLES } from '@/lib/api';
import { AdvertiserOverview } from './_advertiser';
import { BroadcasterOverview } from './_broadcaster';

/** Every role lands on an overview of what matters to it. */
export default function Dashboard() {
  useRoleGuard([ROLES.BROADCASTER, ROLES.ADVERTISER, ROLES.ADMIN, ROLES.SUPERADMIN]);
  const router = useRouter();
  const [who, setWho] = useState<{ name: string; kind: 'advertiser' | 'broadcaster' } | null>(null);

  useEffect(() => {
    const user = UserPrefs.get();
    if (!user) { router.replace('/login'); return; }
    if (isAdmin()) { router.replace('/admin'); return; }   // admins have their own overview
    setWho({ name: user.name || 'there', kind: isAdvertiser() ? 'advertiser' : 'broadcaster' });

    pushNotification({ type: 'success', title: 'Dashboard ready', message: 'Listening for live events.' });
    let cleanup: (() => void) | undefined;
    startReverbListener(user.id).then(fn => { cleanup = fn; });
    return () => { if (cleanup) cleanup(); else stopReverbListener(); };
  }, [router]);

  return (
    <PageShell title="Dashboard">
      {who?.kind === 'advertiser' ? <AdvertiserOverview name={who.name} />
        : who?.kind === 'broadcaster' ? <BroadcasterOverview name={who.name} /> : null}
    </PageShell>
  );
}
