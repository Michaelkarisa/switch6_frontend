'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { VettingNotice } from '@/components/vetting-notice';
import { PageShell, Icon, Btn, LinkBtn, EmptyState } from '@/components/ui';
import { Modal } from '@/components/club-modals';
import { AdPayButton } from '@/components/ad-pay';
import { ROLES, getAdvertisements, deleteAdvertisement, setAdStatus, isBroadcaster, type AdvertisementData } from '@/lib/api';
import { useRoleGuard } from '@/lib/auth';
import { useQuery, patchQuery, optimistic } from '@/lib/query';
import { usePaged } from '@/lib/use-paged';
import { PagedFooter } from '@/components/pagination';
import { useViewState } from '@/lib/view-state';
import { PERIOD_LABEL } from '@/lib/ad-wizard';
import { bannerKindLabel, displayBannerNumber } from '@/lib/banner';

type Filter = 'all' | 'active' | 'paused' | 'pending' | 'expired';

/** The clickable body of an ad tile. Donation banners have no analytics page, so theirs is a plain block. */
function TileBody({ banner, href, label, children }: { banner: boolean; href: string; label: string; children: React.ReactNode }) {
  const cls = 'flex flex-1 min-w-0 items-center gap-3 sm:gap-4 no-underline rounded-lg';
  return banner
    ? <div className={cls}>{children}</div>
    : <Link href={href} aria-label={label} className={cls}>{children}</Link>;
}

const STATUS: Record<string, { label: string; cls: string }> = {
  active:         { label: 'Active',            cls: 'bg-green-500/12 text-[color:var(--text)] border-green-500/40' },
  paused:         { label: 'Paused',            cls: 'bg-[color:var(--surface3)] text-[color:var(--text)] border-[color:var(--border)]' },
  pending:        { label: 'Awaiting payment',  cls: 'bg-amber-500/12 text-[color:var(--text)] border-amber-500/40' },
  payment_failed: { label: 'Payment failed',    cls: 'bg-red-500/10 text-[color:var(--text)] border-red-500/40' },
  expired:        { label: 'Expired',           cls: 'bg-[color:var(--surface3)] text-[color:var(--muted)] border-[color:var(--border)]' },
};

const FILTERS: { key: Filter; label: string }[] = [
  { key: 'all', label: 'All' }, { key: 'active', label: 'Active' }, { key: 'paused', label: 'Paused' },
  { key: 'pending', label: 'Awaiting payment' }, { key: 'expired', label: 'Expired' },
];

// Phones: a labelled, full-width button in its own row. Wider screens: a compact icon button.
const iconBtn =
  'flex-1 sm:flex-none h-11 sm:w-9 sm:h-9 inline-flex items-center justify-center gap-2 rounded-lg border border-[color:var(--border)] sm:border-none cursor-pointer bg-transparent text-[13px] text-[color:var(--text2)] hover:bg-[color:var(--surface2)] no-underline disabled:opacity-50';

/** "My ads": everything the user has created, with what they can do to each. */
export default function MyAds() {
  useRoleGuard([ROLES.ADVERTISER, ROLES.BROADCASTER, ROLES.SUPERADMIN, ROLES.ADMIN_FINANCE, ROLES.ADMIN]);

  const q = useQuery('ads:mine', getAdvertisements, { staleTime: 60_000 });
  const canBanner = typeof window !== 'undefined' && isBroadcaster();
  const ads: AdvertisementData[] = q.data ?? [];
  const [filter, setFilter] = useViewState<Filter>('ads:filter', 'all');
  const [toDelete, setToDelete] = useState<AdvertisementData | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: ads.length, active: 0, paused: 0, pending: 0, expired: 0 };
    ads.forEach(a => {
      if (a.status === 'active') c.active++;
      else if (a.status === 'paused') c.paused++;
      else if (a.status === 'pending' || a.status === 'payment_failed') c.pending++;
      else if (a.status === 'expired') c.expired++;
    });
    return c;
  }, [ads]);

  const shown = ads.filter(a =>
    filter === 'all' ? true : filter === 'pending' ? (a.status === 'pending' || a.status === 'payment_failed') : a.status === filter);

  const paged = usePaged(shown, 'ads:mine', 10, [filter]);

  // Optimistic: the status flips at once; it flips back (with a message) if the server refuses.
  const toggle = async (ad: AdvertisementData) => {
    const next = ad.status === 'active' ? 'paused' : 'active';
    setBusyId(ad.id);
    await optimistic({
      apply: () => patchQuery<AdvertisementData[]>('ads:mine', l => l.map(a => a.id === ad.id ? { ...a, status: next } : a)),
      run: () => setAdStatus(ad.id, next),
      invalidate: ['ads', 'dashboard'],
      successMessage: next === 'paused' ? `“${ad.title}” paused` : `“${ad.title}” is running again`,
    });
    setBusyId(null);
  };

  const confirmDelete = () => {
    const ad = toDelete; if (!ad) return;
    setToDelete(null);
    optimistic({
      apply: () => patchQuery<AdvertisementData[]>('ads:mine', l => l.filter(a => a.id !== ad.id)),
      run: () => deleteAdvertisement(ad.id),
      invalidate: ['ads', 'revenue', 'dashboard'],
      successMessage: `“${ad.title}” deleted`,
      failureMessage: 'Couldn’t delete that ad — it was restored.',
    });
  };

  return (
    <PageShell title="My ads">
      <div className="fluid-pad flex flex-col gap-4 pb-10">
        <VettingNotice />
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <p className="text-[13px] text-[color:var(--muted)] mt-0.5 mb-0" aria-live="polite">
              {q.isLoading ? 'Loading…' : ads.length === 0 ? 'You haven’t created an ad yet' : `${ads.length} ad${ads.length !== 1 ? 's' : ''} · ${counts.active} active`}
            </p>
          </div>
          <div className="flex gap-2">
            <Btn variant="ghost" className="!h-11 sm:!h-9" loading={q.isFetching && !q.isLoading} icon={<Icon name="refresh" size={14} />} onClick={q.refetch}>Refresh</Btn>
            {canBanner && <LinkBtn href="/advertisement/new/banner" variant="outline" className="!h-11 sm:!h-9" icon={<Icon name="add-circle" size={15} />}>Donation banner</LinkBtn>}
            {ads.length > 0 && <LinkBtn href="/advertisement/new" className="!h-11 sm:!h-9" icon={<Icon name="add-circle" size={15} />}>Create ad</LinkBtn>}
          </div>
        </div>

        {ads.length > 0 && (
          <div role="tablist" aria-label="Filter ads" className="flex gap-1 p-1 bg-[color:var(--surface2)] rounded-xl self-start overflow-x-auto max-w-full">
            {FILTERS.filter(f => f.key === 'all' || counts[f.key] > 0 || filter === f.key).map(f => (
              <button key={f.key} role="tab" aria-selected={filter === f.key} onClick={() => setFilter(f.key)}
                className={`whitespace-nowrap px-3.5 h-11 sm:h-8 rounded-lg text-[13px] font-medium cursor-pointer border-none transition-colors
                  ${filter === f.key ? 'bg-[color:var(--green)] text-white shadow-sm' : 'bg-transparent text-[color:var(--muted)] hover:text-[color:var(--text)]'}`}>
                {f.label} ({counts[f.key]})
              </button>
            ))}
          </div>
        )}

        {q.isLoading ? (
          <div className="flex flex-col gap-3" aria-busy="true">{[0, 1, 2].map(i => <div key={i} className="h-24 rounded-xl bg-[color:var(--surface2)] animate-pulse" />)}</div>
        ) : q.error && ads.length === 0 ? (
          <div className="flex flex-col items-center gap-3">
            <EmptyState icon="error" title="Couldn’t load your ads" subtitle={q.error.message} />
            <Btn loading={q.isFetching} icon={<Icon name="refresh" size={14} />} onClick={q.refetch}>Try again</Btn>
          </div>
        ) : ads.length === 0 ? (
          <div className="broadcast-card rounded-xl px-6 py-14 flex flex-col items-center text-center gap-3">
            <span className="w-14 h-14 rounded-full grid place-items-center bg-green-500/12 text-[color:var(--green)]"><Icon name="advertisement" size={26} /></span>
            <h2 className="text-[18px] font-semibold text-[color:var(--text)] m-0">Create your first ad</h2>
            <p className="text-[14px] text-[color:var(--muted)] m-0 max-w-sm">Upload an image or video, choose when it plays, and reach viewers during live matches.</p>
            <div className="flex gap-2 flex-wrap justify-center">
              <LinkBtn href="/advertisement/new" size="lg" icon={<Icon name="add-circle" size={16} />}>Create ad</LinkBtn>
              {canBanner && <LinkBtn href="/advertisement/new/banner" variant="outline" size="lg">Donation banner</LinkBtn>}
            </div>
          </div>
        ) : shown.length === 0 ? (
          <p className="text-[14px] text-[color:var(--muted)] py-8 text-center m-0">No ads in this view.</p>
        ) : (
          <ul className="flex flex-col gap-3 m-0 p-0 list-none">
            {paged.rows.map(ad => {
              const st = STATUS[ad.status] ?? STATUS.paused;
              const canToggle = ad.status === 'active' || ad.status === 'paused';
              const isBanner = ad.campaign_type === 'banner';
              const detail = isBanner
                ? `Donation banner · ${bannerKindLabel(ad.banner?.kind)} ${ad.banner ? displayBannerNumber(ad.banner.kind, ad.banner.number) : ''}`.trim()
                : ad.campaign_type === 'bid'
                ? 'Bid for matches'
                : ad.campaign_type === 'league'
                ? 'League sponsorship · runs through the whole season'
                : ad.campaign_type === 'self'
                ? 'My matches only'
                : [ad.periods?.length ? ad.periods.map(p => PERIOD_LABEL[p]).join(', ') : null,
                   ad.match_count ? `${ad.matches_served_count ?? 0} of ${ad.match_count} matches` : null].filter(Boolean).join(' · ') || 'General campaign';
              return (
                <li key={ad.id} className="broadcast-card rounded-xl p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-4">
                  <TileBody banner={isBanner} href={ad.campaign_type === 'league' ? `/advertisement/league/${ad.id}` : `/advertisement/${ad.id}`} label={`Analytics for ${ad.title}`}>
                    <div className={`${isBanner ? 'w-12 h-[62px]' : 'w-16 h-12 sm:w-24 sm:h-16'} shrink-0 rounded-lg overflow-hidden bg-[color:var(--surface3)] grid place-items-center`}>
                      {ad.file_url && ad.file_type === 'image'
                        // eslint-disable-next-line @next/next/no-img-element
                        ? <img src={ad.file_url} alt={isBanner ? `Banner: ${ad.title}` : ''} className={`w-full h-full ${isBanner ? 'object-contain' : 'object-cover'}`} />
                        : <span className="text-[color:var(--muted)]"><Icon name={ad.file_type === 'video' ? 'video' : 'advertisement'} size={20} /></span>}
                    </div>
                    <div className="flex-1 min-w-0 flex flex-col gap-1">
                      <div className="text-[15px] font-semibold text-[color:var(--text)] truncate">{ad.title}</div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className={`text-[11px] font-semibold rounded-md border px-1.5 py-0.5 ${st.cls}`}>{st.label}</span>
                        <span className="text-[12px] text-[color:var(--muted)] truncate">{detail}</span>
                      </div>
                      <div className="text-[12px] text-[color:var(--muted)] tabular-nums">
                        {isBanner
                          ? 'Shown to your audience on your live matches'
                          : `${(ad.plays_count ?? 0).toLocaleString()} ${(ad.plays_count ?? 0) === 1 ? 'play' : 'plays'}${ad.price ? ` · KES ${Number(ad.price).toLocaleString()}` : ''}`}
                      </div>
                    </div>
                  </TileBody>

                  <div className="flex items-center gap-2 sm:gap-0.5 shrink-0 border-t border-[color:var(--border)] pt-3 sm:border-0 sm:pt-0">
                    {(ad.status === 'pending' || ad.status === 'payment_failed') && (
                      <AdPayButton adId={ad.id} paymentId={ad.payment_id ?? ad.payment?.id ?? null} listedStatus={ad.payment?.status ?? null} />
                    )}
                    {!isBanner && (
                      <Link href={ad.campaign_type === 'league' ? `/advertisement/league/${ad.id}` : `/advertisement/${ad.id}`} className={iconBtn} title="Analytics" aria-label={`Analytics for ${ad.title}`}><Icon name="analytics" size={17} /><span className="sm:hidden">Analytics</span></Link>
                    )}
                    {canToggle && (
                      <button type="button" className={iconBtn} disabled={busyId === ad.id} onClick={() => toggle(ad)}
                        title={ad.status === 'active' ? 'Pause' : 'Resume'} aria-label={`${ad.status === 'active' ? 'Pause' : 'Resume'} ${ad.title}`}>
                        {busyId === ad.id ? <span className="spinner" aria-hidden="true" /> : <Icon name={ad.status === 'active' ? 'pause' : 'play'} size={17} />}
                        <span className="sm:hidden">{ad.status === 'active' ? 'Pause' : 'Resume'}</span>
                      </button>
                    )}
                    <button type="button" className={iconBtn} onClick={() => setToDelete(ad)} title="Delete" aria-label={`Delete ${ad.title}`}>
                      <Icon name="delete" size={17} /><span className="sm:hidden text-[color:var(--red)]">Delete</span>
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        <div className="rounded-xl overflow-hidden"><PagedFooter paged={paged} noun="ads" /></div>
      </div>

      {toDelete && (
        <Modal title="Delete ad" onClose={() => setToDelete(null)}>
          <p className="text-[13px] text-[color:var(--text)] m-0">
            Delete <strong>{toDelete.title}</strong>? It stops playing straight away and this can’t be undone.
            {(toDelete.status === 'active' && toDelete.campaign_type !== 'banner') && ' Payments already made are not refunded.'}
          </p>
          <div data-initial-focus className="flex justify-end gap-2 pt-1">
            <Btn variant="ghost" className="!h-11 sm:!h-9" onClick={() => setToDelete(null)}>Cancel</Btn>
            <Btn variant="danger" className="!h-11 sm:!h-9" onClick={confirmDelete}>Delete ad</Btn>
          </div>
        </Modal>
      )}
    </PageShell>
  );
}
