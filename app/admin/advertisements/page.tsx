'use client';

import { useState } from 'react';
import { useQuery, patchQuery, optimistic, ensureQuery } from '@/lib/query';
import { useViewState } from '@/lib/view-state';
import { withoutItem, mapItem } from '@/lib/paged';
import { PageShell, Icon } from '@/components/ui';
import { Pagination } from '@/components/pagination';

import { useRoleGuard } from '@/lib/auth';

import {
  adminGetAdvertisements,
  adminSetAdStatus,
  adminDeleteAd,
  adminGetAdAnalytics,
  adminGetTrashedAds,
  adminRestoreAd,
  adminForceDeleteAd,
  type AdvertisementData,
  type AdAnalyticsData,
  type Paginated,
  ROLES,
} from '@/lib/api';

type Tab = 'active' | 'trash';

export default function AdminAdvertisementsPage() {
  useRoleGuard([ROLES.SUPERADMIN, ROLES.ADMIN_FINANCE, ROLES.ADMIN]);

  // Tab, status filter and page are remembered; each page of results is cached.
  const [tab,    setTab]    = useViewState<Tab>('admin:ads:tab', 'active');
  const [page,   setPage]   = useViewState('admin:ads:page', 1);
  const [status, setStatus] = useViewState('admin:ads:status', '');
  const [actionError, setError] = useState('');
  const [acting,    setActing]    = useState<string | null>(null);
  const [analytics, setAnalytics] = useState<{ adId: string; data: AdAnalyticsData } | null>(null);
  const [confirm,   setConfirm]   = useState<{ adId: string; action: 'delete' | 'force' | 'restore' } | null>(null);

  const params: Record<string, string> = { page: String(page), per_page: '20' };
  if (status) params.status = status;
  const key = `admin:ads:${tab}:${new URLSearchParams(params).toString()}`;
  const q = useQuery(key, () => (tab === 'trash' ? adminGetTrashedAds(params) : adminGetAdvertisements(params)), { staleTime: 30_000, keepPrevious: true });
  const result: Paginated<AdvertisementData> | null = q.data ?? null;
  const loading = q.isLoading;
  const error = actionError || (q.error ? q.error.message : '');

  /** Optimistic row change: apply now, call the server, undo + show the error if it refuses. */
  const act = async (id: string, apply: () => () => void, call: () => Promise<unknown>) => {
    setActing(id); setError('');
    const r = await optimistic({ apply, run: call, invalidate: ['admin:ads', 'ads'], quiet: true });
    if (!r.ok) setError(r.message);
    setActing(null); setConfirm(null);
  };
  const onPage = (fn: (p: Paginated<AdvertisementData>) => Paginated<AdvertisementData>) => patchQuery<Paginated<AdvertisementData>>(key, fn);

  const handleSetStatus    = (id: string, newStatus: string) => act(id, () => onPage(p => mapItem(p, id, a => ({ ...a, status: newStatus } as AdvertisementData))), () => adminSetAdStatus(id, newStatus));
  const handleDelete       = (id: string) => act(id, () => onPage(p => withoutItem(p, id)), () => adminDeleteAd(id));
  const handleRestore      = (id: string) => act(id, () => onPage(p => withoutItem(p, id)), () => adminRestoreAd(id));
  const handleForceDelete  = (id: string) => act(id, () => onPage(p => withoutItem(p, id)), () => adminForceDeleteAd(id));

  const handleAnalytics = async (adId: string) => {
    setActing(adId);
    try { setAnalytics({ adId, data: await ensureQuery(`admin:ad-analytics:${adId}`, () => adminGetAdAnalytics(adId), 60_000) }); }
    catch (e: any) { setError(e.message); }
    finally { setActing(null); }
  };

  const ads  = result?.data ?? [];
  const meta = result?.meta;

  return (
    <PageShell title="Advertisements">
      <div className="fluid-pad flex flex-col gap-4 pb-10">

        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            {meta && <p className="text-[13px] text-[color:var(--muted)] mt-0.5">{meta.total} total</p>}
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 p-1 bg-[color:var(--surface2)] rounded-xl w-fit">
          {(['active', 'trash'] as Tab[]).map(t => (
            <button key={t} onClick={() => { setTab(t); setPage(1); setStatus(''); }}
              className={`flex items-center gap-1.5 px-4 h-8 rounded-lg text-[13px] font-medium cursor-pointer border-none transition-all capitalize ${tab === t ? 'bg-[color:var(--surface)] text-[color:var(--text)] shadow-sm' : 'bg-transparent text-[color:var(--muted)]'}`}>
              {t === 'trash' && <Icon name="delete" size={12} />}
              {t === 'trash' ? 'Deleted' : 'Active'}
            </button>
          ))}
        </div>

        {tab === 'active' && (
          <div className="flex gap-2">
            <select value={status} onChange={e => { setStatus(e.target.value); setPage(1); }}
              className="h-9 px-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[13px] text-[color:var(--text)] outline-none cursor-pointer">
              <option value="">All statuses</option>
              {['active','paused','expired'].map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        )}

        {tab === 'trash' && (
          <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-orange-500/30 bg-orange-500/[.07] text-orange-400 text-[13px]">
            <Icon name="delete" size={14} />
            Showing deleted ads — restore to recover, or permanently delete to remove forever.
          </div>
        )}

        {error && <div className="px-4 py-3 rounded-xl border border-red-500/30 bg-red-500/[.08] text-[color:var(--red)] text-[13px]">{error}</div>}

        <div className="broadcast-card rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table data-keep="3" className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-[color:var(--border)]">
                  {['Title','Type','Status','Period','End date','Plays','Actions'].map(h => (
                    <th key={h} className="text-left px-4 py-3 text-[11px] font-semibold uppercase tracking-[.05em] text-[color:var(--muted)]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading ? Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}>{Array.from({ length: 7 }).map((_, j) => (
                    <td key={j} className="px-4 py-3"><div className="h-4 rounded bg-[color:var(--surface3)] animate-pulse" /></td>
                  ))}</tr>
                )) : ads.length === 0 ? (
                  <tr><td colSpan={7} className="px-4 py-10 text-center text-[color:var(--muted)]">
                    {tab === 'trash' ? 'Nothing deleted' : 'No advertisements found'}
                  </td></tr>
                ) : ads.map((ad: AdvertisementData) => (
                  <tr key={ad.id} className={`border-b border-[color:var(--border)] last:border-0 hover:bg-[color:var(--surface2)] transition-colors ${tab === 'trash' ? 'opacity-70' : ''}`}>
                    <td className="px-4 py-3 font-medium text-[color:var(--text)]">{ad.title}</td>
                    <td className="px-4 py-3 text-[color:var(--text2)] capitalize">{ad.file_type}</td>
                    <td className="px-4 py-3">
                      {tab === 'trash' ? (
                        <span className="px-2 py-px rounded-full text-[10px] font-bold uppercase border border-orange-500/30 bg-orange-500/10 text-orange-400">Deleted</span>
                      ) : (
                        <span className={`px-2 py-px rounded-full text-[10px] font-bold uppercase border ${
                          ad.status === 'active'  ? 'border-green-500/30 bg-green-500/10 text-[color:var(--green)]' :
                          ad.status === 'paused'  ? 'border-yellow-500/30 bg-yellow-500/10 text-yellow-400' :
                          'border-[color:var(--border)] text-[color:var(--muted)]'}`}>
                          {ad.status}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[color:var(--muted)]">{ad.period ?? '—'}</td>
                    <td className="px-4 py-3 text-[color:var(--muted)]">{ad.end_date ? new Date(ad.end_date).toLocaleDateString() : '—'}</td>
                    <td className="px-4 py-3 text-[color:var(--text2)]">{ad.plays_count ?? '—'}</td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1">
                        {tab === 'trash' ? (
                          <>
                            <button onClick={() => setConfirm({ adId: ad.id, action: 'restore' })} disabled={acting === ad.id}
                              title="Restore" aria-label="Restore" className="w-8 h-8 grid place-items-center rounded-lg border-none bg-green-500/10 text-[color:var(--green)] cursor-pointer hover:bg-green-500/20 transition-colors disabled:opacity-50">
                              <Icon name="restore" size={13} />
                            </button>
                            <button onClick={() => setConfirm({ adId: ad.id, action: 'force' })} disabled={acting === ad.id}
                              title="Delete permanently" aria-label="Delete permanently" className="w-8 h-8 grid place-items-center rounded-lg border-none bg-red-500/10 text-[color:var(--red)] cursor-pointer hover:bg-red-500/20 transition-colors disabled:opacity-50">
                              {acting === ad.id ? <span className="spinner" /> : <Icon name="delete" size={13} />}
                            </button>
                          </>
                        ) : (
                          <>
                            <button onClick={() => handleAnalytics(ad.id)} disabled={acting === ad.id}
                              title="Analytics" aria-label="Analytics" className="w-8 h-8 grid place-items-center rounded-lg border-none bg-blue-500/10 text-[color:var(--blue)] cursor-pointer hover:bg-blue-500/20 transition-colors disabled:opacity-50">
                              <Icon name="chart" size={13} />
                            </button>
                            {ad.status !== 'active' && (
                              <button onClick={() => handleSetStatus(ad.id, 'active')} disabled={acting === ad.id}
                                title="Activate" aria-label="Activate" className="w-8 h-8 grid place-items-center rounded-lg border-none bg-green-500/10 text-[color:var(--green)] cursor-pointer hover:bg-green-500/20 transition-colors disabled:opacity-50">
                                <Icon name="check" size={13} />
                              </button>
                            )}
                            {ad.status === 'active' && (
                              <button onClick={() => handleSetStatus(ad.id, 'paused')} disabled={acting === ad.id}
                                title="Pause" aria-label="Pause" className="w-8 h-8 grid place-items-center rounded-lg border-none bg-yellow-500/10 text-yellow-400 cursor-pointer hover:bg-yellow-500/20 transition-colors disabled:opacity-50">
                                <Icon name="pause" size={13} />
                              </button>
                            )}
                            <button onClick={() => setConfirm({ adId: ad.id, action: 'delete' })} disabled={acting === ad.id}
                              title="Delete" aria-label="Delete" className="w-8 h-8 grid place-items-center rounded-lg border-none bg-red-500/10 text-[color:var(--red)] cursor-pointer hover:bg-red-500/20 transition-colors disabled:opacity-50">
                              {acting === ad.id ? <span className="spinner" /> : <Icon name="delete" size={13} />}
                            </button>
                          </>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {meta && meta.last_page > 1 && (
            <Pagination onPrev={() => setPage(p => p - 1)} onNext={() => setPage(p => p + 1)} prevDisabled={meta.current_page <= 1} nextDisabled={meta.current_page >= meta.last_page} busy={q.isFetching}>
                Page {meta.current_page} of {meta.last_page}
              </Pagination>
          )}
        </div>

        {/* Confirm modal */}
        {confirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
            <div className="bg-[color:var(--surface)] rounded-2xl border border-[color:var(--border)] p-4 sm:p-6 w-full max-w-sm mx-4 shadow-2xl">
              <h3 className="text-[16px] font-semibold text-[color:var(--text)] mb-2">
                {confirm.action === 'delete'  ? 'Delete ad?'            :
                 confirm.action === 'restore' ? 'Restore advertisement?'    :
                                               'Delete advertisement forever?'}
              </h3>
              <p className="text-[13px] text-[color:var(--muted)] mb-5">
                {confirm.action === 'delete'  ? 'This ad will be deleted. You can restore it from Deleted.' :
                 confirm.action === 'restore' ? 'The advertisement will be restored and available again.' :
                                               'This permanently deletes the advertisement and all its data. This cannot be undone.'}
              </p>
              <div className="flex gap-2">
                <button onClick={() => setConfirm(null)} className="flex-1 h-9 rounded-lg border border-[color:var(--border)] bg-transparent text-[13px] text-[color:var(--text)] cursor-pointer">Cancel</button>
                <button
                  onClick={() => {
                    if (confirm.action === 'delete')  handleDelete(confirm.adId);
                    if (confirm.action === 'restore') handleRestore(confirm.adId);
                    if (confirm.action === 'force')   handleForceDelete(confirm.adId);
                  }}
                  disabled={acting === confirm.adId}
                  className="flex-1 h-9 rounded-lg border-none text-white text-[13px] font-semibold cursor-pointer disabled:opacity-50"
                  style={{ background: confirm.action === 'restore' ? 'var(--green)' : 'var(--red)' }}>
                  {acting === confirm.adId ? <span className="spinner" /> :
                    confirm.action === 'delete'  ? 'Delete' :
                    confirm.action === 'restore' ? 'Restore'       :
                                                   'Delete Forever'}
                </button>
              </div>
            </div>
          </div>
        )}

        {/* Analytics modal */}
        {analytics && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
            <div className="bg-[color:var(--surface)] rounded-2xl border border-[color:var(--border)] p-4 sm:p-6 w-full max-w-md mx-4 shadow-2xl max-h-[80vh] overflow-y-auto">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-[16px] font-semibold text-[color:var(--text)]">Ad Analytics</h3>
                <button onClick={() => setAnalytics(null)}
                  aria-label="Close analytics"
                  className="w-8 h-8 grid place-items-center rounded-lg border-none bg-transparent text-[color:var(--muted)] cursor-pointer hover:text-[color:var(--text)]">
                  <Icon name="close" size={15} />
                </button>
              </div>
              <div className="flex flex-col gap-1">
                {[
                  { label: 'Times played',  value: analytics.data.plays ?? 0 },
                  { label: 'Matches',       value: analytics.data.matches ?? 0 },
                  // Audience while the ad played, per platform (average / largest). Never added together.
                  ...Object.entries(analytics.data.audience_by_platform ?? {}).map(([platform, v]) => ({
                    label: `${platform} audience (avg / largest)`,
                    value: `${v.avg_concurrent.toLocaleString()} / ${v.peak_concurrent.toLocaleString()}`,
                  })),
                ].map(({ label, value }) => (
                  <div key={label} className="flex items-center justify-between py-2 border-b border-[color:var(--border)] last:border-0">
                    <span className="text-[13px] text-[color:var(--muted)]">{label}</span>
                    <span className="text-[13px] font-semibold text-[color:var(--text)]">{String(value)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </div>
    </PageShell>
  );
}
