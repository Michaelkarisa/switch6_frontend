'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { PageShell, Icon, Btn, EmptyState } from '@/components/ui';
import { PageHeader } from '@/components/stats-ui';
import { Modal } from '@/components/club-modals';
import { AdvertiserAnalyticsPanel } from '../_analytics';
import { ROLES, getAdvertisements, deleteAdvertisement, setAdStatus, type AdvertisementData } from '@/lib/api';
import { useRoleGuard } from '@/lib/auth';
import { useQuery, patchQuery, optimistic } from '@/lib/query';
import { useRouter } from 'next/navigation';

/** One ad's analytics, with the same pause / delete actions as the list. */
export default function AdDetail() {
  useRoleGuard([ROLES.ADVERTISER, ROLES.BROADCASTER, ROLES.SUPERADMIN, ROLES.ADMIN_FINANCE, ROLES.ADMIN]);
  const { id } = useParams<{ id: string }>();
  const router = useRouter();

  const q = useQuery('ads:mine', getAdvertisements, { staleTime: 60_000 });
  const ad: AdvertisementData | undefined = (q.data ?? []).find(a => a.id === id);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);

  const toggle = async () => {
    if (!ad) return;
    const next = ad.status === 'active' ? 'paused' : 'active';
    setBusy(true);
    await optimistic({
      apply: () => patchQuery<AdvertisementData[]>('ads:mine', l => l.map(a => a.id === ad.id ? { ...a, status: next } : a)),
      run: () => setAdStatus(ad.id, next),
      invalidate: ['ads'],
      successMessage: next === 'paused' ? 'Ad paused' : 'Ad is running again',
    });
    setBusy(false);
  };

  const remove = () => {
    if (!ad) return;
    setConfirming(false);
    optimistic({
      apply: () => patchQuery<AdvertisementData[]>('ads:mine', l => l.filter(a => a.id !== ad.id)),
      run: () => deleteAdvertisement(ad.id),
      invalidate: ['ads', 'revenue'],
      successMessage: `“${ad.title}” deleted`,
      failureMessage: 'Couldn’t delete that ad — it was restored.',
    });
    router.push('/advertisement');
  };

  const canToggle = ad && (ad.status === 'active' || ad.status === 'paused');

  return (
    <PageShell title={ad?.title ?? 'Ad analytics'}>
      <div className="fluid-pad flex flex-col gap-4 pb-10">
        {q.isLoading ? (
          <div className="h-40 rounded-xl bg-[color:var(--surface2)] animate-pulse" aria-busy="true" />
        ) : !ad ? (
          <>
            <PageHeader backHref="/advertisement" backLabel="My ads" title="Ad not found" />
            <EmptyState icon="error" title="We couldn’t find this ad" subtitle="It may have been deleted." />
          </>
        ) : (
          <>
            <PageHeader backHref="/advertisement" backLabel="My ads"
              subtitle={ad.status === 'active' ? 'Active' : ad.status === 'paused' ? 'Paused' : ad.status === 'pending' ? 'Awaiting payment' : ad.status === 'expired' ? 'Expired' : 'Payment failed'}>
              {canToggle && (
                <Btn variant="secondary" className="!h-11 sm:!h-9" loading={busy} icon={<Icon name={ad.status === 'active' ? 'pause' : 'play'} size={14} />} onClick={toggle}>
                  {ad.status === 'active' ? 'Pause' : 'Resume'}
                </Btn>
              )}
              <Btn variant="danger" className="!h-11 sm:!h-9" icon={<Icon name="delete" size={14} />} onClick={() => setConfirming(true)}>Delete</Btn>
            </PageHeader>
            <AdvertiserAnalyticsPanel ads={[ad]} single />
          </>
        )}
      </div>

      {confirming && ad && (
        <Modal title="Delete ad" onClose={() => setConfirming(false)}>
          <p className="text-[13px] text-[color:var(--text)] m-0">Delete <strong>{ad.title}</strong>? It stops playing straight away and this can’t be undone.</p>
          <div data-initial-focus className="flex justify-end gap-2 pt-1">
            <Btn variant="ghost" className="!h-11 sm:!h-9" onClick={() => setConfirming(false)}>Cancel</Btn>
            <Btn variant="danger" className="!h-11 sm:!h-9" onClick={remove}>Delete ad</Btn>
          </div>
        </Modal>
      )}
    </PageShell>
  );
}
