'use client';

import { useEffect, useState, useMemo, type ReactNode } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  Line, BarChart, Bar, ComposedChart,
  XAxis, YAxis, CartesianGrid, Tooltip, Legend,
  ResponsiveContainer, PieChart, Pie, Cell, ReferenceLine,
} from 'recharts';
import { PageShell } from '@/components/ui';
import { useRoleGuard } from '@/lib/auth';
import { ROLES, getMatchAnalytics, type MatchAnalyticsData } from '@/lib/api';
import { useQuery, qk } from '@/lib/query';
import {
  Users, Eye, Play, CheckCircle2, TrendingUp, Tv, ArrowLeft,
  RefreshCw, Clock, Globe,
} from 'lucide-react';

// ─── palette ─────────────────────────────────────────────────
const GREEN  = '#0a8f52';
const BLUE   = '#1a5fd4';
const GOLD   = '#c47f00';
const RED    = '#c0291d';
const PURPLE = '#7c3aed';
const TEAL   = '#0891b2';
const MUTED  = '#6b7280';
const PIE_COLORS = [BLUE, GREEN, GOLD, RED, PURPLE, TEAL, '#ec4899', '#f97316'];

// ─── types ───────────────────────────────────────────────────
// MatchAnalyticsData is the canonical type defined in lib/api.ts
// and used here as a local alias for readability.
type MatchAnalytics = MatchAnalyticsData;

// ─── helpers ─────────────────────────────────────────────────
const fmt = (n: number) =>
  n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` :
  n >= 1_000     ? `${(n / 1_000).toFixed(1)}K`      : String(n);

const fmtTime = (secs: number) => {
  if (secs < 60) return `${Math.round(secs)}s`;
  return `${Math.floor(secs / 60)}m ${Math.round(secs % 60)}s`;
};

// ─── shared sub-components ───────────────────────────────────

function KpiCard({
  label, value, sub, icon, color,
}: {
  label: string; value: string; sub?: string;
  icon: ReactNode; color: string;
}) {
  return (
    <div className="stat-card-gradient rounded-xl p-4 sm:p-5 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-[.05em] text-[color:var(--muted)]">
          {label}
        </span>
        <span className="w-9 h-9 rounded-lg grid place-items-center"
          style={{ background: color + '22', color }}>
          {icon}
        </span>
      </div>
      <div className="text-[28px] font-bold leading-none tracking-[-0.03em]" style={{ color }}>
        {value}
      </div>
      {sub && <div className="text-[11px] text-[color:var(--muted)]">{sub}</div>}
    </div>
  );
}

function SectionTitle({ children }: { children: ReactNode }) {
  return (
    <div className="text-[13px] font-semibold text-[color:var(--text)] mb-4">{children}</div>
  );
}

type CTP = {
  active?: boolean;
  payload?: Array<{ name: string; value: unknown; color: string }>;
  label?: string;
};
function ChartTooltip({ active, payload, label }: CTP) {
  if (!active || !payload?.length) return null;
  return (
    <div className="bg-[color:var(--surface)] border border-[color:var(--border)] rounded-lg px-3 py-2.5 shadow-xl text-[12px]">
      <div className="font-semibold text-[color:var(--muted)] mb-1.5">{label}</div>
      {payload.map((p, i) => (
        <div key={i} className="flex items-center gap-2">
          <div className="w-2 h-2 rounded-full" style={{ background: p.color }} />
          <span className="text-[color:var(--text2)] capitalize">{p.name}:</span>
          <span className="font-semibold text-[color:var(--text)]">
            {((p.value as number) ?? 0).toLocaleString()}
          </span>
        </div>
      ))}
    </div>
  );
}

function PieCard({
  title, data, colors = PIE_COLORS,
}: {
  title: string;
  data: { name: string; value: number }[];
  colors?: string[];
}) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div className="broadcast-card rounded-lg p-4">
      <SectionTitle>{title}</SectionTitle>
      {total === 0 ? (
        <div className="h-36 flex items-center justify-center text-[color:var(--muted)] text-[13px]">
          No data yet
        </div>
      ) : (
        <>
          <ResponsiveContainer width="100%" height={160}>
            <PieChart>
              <Pie data={data} cx="50%" cy="50%" outerRadius={60}
                dataKey="value" nameKey="name">
                {data.map((_, i) => <Cell key={i} fill={colors[i % colors.length]} />)}
              </Pie>
              <Tooltip formatter={(v: unknown) => [(v as number).toLocaleString(), '']} />
              <Legend iconType="circle" iconSize={8}
                formatter={(v) => (
                  <span className="text-[11px] text-[color:var(--muted)]">{v}</span>
                )} />
            </PieChart>
          </ResponsiveContainer>
          <div className="flex flex-col gap-1.5 mt-2">
            {data.map((d, i) => (
              <div key={d.name} className="flex items-center justify-between text-[12px]">
                <div className="flex items-center gap-2">
                  <div className="w-2 h-2 rounded-full shrink-0"
                    style={{ background: colors[i % colors.length] }} />
                  <span className="text-[color:var(--text2)]">{d.name}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-[color:var(--text)]">
                    {d.value.toLocaleString()}
                  </span>
                  <span className="text-[color:var(--muted)] w-9 text-right">
                    {total > 0 ? Math.round(d.value / total * 100) : 0}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

function Skeleton({ className = '' }: { className?: string }) {
  return <div className={`animate-pulse bg-[color:var(--surface2)] rounded-lg ${className}`} />;
}

function LoadingSkeleton() {
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[0,1,2,3].map(i => <Skeleton key={i} className="h-24" />)}
      </div>
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[0,1,2,3].map(i => <Skeleton key={i} className="h-24" />)}
      </div>
      <Skeleton className="h-72" />
      <div className="grid gap-4 md:grid-cols-2">
        <Skeleton className="h-56" />
        <Skeleton className="h-56" />
      </div>
      <div className="grid gap-4 md:grid-cols-3">
        <Skeleton className="h-52" />
        <Skeleton className="h-52" />
        <Skeleton className="h-52" />
      </div>
    </div>
  );
}

// getMatchAnalytics is imported from @/lib/api — it uses the shared
// apiFetch helper (BASE_URL env var + Bearer token from getAuthToken).

// ─── Page ─────────────────────────────────────────────────────
export default function MatchAnalyticsPage() {
  useRoleGuard([ROLES.BROADCASTER, ROLES.SUPERADMIN, ROLES.ADMIN_CONTENT, ROLES.ADMIN]);

  const params   = useParams();
  const router   = useRouter();
  const matchId  = params.id as string;

  // Cached per match: reopening a match's analytics is instant; live matches refresh every 30s.
  const q = useQuery(qk.matchAnalytics(matchId), () => getMatchAnalytics(matchId), { staleTime: 30_000 });
  const data = (q.data as unknown as MatchAnalytics | undefined) ?? null;
  const loading = q.isLoading || q.isFetching;
  const error = q.error ? (q.error.message || 'Failed to load match analytics') : '';
  const lastFetched = q.updatedAt ? new Date(q.updatedAt) : null;
  const load = () => { q.refetch(); };

  useEffect(() => {
    if (data?.overview?.status !== 'live') return;
    const interval = setInterval(() => { q.refetch(); }, 30_000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [data?.overview?.status, matchId]);

  // ── Derived data ──────────────────────────────────────────────
  const ov  = data?.overview;
  const vw  = data?.views;
  const ads = data?.ads;

  // Audience is shown per platform; platforms are never added together.
  const platforms = useMemo(() => Object.keys(data?.views?.platforms ?? {}), [data]);
  const [picked, setPicked] = useState<string | null>(null);
  const ap = picked && platforms.includes(picked) ? picked : (platforms[0] ?? null);
  const platColor = (name: string) => PIE_COLORS[Math.max(0, platforms.indexOf(name)) % PIE_COLORS.length];
  const pv = ap ? vw?.platforms[ap] : undefined;
  const eng = (ap && data?.engagement?.[ap]) || [];
  const peaks = (ap && data?.peak_minutes?.[ap]) || [];

  // One row per match minute: a value per platform, plus ad impressions at that minute.
  const combinedTimeline = useMemo(() => {
    if (!data) return [];
    const adMap = new Map(data.ad_timeline.map(r => [r.minute, r.impressions]));
    const rows = new Map<number, Record<string, number>>();
    for (const [plat, pts] of Object.entries(data.timeline ?? {})) {
      for (const pt of pts) {
        const row = rows.get(pt.minute) ?? { minute: pt.minute };
        row[plat] = pt.concurrent;
        rows.set(pt.minute, row);
      }
    }
    return [...rows.values()]
      .sort((x, y) => x.minute - y.minute)
      .map(r => ({ ...r, ad_impressions: adMap.get(r.minute) ?? 0 }));
  }, [data]);

  // Device pie data
  const devicePie = useMemo(() =>
    Object.entries(data?.device_split.devices ?? {})
      .filter(([, v]) => v > 0)
      .map(([name, value]) => ({ name: name.charAt(0).toUpperCase() + name.slice(1), value })),
  [data]);

  const browserPie = useMemo(() =>
    Object.entries(data?.device_split.browsers ?? {})
      .filter(([, v]) => v > 0)
      .map(([name, value]) => ({ name, value })),
  [data]);

  const platformPie = useMemo(() =>
    Object.entries(ads?.by_platform ?? {})
      .filter(([, v]) => v > 0)
      .map(([name, value]) => ({ name, value: value as number })),
  [ads]);

  // Period breakdown (impressions only)
  const periodData = useMemo(() => {
    const raw = ads?.by_period ?? [];
    const buckets: Record<string, { period: string; impressions: number; plays: number; completions: number }> = {};
    raw.forEach(r => {
      if (!buckets[r.period]) buckets[r.period] = { period: r.period, impressions: 0, plays: 0, completions: 0 };
      if (r.event_type === 'injected')  buckets[r.period].impressions += r.count;
      if (r.event_type === 'played')    buckets[r.period].plays       += r.count;
      if (r.event_type === 'completed') buckets[r.period].completions += r.count;
    });
    return Object.values(buckets);
  }, [ads]);

  const isLive = data?.overview.status === 'live';

  // ── Render ────────────────────────────────────────────────────
  return (
    <PageShell title="Match Analytics">
      <div className="fluid-pad flex flex-col gap-3 pb-10 sm:gap-4">

        {/* Header */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div className="flex items-center gap-3">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-[20px] font-semibold tracking-[-0.03em] text-[color:var(--text)]">
                  {ov ? `${ov.home_club || '—'} vs ${ov.away_club || '—'}` : 'Match Analytics'}
                </h1>
                {isLive && (
                  <span className="flex items-center gap-1 px-2 py-0.5 rounded-full bg-red-500/10 border border-red-500/30 text-[10px] font-bold uppercase text-red-400">
                    <span className="w-1.5 h-1.5 rounded-full bg-red-400 animate-pulse" />
                    Live
                  </span>
                )}
              </div>
              {ov && (
                <div className="text-[12px] text-[color:var(--muted)] mt-0.5">
                  {ov.league} · {new Date(ov.match_date).toLocaleDateString('en-GB', { day:'numeric', month:'short', year:'numeric' })}
                  {lastFetched && (
                    <span className="ml-2 opacity-60">· Updated {lastFetched.toLocaleTimeString()}</span>
                  )}
                </div>
              )}
            </div>
          </div>
          <button type="button" onClick={load} aria-label="Refresh"
            className="flex items-center gap-2 px-4 h-9 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[13px] font-medium cursor-pointer hover:bg-[color:var(--surface3)] transition-colors">
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
            Refresh
          </button>
        </div>

        {/* Score banner */}
        {ov && (
          <div className="broadcast-card rounded-xl px-5 py-4 flex items-center justify-between gap-4">
            <div className="text-[15px] font-semibold text-[color:var(--text)] truncate">{ov.home_club || '—'}</div>
            <div className="flex flex-col items-center gap-1 shrink-0">
              <div className="flex items-center gap-3">
                <span className="text-[32px] font-bold text-[color:var(--text)] leading-none">{ov.home_score}</span>
                <span className="text-[14px] text-[color:var(--muted)]">–</span>
                <span className="text-[32px] font-bold text-[color:var(--text)] leading-none">{ov.away_score}</span>
              </div>
              <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full
                ${ov.status === 'live'      ? 'bg-green-500/10 text-green-400'  :
                  ov.status === 'finished'  ? 'bg-gray-500/10 text-gray-400'   :
                  'bg-blue-500/10 text-blue-400'}`}>
                {ov.status}
              </span>
            </div>
            <div className="text-[15px] font-semibold text-[color:var(--text)] truncate text-right">{ov.away_club || '—'}</div>
          </div>
        )}

        {error && (
          <div role="alert" className="px-4 py-3 rounded-xl border border-red-500/30 bg-red-500/[.08] text-[color:var(--red)] text-[13px]">
            {error}
          </div>
        )}

        {loading && !data ? (
          <LoadingSkeleton />
        ) : !data ? null : (
          <>
            {/* ── Audience per platform (never added together) ────── */}
            {platforms.length === 0 ? (
              <div className="broadcast-card rounded-lg p-4 text-[13px] text-[color:var(--muted)]">
                No audience data yet. Viewer counts appear here once the stream reports them, shown separately for each platform.
              </div>
            ) : platforms.map(name => {
              const v = vw!.platforms[name];
              const busiest = v.second_half_peak > v.first_half_peak ? 'Busiest in 2nd half'
                : v.first_half_peak > 0 ? 'Busiest in 1st half' : undefined;
              return (
                <div key={name} className="flex flex-col gap-2">
                  <div className="flex items-center gap-2 text-[13px] font-semibold text-[color:var(--text)] capitalize">
                    <span className="w-2.5 h-2.5 rounded-full" style={{ background: platColor(name) }} />
                    {name}
                  </div>
                  <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                    <KpiCard label="Peak concurrent" value={fmt(v.peak_concurrent)} icon={<TrendingUp size={14}/>} color={GOLD}
                      sub={v.peak_minute != null ? `at ${v.peak_minute}'` : undefined} />
                    <KpiCard label="Average concurrent" value={fmt(v.avg_concurrent)} icon={<Users size={14}/>} color={GREEN}
                      sub={busiest} />
                    <KpiCard label="Total views" value={v.total_views != null ? fmt(v.total_views) : '—'} icon={<Eye size={14}/>} color={BLUE}
                      sub={v.total_views != null ? `as reported by ${name}` : `${name} has not reported a total yet`} />
                    <KpiCard label="Peak by half" value={`${fmt(v.first_half_peak)} / ${fmt(v.second_half_peak)}`} icon={<Globe size={14}/>} color={MUTED}
                      sub={v.extra_time_peak > 0 ? `1st / 2nd half · extra time ${fmt(v.extra_time_peak)}` : '1st / 2nd half'} />
                  </div>
                </div>
              );
            })}

            {/* ── KPI row 2: ads ──────────────────────────────────── */}
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              <KpiCard label="Ad impressions"   value={fmt(ads!.impressions)}            icon={<Tv size={14}/>}           color={PURPLE} sub={`${fmt(ads!.plays)} played`} />
              <KpiCard label="Ad plays"         value={fmt(ads!.plays)}                  icon={<Play size={14}/>}         color={TEAL}   sub={`${fmt(ads!.completed)} completed`} />
              <KpiCard label="Completion rate"  value={`${ads!.completion_rate_pct}%`}   icon={<CheckCircle2 size={14}/>} color={GREEN}  sub={`${ads!.play_rate_pct}% play rate`} />
              <KpiCard label="Total watch time" value={fmtTime(ads!.total_play_time_secs)} icon={<Clock size={14}/>}     color={GOLD}   sub="ads watched" />
            </div>

            {/* ── Viewer timeline with ad events overlay ──────────── */}
            {combinedTimeline.length > 0 && (
              <div className="broadcast-card rounded-lg p-4">
                <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
                  <div>
                    <SectionTitle>Viewer timeline</SectionTitle>
                    <div className="text-[12px] text-[color:var(--muted)] -mt-3">
                      Concurrent viewers on each platform, and ad injections, at each match minute
                    </div>
                  </div>
                  <div className="flex items-center gap-3 text-[11px] text-[color:var(--muted)]">
                    {platforms.map(name => (
                      <div key={name} className="flex items-center gap-1.5 capitalize">
                        <div className="w-3 h-0.5 rounded" style={{ background: platColor(name) }} />
                        {name}
                      </div>
                    ))}
                    <div className="flex items-center gap-1.5">
                      <div className="w-3 h-2 rounded" style={{ background: GOLD + '80' }} />
                      Ad impressions
                    </div>
                  </div>
                </div>
                <ResponsiveContainer width="100%" height={260}>
                  <ComposedChart data={combinedTimeline} margin={{ top:4, right:4, bottom:0, left:0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,.06)" />
                    <XAxis dataKey="minute" tick={{ fontSize:10, fill:MUTED }}
                      tickLine={false} axisLine={false}
                      tickFormatter={m => `${m}'`} interval={4} />
                    <YAxis yAxisId="viewers" tick={{ fontSize:10, fill:MUTED }}
                      tickLine={false} axisLine={false} width={32} />
                    <YAxis yAxisId="ads" orientation="right" tick={{ fontSize:10, fill:MUTED }}
                      tickLine={false} axisLine={false} width={28} />
                    <Tooltip content={<ChartTooltip />}
                      labelFormatter={m => `Minute ${m}`} />
                    {/* HT reference line at minute 45 */}
                    <ReferenceLine yAxisId="viewers" x={45}
                      stroke={MUTED} strokeDasharray="4 2" label={{ value:'HT', fill:MUTED, fontSize:10 }} />
                    {platforms.map(name => (
                      <Line key={name} yAxisId="viewers" type="monotone" dataKey={name} name={name}
                        stroke={platColor(name)} strokeWidth={2} dot={false} connectNulls />
                    ))}
                    <Bar yAxisId="ads" dataKey="ad_impressions" name="Ad impressions"
                      fill={GOLD} fillOpacity={0.7} radius={[2,2,0,0]} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* ── Engagement by match segment + peak minutes (one platform at a time) ── */}
            {platforms.length > 1 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[12px] text-[color:var(--muted)]">Platform</span>
                {platforms.map(name => (
                  <button key={name} type="button" onClick={() => setPicked(name)}
                    className={`px-3 py-1 rounded-full text-[12px] font-semibold capitalize border transition-colors ${
                      name === ap ? 'text-white border-transparent' : 'text-[color:var(--muted)] border-[color:var(--border)]'}`}
                    style={name === ap ? { background: platColor(name) } : undefined}>
                    {name}
                  </button>
                ))}
              </div>
            )}
            <div className="grid gap-4 md:grid-cols-2">
              <div className="broadcast-card rounded-lg p-4">
                <SectionTitle>{ap ? `${ap.charAt(0).toUpperCase()}${ap.slice(1)}: ` : ''}peak concurrent viewers by match segment</SectionTitle>
                <ResponsiveContainer width="100%" height={220}>
                  <BarChart data={eng} margin={{ top:4, right:4, bottom:0, left:0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,.06)" />
                    <XAxis dataKey="segment" tick={{ fontSize:10, fill:MUTED }} tickLine={false} axisLine={false} />
                    <YAxis tick={{ fontSize:10, fill:MUTED }} tickLine={false} axisLine={false} width={32} />
                    <Tooltip content={<ChartTooltip />} />
                    <Bar dataKey="concurrent" name="Concurrent viewers" radius={[3,3,0,0]}>
                      {eng.map((d, i) => {
                        const max = Math.max(...eng.map(x => x.concurrent), 1);
                        const alpha = 0.4 + (d.concurrent / max) * 0.6;
                        return <Cell key={i} fill={BLUE} fillOpacity={alpha} />;
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
                {/* First/second half summary */}
                <div className="grid grid-cols-3 gap-2 mt-3">
                  {[
                    { label: '1st half peak',  value: fmt(pv?.first_half_peak ?? 0),  color: BLUE  },
                    { label: '2nd half peak',  value: fmt(pv?.second_half_peak ?? 0), color: GREEN },
                    { label: 'Extra time peak', value: fmt(pv?.extra_time_peak ?? 0),  color: GOLD  },
                  ].map(({ label, value, color }) => (
                    <div key={label} className="text-center py-2 rounded-lg bg-[color:var(--surface2)]">
                      <div className="text-[15px] font-bold" style={{ color }}>{value}</div>
                      <div className="text-[10px] text-[color:var(--muted)]">{label}</div>
                    </div>
                  ))}
                </div>
              </div>

              <div className="broadcast-card rounded-lg p-4">
                <SectionTitle>{ap ? `${ap.charAt(0).toUpperCase()}${ap.slice(1)}: ` : ''}peak minutes</SectionTitle>
                <div className="flex flex-col gap-0.5">
                  {peaks.map((r, idx) => {
                    const pct = (pv?.peak_concurrent ?? 0) > 0 ? Math.round(r.concurrent / pv!.peak_concurrent * 100) : 0;
                    const colors = [GOLD, BLUE, GREEN, PURPLE, TEAL];
                    return (
                      <div key={r.minute} className="flex items-center gap-3 py-2 border-b border-[color:var(--border)] last:border-0">
                        <div className="flex items-center gap-2 w-24 shrink-0">
                          <span className="text-[color:var(--muted)] text-[11px] w-4">{idx + 1}</span>
                          <span className="text-[13px] font-bold text-[color:var(--text)]">{r.minute}&apos;</span>
                          {r.minute === 45 && <span className="text-[10px] text-[color:var(--muted)]">HT</span>}
                          {r.minute === 90 && <span className="text-[10px] text-[color:var(--muted)]">FT</span>}
                        </div>
                        <div className="flex-1 relative h-2 rounded-full overflow-hidden bg-[color:var(--surface3)]">
                          <div className="absolute left-0 top-0 h-full rounded-full transition-all"
                            style={{ width: `${pct}%`, background: colors[idx] }} />
                        </div>
                        <span className="text-[12px] font-semibold text-[color:var(--text)] w-14 text-right shrink-0">
                          {fmt(r.concurrent)}
                        </span>
                      </div>
                    );
                  })}
                  {peaks.length === 0 && (
                    <div className="py-6 text-center text-[color:var(--muted)] text-[13px]">No minute data yet</div>
                  )}
                </div>
              </div>
            </div>

            {/* ── Ad period breakdown ──────────────────────────────── */}
            {periodData.length > 0 && (
              <div className="broadcast-card rounded-lg p-4">
                <SectionTitle>Ad performance by match period</SectionTitle>
                <ResponsiveContainer width="100%" height={200}>
                  <BarChart data={periodData} margin={{ top:4, right:4, bottom:0, left:0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,.06)" />
                    <XAxis dataKey="period" tick={{ fontSize:10, fill:MUTED }} tickLine={false} axisLine={false} />
                    <YAxis tick={{ fontSize:10, fill:MUTED }} tickLine={false} axisLine={false} width={32} />
                    <Tooltip content={<ChartTooltip />} />
                    <Legend iconType="circle" iconSize={8}
                      formatter={(v) => <span className="text-[11px] text-[color:var(--muted)] capitalize">{v}</span>} />
                    <Bar dataKey="impressions" name="Impressions" fill={BLUE}   radius={[3,3,0,0]} />
                    <Bar dataKey="plays"       name="Plays"       fill={GREEN}  radius={[3,3,0,0]} />
                    <Bar dataKey="completions" name="Completions" fill={GOLD}   radius={[3,3,0,0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}

            {/* ── Device / browser / platform pies ────────────────── */}
            <div className="grid gap-4 md:grid-cols-3">
              <PieCard title="Device types"    data={devicePie}   />
              <PieCard title="Browsers"        data={browserPie}  />
              <PieCard title="Streaming platform" data={platformPie} />
            </div>

            {/* ── Ad funnel summary card ───────────────────────────── */}
            <div className="broadcast-card rounded-lg p-4">
              <SectionTitle>Ad engagement funnel</SectionTitle>
              <div className="grid grid-cols-3 gap-3 sm:grid-cols-6">
                {[
                  { label: 'Impressions',      value: ads!.impressions, color: BLUE   },
                  { label: 'Plays',            value: ads!.plays,       color: GREEN  },
                  { label: 'Completions',      value: ads!.completed,   color: GOLD   },
                  { label: 'Play rate',        value: `${ads!.play_rate_pct}%`,        color: TEAL,   raw: true },
                  { label: 'Completion rate',  value: `${ads!.completion_rate_pct}%`,  color: PURPLE, raw: true },
                  { label: 'Watch time',       value: fmtTime(ads!.total_play_time_secs), color: RED, raw: true },
                ].map(({ label, value, color, raw }) => (
                  <div key={label} className="flex flex-col items-center gap-1 py-3 rounded-xl bg-[color:var(--surface2)]">
                    <div className="text-[18px] font-bold leading-none"
                      style={{ color }}>
                      {raw ? value : fmt(value as number)}
                    </div>
                    <div className="text-[10px] font-medium text-[color:var(--muted)] text-center leading-tight">{label}</div>
                  </div>
                ))}
              </div>
            </div>

          </>
        )}
      </div>
    </PageShell>
  );
}