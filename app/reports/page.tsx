'use client';

import { useMemo, useState } from 'react';
import { PageShell, Icon, Btn } from '@/components/ui';
import { KpiCard, TrendChart, BreakdownCard, ReportTableCard } from '@/components/report-view';
import { useQuery } from '@/lib/query';
import { useViewState } from '@/lib/view-state';
import { toast } from '@/lib/toast';
import { useRoleGuard } from '@/lib/auth';
import {
  ROLES, getReportCatalogue, getReport, downloadReport,
  type ReportData, type ReportParams, type ReportFileFormat,
} from '@/lib/api';

const PRESETS = [
  { id: '7',      label: '7 days',   days: 7 },
  { id: '30',     label: '30 days',  days: 30 },
  { id: '90',     label: '90 days',  days: 90 },
  { id: '365',    label: '12 months', days: 365 },
  { id: 'custom', label: 'Custom',   days: 0 },
] as const;

const pad = (n: number) => String(n).padStart(2, '0');
const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const daysAgo = (n: number) => { const d = new Date(); d.setDate(d.getDate() - n); return d; };
const dayCount = (from: string, to: string) => Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000) + 1;

const niceDate = (s: string) => new Date(`${s}T00:00:00`).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' });

const inputCls = 'h-9 px-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[13px] text-[color:var(--text)] outline-none focus:border-green-500/50 focus-visible:ring-2 focus-visible:ring-green-500/25';

/** Reports for every role. What each user can run (and see) is decided by the API. */
export default function ReportsPage() {
  useRoleGuard([ROLES.SUPERADMIN, ROLES.ADMIN_FINANCE, ROLES.ADMIN_CONTENT, ROLES.ADMIN, ROLES.BROADCASTER, ROLES.ADVERTISER]);

  const catalogueQ = useQuery('reports:catalogue', getReportCatalogue, { staleTime: 300_000 });
  const catalogue = catalogueQ.data ?? [];

  const [pickedType, setPickedType] = useViewState('reports:type', '');
  const [preset, setPreset]         = useViewState<string>('reports:preset', '30');
  const [groupBy, setGroupBy]       = useViewState<'' | 'day' | 'week' | 'month'>('reports:interval', '');
  const [leagueId, setLeagueId]     = useState('');

  // Custom range: edited freely, applied with the button.
  const [customFrom, setCustomFrom] = useState(ymd(daysAgo(29)));
  const [customTo, setCustomTo]     = useState(ymd(new Date()));
  const [applied, setApplied]       = useState<{ from: string; to: string } | null>(null);
  const [exporting, setExporting]   = useState<ReportFileFormat | null>(null);

  const type = catalogue.some(c => c.key === pickedType) ? pickedType : (catalogue[0]?.key ?? '');
  const current = catalogue.find(c => c.key === type);

  const range = useMemo(() => {
    if (preset === 'custom') return applied;
    const days = PRESETS.find(p => p.id === preset)?.days ?? 30;
    return { from: ymd(daysAgo(days - 1)), to: ymd(new Date()) };
  }, [preset, applied]);

  const customDays = dayCount(customFrom, customTo);
  const customError =
    !customFrom || !customTo ? 'Pick both dates.' :
    customDays < 1 ? 'The start date must be on or before the end date.' :
    customDays > 366 ? 'Choose a range of at most 366 days.' : '';

  const params: ReportParams | null = range
    ? { from: range.from, to: range.to, interval: groupBy || undefined, league_id: current?.supports_league_filter ? leagueId || undefined : undefined }
    : null;

  const key = type && params
    ? `reports:${type}:${params.from}:${params.to}:${params.interval ?? 'auto'}:${params.league_id ?? 'all'}`
    : null;

  const reportQ = useQuery<ReportData>(key, () => getReport(type, params!), { staleTime: 60_000, keepPrevious: true });
  const report = reportQ.data ?? null;
  const stale = reportQ.isFetching && !!report;

  const leagues = report?.options?.leagues ?? [];

  const onExport = async (format: ReportFileFormat) => {
    if (!type || !params) return;
    setExporting(format);
    try { await downloadReport(type, params, format); }
    catch (e) { toast.error(e instanceof Error ? e.message : 'Could not export the report'); }
    finally { setExporting(null); }
  };

  return (
    <PageShell title="Reports">
      <div className="fluid-pad flex flex-col gap-4 pb-10">

        <div>
          <div className="text-[11px] font-medium uppercase tracking-[.04em] text-[color:var(--muted)]">Trends &amp; performance</div>
          <p className="mt-2 mb-0 text-[13px] text-[color:var(--muted)]">
            Pick a report and a period to see how things are trending and how they compare with the period before.
          </p>
        </div>

        {/* Report picker */}
        {catalogueQ.isLoading ? (
          <div className="h-10 rounded-lg bg-[color:var(--surface3)] animate-pulse" />
        ) : catalogue.length === 0 ? (
          <div className="px-4 py-3 rounded-xl border border-[color:var(--border)] text-[13px] text-[color:var(--muted)]">
            {catalogueQ.error?.message ?? 'No reports are available for your account yet.'}
          </div>
        ) : (
          <div role="tablist" aria-label="Reports" className="flex gap-2 overflow-x-auto pb-1 -mx-1 px-1">
            {catalogue.map(c => {
              const on = c.key === type;
              return (
                <button key={c.key} role="tab" aria-selected={on} onClick={() => { setPickedType(c.key); setLeagueId(''); }}
                  className={[
                    'h-9 px-3.5 rounded-lg border text-[13px] font-medium whitespace-nowrap transition',
                    on ? 'border-green-500/40 bg-green-500/10 text-[color:var(--green)]'
                       : 'border-[color:var(--border)] bg-[color:var(--surface2)] text-[color:var(--text2)] hover:text-[color:var(--text)]',
                  ].join(' ')}>
                  {c.title}
                </button>
              );
            })}
          </div>
        )}

        {current && <p className="m-0 text-[13px] text-[color:var(--muted)]">{current.description}</p>}

        {/* Controls */}
        {current && (
          <div className="broadcast-card rounded-xl p-3 flex flex-col gap-3">
            <div className="flex gap-2 flex-wrap items-center">
              <div role="group" aria-label="Period" className="flex rounded-lg border border-[color:var(--border)] overflow-hidden">
                {PRESETS.map(p => (
                  <button key={p.id} onClick={() => setPreset(p.id)} aria-pressed={preset === p.id}
                    className={[
                      'h-9 px-3 text-[13px] font-medium transition border-r border-[color:var(--border)] last:border-r-0',
                      preset === p.id ? 'bg-green-500/10 text-[color:var(--green)]' : 'bg-[color:var(--surface2)] text-[color:var(--text2)] hover:text-[color:var(--text)]',
                    ].join(' ')}>
                    {p.label}
                  </button>
                ))}
              </div>

              <label className="flex items-center gap-2 text-[12px] text-[color:var(--muted)]">
                Group by
                <select value={groupBy} onChange={e => setGroupBy(e.target.value as typeof groupBy)} className={inputCls} aria-label="Group trends by">
                  <option value="">Auto</option>
                  <option value="day">Day</option>
                  <option value="week">Week</option>
                  <option value="month">Month</option>
                </select>
              </label>

              {current.supports_league_filter && leagues.length > 0 && (
                <label className="flex items-center gap-2 text-[12px] text-[color:var(--muted)]">
                  League
                  <select value={leagueId} onChange={e => setLeagueId(e.target.value)} className={`${inputCls} max-w-[200px]`} aria-label="Filter by league">
                    <option value="">All leagues</option>
                    {leagues.map(l => <option key={l.id} value={l.id}>{l.name}</option>)}
                  </select>
                </label>
              )}

              <div className="flex gap-2 ml-auto">
                <Btn variant="ghost" className="!h-9" loading={stale} icon={<Icon name="refresh" size={14} />} onClick={() => reportQ.refetch()}>Refresh</Btn>
                <Btn variant="outline" className="!h-9" loading={exporting === 'pdf'} disabled={!report || exporting !== null} icon={<Icon name="download" size={14} />} onClick={() => onExport('pdf')}>PDF</Btn>
                <Btn variant="outline" className="!h-9" loading={exporting === 'csv'} disabled={!report || exporting !== null} icon={<Icon name="download" size={14} />} onClick={() => onExport('csv')}>CSV</Btn>
              </div>
            </div>

            {preset === 'custom' && (
              <div className="flex gap-2 flex-wrap items-end">
                <label className="flex flex-col gap-1 text-[12px] text-[color:var(--muted)]">From
                  <input type="date" value={customFrom} max={customTo || undefined} onChange={e => setCustomFrom(e.target.value)} className={inputCls} />
                </label>
                <label className="flex flex-col gap-1 text-[12px] text-[color:var(--muted)]">To
                  <input type="date" value={customTo} min={customFrom || undefined} max={ymd(new Date())} onChange={e => setCustomTo(e.target.value)} className={inputCls} />
                </label>
                <Btn className="!h-9" disabled={!!customError} onClick={() => setApplied({ from: customFrom, to: customTo })}>Generate report</Btn>
                {customError && <span role="alert" className="text-[12px] text-[color:var(--red)] pb-2">{customError}</span>}
              </div>
            )}
          </div>
        )}

        {preset === 'custom' && !applied && current && (
          <div className="px-4 py-8 text-center text-[13px] text-[color:var(--muted)] border border-dashed border-[color:var(--border)] rounded-xl">
            Choose a date range and press <strong className="text-[color:var(--text)]">Generate report</strong>.
          </div>
        )}

        {reportQ.error && !report && (
          <div role="alert" className="px-4 py-3 rounded-xl border border-red-500/30 bg-red-500/[.08] text-[color:var(--red)] text-[13px]">
            {reportQ.error.message}
          </div>
        )}

        {key && !report && reportQ.isLoading && <ReportSkeleton />}

        {report && (
          <div className={`flex flex-col gap-4 transition-opacity ${stale ? 'opacity-60' : ''}`} aria-busy={stale}>
            <div>
              <h2 className="m-0 text-[18px] font-semibold text-[color:var(--text)]">{report.title}</h2>
              <p className="mt-1 mb-0 text-[12px] text-[color:var(--muted)]">
                {niceDate(report.period.from)} – {niceDate(report.period.to)} ({report.period.days} days, by {report.period.interval})
                {' · '}compared with {niceDate(report.period.previous_from)} – {niceDate(report.period.previous_to)}
                {report.scope === 'mine' && ' · your data only'}
              </p>
            </div>

            {report.highlights.length > 0 && (
              <div className="rounded-xl border border-[color:var(--border)] bg-[color:var(--surface2)] px-4 py-3">
                <div className="text-[11px] font-semibold uppercase tracking-[.05em] text-[color:var(--muted)]">Highlights</div>
                <ul className="m-0 mt-1.5 pl-4 flex flex-col gap-1 text-[13px] text-[color:var(--text)]">
                  {report.highlights.map(h => <li key={h}>{h}</li>)}
                </ul>
              </div>
            )}

            <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))' }}>
              {report.summary.map(k => <KpiCard key={k.key} kpi={k} />)}
            </div>

            {report.trends.length > 0 && (
              <div className="grid gap-3 grid-cols-1 xl:grid-cols-2">
                {report.trends.map(t => <TrendChart key={t.key} trend={t} interval={report.period.interval} />)}
              </div>
            )}

            {report.breakdowns.length > 0 && (
              <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(280px,1fr))' }}>
                {report.breakdowns.map(b => <BreakdownCard key={b.key} breakdown={b} />)}
              </div>
            )}

            {report.tables.map(t => <ReportTableCard key={t.key} table={t} />)}

            <p className="m-0 text-[11px] text-[color:var(--muted)]">
              Generated {new Date(report.generated_at).toLocaleString('en-KE')}. Reports are refreshed every couple of minutes.
            </p>
          </div>
        )}
      </div>
    </PageShell>
  );
}

function ReportSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden="true">
      <div className="grid gap-3" style={{ gridTemplateColumns: 'repeat(auto-fit,minmax(190px,1fr))' }}>
        {Array.from({ length: 4 }).map((_, i) => <div key={i} className="h-[92px] rounded-xl bg-[color:var(--surface3)] animate-pulse" />)}
      </div>
      <div className="h-[260px] rounded-xl bg-[color:var(--surface3)] animate-pulse" />
    </div>
  );
}
