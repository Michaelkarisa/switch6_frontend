'use client';

import { useId } from 'react';
import type {
  ReportBreakdown, ReportFormat, ReportKpi, ReportTable, ReportTrend,
} from '@/lib/api';

/* ─────────────────────────────────────────────────────────────
 * Formatting
 * ───────────────────────────────────────────────────────────── */

export function formatDuration(totalSeconds: number): string {
  const s = Math.round(totalSeconds);
  if (s < 60) return `${s}s`;
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  if (h === 0) return `${m}m ${s % 60}s`;
  return `${h}h ${m}m`;
}

const parseDate = (v: string) => new Date(v.includes('T') ? v : v.replace(' ', 'T'));

export function formatReportValue(value: unknown, format: ReportFormat): string {
  if (value === null || value === undefined || value === '') return '—';
  if (format === 'text') return String(value);

  if (format === 'date' || format === 'datetime') {
    const d = parseDate(String(value));
    if (Number.isNaN(d.getTime())) return String(value);
    return d.toLocaleString('en-KE', format === 'date'
      ? { day: 'numeric', month: 'short', year: 'numeric' }
      : { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
  }

  const n = Number(value);
  if (Number.isNaN(n)) return String(value);

  switch (format) {
    case 'currency': return `KES ${Math.round(n).toLocaleString()}`;
    case 'percent':  return `${n.toFixed(1)}%`;
    case 'decimal':  return n.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    case 'duration': return formatDuration(n);
    default:         return Math.round(n).toLocaleString();
  }
}

/** Short form for axis labels: 12.5k, 3.2M. */
function compact(n: number, format: ReportFormat): string {
  if (format === 'percent')  return `${Math.round(n)}%`;
  if (format === 'duration') return formatDuration(n);
  const abs = Math.abs(n);
  const body = abs >= 1_000_000 ? `${(n / 1_000_000).toFixed(1).replace(/\.0$/, '')}M`
             : abs >= 10_000    ? `${(n / 1_000).toFixed(1).replace(/\.0$/, '')}k`
             : n % 1 === 0      ? String(n) : n.toFixed(1);
  return format === 'currency' ? `KES ${body}` : body;
}

function bucketLabel(date: string, interval: string): string {
  const d = parseDate(date);
  if (Number.isNaN(d.getTime())) return date;
  return interval === 'month'
    ? d.toLocaleDateString('en-KE', { month: 'short', year: '2-digit' })
    : d.toLocaleDateString('en-KE', { day: 'numeric', month: 'short' });
}

const SERIES_COLORS = ['var(--green)', 'var(--blue)', 'var(--gold)', '#a78bfa'];

/* ─────────────────────────────────────────────────────────────
 * KPI card (value + change against the previous period)
 * ───────────────────────────────────────────────────────────── */

export function KpiCard({ kpi }: { kpi: ReportKpi }) {
  const isPct = kpi.format === 'percent';
  const toneCls =
    kpi.tone === 'good' ? 'text-[color:var(--green)]' :
    kpi.tone === 'bad'  ? 'text-[color:var(--red)]'   : 'text-[color:var(--muted)]';

  let delta: string | null = null;
  if (kpi.direction !== 'flat' && kpi.change !== null) {
    if (isPct)                       delta = `${Math.abs(kpi.change).toFixed(1)} pts`;
    else if (kpi.change_pct !== null) delta = `${Math.abs(kpi.change_pct).toFixed(1)}%`;
    else                              delta = 'new';
  }

  return (
    <div className="broadcast-card rounded-xl px-4 py-3 min-w-0">
      <div className="text-[11px] font-semibold uppercase tracking-[.05em] text-[color:var(--muted)] truncate" title={kpi.label}>{kpi.label}</div>
      <div className="mt-1 text-[22px] font-semibold leading-tight tracking-[-0.02em] text-[color:var(--text)] tabular-nums break-words">
        {formatReportValue(kpi.value, kpi.format)}
      </div>
      <div className={`mt-1 flex items-center gap-1.5 text-[12px] ${toneCls}`}>
        {delta ? (
          <>
            <span aria-hidden="true">{kpi.direction === 'up' ? '▲' : '▼'}</span>
            <span><span className="sr-only">{kpi.direction === 'up' ? 'Up ' : 'Down '}</span>{delta}</span>
          </>
        ) : (
          <span>{kpi.direction === 'flat' ? 'No change' : '—'}</span>
        )}
        <span className="text-[color:var(--muted)]">· was {formatReportValue(kpi.previous, kpi.format)}</span>
      </div>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
 * Trend chart: inline SVG, line (with area) or grouped bars
 * ───────────────────────────────────────────────────────────── */

const W = 600;
const H = 180;
const PAD_T = 8;
const PAD_B = 4;

export function TrendChart({ trend, interval }: { trend: ReportTrend; interval: string }) {
  const uid = useId().replace(/:/g, '');
  const series = trend.series;
  const dates  = series[0]?.points.map(p => p.date) ?? [];
  const n      = dates.length;

  const maxVal = Math.max(0, ...series.flatMap(s => s.points.map(p => p.value)));
  const top    = maxVal > 0 ? maxVal : 1;
  const y      = (v: number) => PAD_T + (H - PAD_T - PAD_B) * (1 - v / top);
  const x      = (i: number) => (n <= 1 ? W / 2 : (i / (n - 1)) * W);

  const empty = maxVal === 0;
  const total = (s: typeof series[number]) => s.points.reduce((a, p) => a + p.value, 0);
  const summary = series.map(s => `${s.label}: ${formatReportValue(total(s), trend.format === 'percent' || trend.format === 'decimal' ? 'decimal' : trend.format)} in total`).join('. ');

  const slot = n > 0 ? W / n : W;
  const barW = Math.max(1, (slot * 0.7) / Math.max(1, series.length));

  const tickIdx = n <= 1 ? [0] : n <= 3 ? [0, n - 1] : [0, Math.floor((n - 1) / 2), n - 1];

  return (
    <div className="broadcast-card rounded-xl p-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <h3 className="m-0 text-[14px] font-semibold text-[color:var(--text)]">{trend.label}</h3>
        {series.length > 1 && (
          <ul className="m-0 p-0 list-none flex gap-3 flex-wrap text-[12px] text-[color:var(--text2)]">
            {series.map((s, i) => (
              <li key={s.key} className="flex items-center gap-1.5">
                <span className="inline-block w-2.5 h-2.5 rounded-sm" style={{ background: SERIES_COLORS[i % SERIES_COLORS.length] }} aria-hidden="true" />
                {s.label}
              </li>
            ))}
          </ul>
        )}
      </div>

      {empty ? (
        <div className="h-[180px] grid place-items-center text-[13px] text-[color:var(--muted)]">Nothing to show for this period</div>
      ) : (
        <div className="mt-3 flex gap-2">
          <div className="flex flex-col justify-between text-[11px] text-[color:var(--muted)] tabular-nums text-right w-12 shrink-0 py-[2px]" aria-hidden="true">
            <span>{compact(top, trend.format)}</span>
            <span>{compact(top / 2, trend.format)}</span>
            <span>0</span>
          </div>

          <div className="min-w-0 flex-1">
            <svg viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" className="w-full h-[180px] block" role="img" aria-label={`${trend.label}. ${summary}`}>
              {[0, 0.5, 1].map(f => (
                <line key={f} x1={0} x2={W} y1={y(top * f)} y2={y(top * f)} stroke="var(--border)" strokeWidth={1} vectorEffect="non-scaling-stroke" strokeDasharray={f === 0 ? undefined : '3 4'} />
              ))}

              {trend.kind === 'bar'
                ? series.map((s, si) => s.points.map((p, i) => {
                    const bh = (H - PAD_T - PAD_B) * (p.value / top);
                    const bx = i * slot + slot * 0.15 + si * barW;
                    return p.value > 0
                      ? <rect key={`${s.key}${i}`} x={bx} y={H - PAD_B - bh} width={barW} height={bh} rx={1.5} fill={SERIES_COLORS[si % SERIES_COLORS.length]} />
                      : null;
                  }))
                : series.map((s, si) => {
                    const color = SERIES_COLORS[si % SERIES_COLORS.length];
                    const pts = s.points.map((p, i) => `${x(i)},${y(p.value)}`).join(' ');
                    return (
                      <g key={s.key}>
                        {series.length === 1 && n > 1 && (
                          <>
                            <defs>
                              <linearGradient id={`${uid}${si}`} x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor={color} stopOpacity={0.25} />
                                <stop offset="100%" stopColor={color} stopOpacity={0} />
                              </linearGradient>
                            </defs>
                            <polygon points={`0,${H - PAD_B} ${pts} ${W},${H - PAD_B}`} fill={`url(#${uid}${si})`} />
                          </>
                        )}
                        <polyline points={pts} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
                      </g>
                    );
                  })}

              {/* Hover targets: one per bucket, with the exact values as a native tooltip */}
              {dates.map((d, i) => (
                <rect key={d} x={i * slot} y={0} width={slot} height={H} fill="transparent">
                  <title>{`${bucketLabel(d, interval)}${series.map(s => `\n${s.label}: ${formatReportValue(s.points[i]?.value, trend.format)}`).join('')}`}</title>
                </rect>
              ))}
            </svg>

            <div className="relative h-4 mt-1 text-[11px] text-[color:var(--muted)]" aria-hidden="true">
              {tickIdx.map((i, k) => (
                <span key={i} className="absolute whitespace-nowrap"
                  style={{ left: `${(n <= 1 ? 50 : (i / (n - 1)) * 100)}%`, transform: k === 0 ? 'none' : k === tickIdx.length - 1 ? 'translateX(-100%)' : 'translateX(-50%)' }}>
                  {bucketLabel(dates[i], interval)}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
 * Breakdown: horizontal bars with value and share
 * ───────────────────────────────────────────────────────────── */

export function BreakdownCard({ breakdown }: { breakdown: ReportBreakdown }) {
  const max = Math.max(1, ...breakdown.rows.map(r => r.value));

  return (
    <div className="broadcast-card rounded-xl p-4">
      <h3 className="m-0 text-[14px] font-semibold text-[color:var(--text)]">{breakdown.label}</h3>
      <ul className="m-0 mt-3 p-0 list-none flex flex-col gap-2.5">
        {breakdown.rows.map(r => (
          <li key={r.label}>
            <div className="flex items-baseline justify-between gap-3 text-[13px]">
              <span className="text-[color:var(--text2)] truncate" title={r.label}>{r.label}</span>
              <span className="text-[color:var(--text)] tabular-nums whitespace-nowrap">
                {formatReportValue(r.value, breakdown.format)}
                <span className="text-[color:var(--muted)] text-[12px]"> · {r.share.toFixed(r.share % 1 === 0 ? 0 : 1)}%</span>
              </span>
            </div>
            <div className="mt-1 h-1.5 rounded-full bg-[color:var(--surface3)] overflow-hidden" aria-hidden="true">
              <div className="h-full rounded-full bg-[color:var(--green)]" style={{ width: `${Math.max(2, (r.value / max) * 100)}%` }} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}

/* ─────────────────────────────────────────────────────────────
 * Table
 * ───────────────────────────────────────────────────────────── */

export function ReportTableCard({ table }: { table: ReportTable }) {
  return (
    <div className="broadcast-card rounded-xl overflow-hidden">
      <h3 className="m-0 px-4 pt-4 pb-3 text-[14px] font-semibold text-[color:var(--text)]">{table.label}</h3>
      <div className="overflow-x-auto">
        <table className="w-full text-[13px]">
          <thead>
            <tr className="border-y border-[color:var(--border)]">
              {table.columns.map(c => {
                const num = c.format !== 'text' && c.format !== 'date' && c.format !== 'datetime';
                return (
                  <th key={c.key} scope="col" className={`px-4 py-2.5 text-[11px] font-semibold uppercase tracking-[.05em] text-[color:var(--muted)] whitespace-nowrap ${num ? 'text-right' : 'text-left'}`}>
                    {c.label}
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody>
            {table.rows.length === 0 ? (
              <tr><td colSpan={table.columns.length} className="px-4 py-6 text-center text-[color:var(--muted)]">No data for this period</td></tr>
            ) : table.rows.map((row, i) => (
              <tr key={i} className="border-b border-[color:var(--border)] last:border-0">
                {table.columns.map(c => {
                  const num = c.format !== 'text' && c.format !== 'date' && c.format !== 'datetime';
                  return (
                    <td key={c.key} className={`px-4 py-2.5 text-[color:var(--text)] ${num ? 'text-right tabular-nums whitespace-nowrap' : 'text-left'}`}>
                      {formatReportValue(row[c.key], c.format)}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
