'use client';

import { useEffect, useState } from 'react';
import { useQuery, patchQuery, optimistic } from '@/lib/query';
import { useViewState } from '@/lib/view-state';
import { PageShell, Icon, Btn } from '@/components/ui';
import { Pagination } from '@/components/pagination';
import {
  adminGetHealth,
  adminClearCache,
  adminGetFailedJobs,
  adminRetryJob,
  adminFlushFailedJobs,
  type SystemHealthData,
  type FailedJob,
  type Paginated,
} from '@/lib/api';
import { useRoleGuard } from '@/lib/auth';
import { ROLES } from '@/lib/api';

function HealthDot({ ok }: { ok: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 text-[12px] font-semibold ${ok ? 'text-[color:var(--green)]' : 'text-[color:var(--red)]'}`}>
      <span className="w-2 h-2 rounded-full inline-block" style={{ background: ok ? 'var(--green)' : 'var(--red)' }} />
      {ok ? 'OK' : 'Error'}
    </span>
  );
}

export default function AdminSystemPage() {
  useRoleGuard([ROLES.ADMIN, ROLES.SUPERADMIN]);

  const [notice,  setNotice]  = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [acting,  setActing]  = useState<string | null>(null);
  const [jobPage, setJobPage] = useViewState('admin:system:jobpage', 1);

  // Health is live-ish data → short freshness window; failed jobs are cached per page.
  const healthQ = useQuery('admin:health', adminGetHealth, { staleTime: 15_000 });
  const jobsKey = `admin:jobs:${jobPage}`;
  const jobsQ = useQuery(jobsKey, () => adminGetFailedJobs({ page: String(jobPage), per_page: '20' }), { staleTime: 15_000, keepPrevious: true });
  const health: SystemHealthData | null = healthQ.data ?? null;
  const jobs: Paginated<FailedJob> | null = jobsQ.data ?? null;
  const loading = healthQ.isLoading || jobsQ.isLoading;
  const load = () => Promise.all([healthQ.refetch(), jobsQ.refetch()]);

  useEffect(() => {
    const e = healthQ.error ?? jobsQ.error;
    if (e) setNotice({ type: 'error', text: e.message });
  }, [healthQ.error, jobsQ.error]);

  const showNotice = (type: 'success' | 'error', text: string) => {
    setNotice({ type, text });
    setTimeout(() => setNotice(null), 4000);
  };

  const handleClearCache = async () => {
    setActing('cache');
    try { await adminClearCache(); showNotice('success', 'Cache cleared successfully'); }
    catch (e: any) { showNotice('error', e.message); }
    finally { setActing(null); }
  };

  const handleRetryJob = async (id: number) => {
    setActing(`job-${id}`);
    // Optimistic: the job leaves the failed list at once; it returns if the retry can't be queued.
    const r = await optimistic({
      apply: () => patchQuery<Paginated<FailedJob>>(jobsKey, p => ({ ...p, data: p.data.filter(j => j.id !== id) })),
      run: () => adminRetryJob(id),
      invalidate: ['admin:jobs', 'admin:health'],
      quiet: true,
    });
    showNotice(r.ok ? 'success' : 'error', r.ok ? `Job #${id} queued for retry` : r.message);
    setActing(null);
  };

  const handleFlushJobs = async () => {
    if (!confirm('Flush ALL failed jobs?')) return;
    setActing('flush');
    const r = await optimistic({
      apply: () => patchQuery<Paginated<FailedJob>>(jobsKey, p => ({ ...p, data: [], meta: p.meta ? { ...p.meta, total: 0 } : p.meta })),
      run: () => adminFlushFailedJobs(),
      invalidate: ['admin:jobs', 'admin:health'],
      quiet: true,
    });
    showNotice(r.ok ? 'success' : 'error', r.ok ? 'All failed jobs flushed' : r.message);
    setActing(null);
  };

  const failedJobs = jobs?.data ?? [];
  const meta       = jobs?.meta;

  // Helper to parse job class from payload JSON
  const jobClass = (job: FailedJob): string => {
    try { return (JSON.parse(job.payload) as { displayName?: string; job?: string }).displayName ?? 'Unknown'; }
    catch { return 'Unknown'; }
  };

  return (
    <PageShell title="System">
      <div className="fluid-pad flex flex-col gap-4 pb-10 sm:gap-5">

        <div className="flex items-center justify-between flex-wrap gap-3">
          <h1 className="text-[22px] font-semibold tracking-[-0.03em] text-[color:var(--text)]">System</h1>
          <Btn variant="secondary" loading={healthQ.isFetching || jobsQ.isFetching} icon={<Icon name="refresh" size={14} />} onClick={load}>Refresh</Btn>
        </div>

        {notice && (
          <div className={`px-4 py-3 rounded-xl border text-[13px] ${notice.type === 'success' ? 'border-green-500/30 bg-green-500/[.08] text-[color:var(--green)]' : 'border-red-500/30 bg-red-500/[.08] text-[color:var(--red)]'}`}>
            {notice.text}
          </div>
        )}

        {/* Health sections */}
        {loading ? (
          <div className="h-40 rounded-lg bg-[color:var(--surface2)] animate-pulse" />
        ) : health && (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">

            {/* App */}
            <div className="broadcast-card rounded-lg p-4">
              <h3 className="text-[11px] font-semibold uppercase tracking-[.06em] text-[color:var(--muted)] mb-3">App</h3>
              {Object.entries(health.app).map(([k, v]) => (
                <div key={k} className="flex items-center justify-between py-1.5 border-b border-[color:var(--border)] last:border-0">
                  <span className="text-[13px] text-[color:var(--muted)] capitalize">{k.replaceAll('_', ' ')}</span>
                  <span className="text-[13px] font-semibold text-[color:var(--text)]">{String(v)}</span>
                </div>
              ))}
            </div>

            {/* Database */}
            <div className="broadcast-card rounded-lg p-4">
              <h3 className="text-[11px] font-semibold uppercase tracking-[.06em] text-[color:var(--muted)] mb-3">Database</h3>
              {Object.entries(health.database).map(([k, v]) => (
                <div key={k} className="flex items-center justify-between py-1.5 border-b border-[color:var(--border)] last:border-0">
                  <span className="text-[13px] text-[color:var(--muted)] capitalize">{k.replaceAll('_', ' ')}</span>
                  <span className="text-[13px] font-semibold text-[color:var(--text)]">{k=="test_query"?String(v.test||""):String(v)}</span>
                </div>
              ))}
            </div>

            {/* Cache */}
            <div className="broadcast-card rounded-lg p-4">
              <h3 className="text-[11px] font-semibold uppercase tracking-[.06em] text-[color:var(--muted)] mb-3">Cache</h3>
              <div className="flex items-center justify-between py-1.5 border-b border-[color:var(--border)]">
                <span className="text-[13px] text-[color:var(--muted)]">Status</span>
                <HealthDot ok={health.cache.status === 'connected'} />
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-[13px] text-[color:var(--muted)]">Driver</span>
                <span className="text-[13px] font-semibold text-[color:var(--text)]">{health.cache.driver}</span>
              </div>
              {health.cache.error && (
                <p className="text-[11px] text-[color:var(--red)] mt-1">{health.cache.error}</p>
              )}
              <button onClick={handleClearCache} disabled={acting === 'cache'}
                className="mt-3 flex items-center gap-2 px-3 h-8 rounded-lg border-none bg-red-500/10 text-[color:var(--red)] text-[12px] font-medium cursor-pointer hover:bg-red-500/20 transition-colors disabled:opacity-50">
                {acting === 'cache' ? <span className="spinner" /> : <Icon name="delete" size={13} />}
                Flush cache
              </button>
            </div>

            {/* Queue */}
            <div className="broadcast-card rounded-lg p-4">
              <h3 className="text-[11px] font-semibold uppercase tracking-[.06em] text-[color:var(--muted)] mb-3">Queue</h3>
              <div className="flex items-center justify-between py-1.5 border-b border-[color:var(--border)]">
                <span className="text-[13px] text-[color:var(--muted)]">Driver</span>
                <span className="text-[13px] font-semibold text-[color:var(--text)]">{health.queue.driver}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-[color:var(--border)]">
                <span className="text-[13px] text-[color:var(--muted)]">Pending</span>
                <span className="text-[13px] font-semibold text-[color:var(--text)]">{health.queue.pending}</span>
              </div>
              <div className="flex items-center justify-between py-1.5 border-b border-[color:var(--border)]">
                <span className="text-[13px] text-[color:var(--muted)]">Failed</span>
                <span className="text-[13px] font-semibold" style={{ color: health.queue.failed > 0 ? 'var(--red)' : 'var(--green)' }}>
                  {health.queue.failed}
                </span>
              </div>
              <div className="flex items-center justify-between py-1.5">
                <span className="text-[13px] text-[color:var(--muted)]">After commit</span>
                <HealthDot ok={health.queue.after_commit === true} />
              </div>
            </div>
          </div>
        )}

        {/* Failed jobs */}
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between">
            <h2 className="text-[11px] font-semibold uppercase tracking-[.06em] text-[color:var(--muted)]">
              Failed jobs {meta ? `(${meta.total})` : ''}
            </h2>
            {failedJobs.length > 0 && (
              <button onClick={handleFlushJobs} disabled={acting === 'flush'}
                className="flex items-center gap-1.5 px-3 h-8 rounded-lg border-none bg-red-500/10 text-[color:var(--red)] text-[12px] font-medium cursor-pointer hover:bg-red-500/20 disabled:opacity-50">
                {acting === 'flush' ? <span className="spinner" /> : <Icon name="delete" size={13} />} Flush all
              </button>
            )}
          </div>

          <div className="broadcast-card rounded-lg overflow-hidden">
            {failedJobs.length === 0 ? (
              <div className="px-4 py-8 text-center text-[color:var(--green)] text-[13px]">
                <Icon name="check" size={20} className="mx-auto mb-2" />
                No failed jobs — queue is healthy
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-[13px]">
                  <thead>
                    <tr className="border-b border-[color:var(--border)]">
                      {['#', 'Queue', 'Job class', 'Failed at', 'Actions'].map(h => (
                        <th key={h} className="text-left px-4 py-3 text-[11px] font-semibold uppercase tracking-[.05em] text-[color:var(--muted)]">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {failedJobs.map((job: FailedJob) => (
                      <tr key={job.id} className="border-b border-[color:var(--border)] last:border-0 hover:bg-[color:var(--surface2)] transition-colors">
                        <td className="px-4 py-3 font-mono text-[color:var(--muted)]">{job.id}</td>
                        <td className="px-4 py-3 text-[color:var(--text2)]">{job.queue}</td>
                        <td className="px-4 py-3 font-mono text-[11px] text-[color:var(--muted)] max-w-[200px] truncate">{jobClass(job)}</td>
                        <td className="px-4 py-3 text-[color:var(--muted)]">{new Date(job.failed_at).toLocaleString()}</td>
                        <td className="px-4 py-3">
                          <button onClick={() => handleRetryJob(job.id)} disabled={acting === `job-${job.id}`}
                            className="flex items-center gap-1.5 px-3 h-7 rounded-lg border-none bg-blue-500/10 text-[color:var(--blue)] text-[11px] font-medium cursor-pointer hover:bg-blue-500/20 disabled:opacity-50">
                            {acting === `job-${job.id}` ? <span className="spinner" /> : <Icon name="refresh" size={11} />}
                            Retry
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            {meta && meta.last_page > 1 && (
              <Pagination onPrev={() => setJobPage(p => p - 1)} onNext={() => setJobPage(p => p + 1)} prevDisabled={meta.current_page <= 1} nextDisabled={meta.current_page >= meta.last_page} busy={jobsQ.isFetching}>
                Page {meta.current_page} of {meta.last_page} · {meta.total} jobs
              </Pagination>
            )}
          </div>
        </div>
      </div>
    </PageShell>
  );
}
