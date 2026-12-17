'use client';

import { useCallback, useEffect, useMemo } from 'react';
import { useQuery } from '@/lib/query';
import { useViewState } from '@/lib/view-state';
import {
  AreaChart, Area, BarChart, Bar, LineChart, Line,
  RadialBarChart, RadialBar,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from 'recharts';
import {
  BarChart3, Eye, Play, CheckCircle2, Clock, Users,
  TrendingUp, Video, Image as ImageIcon, Loader2,
  Globe, Activity,
} from 'lucide-react';
import {
  getAdvertisementAnalytics,
  type AdvertisementData,
} from '@/lib/api';

// ─── palette ─────────────────────────────────────────────────
const BLUE   = '#1a5fd4';
const GREEN  = '#0a8f52';
const GOLD   = '#c47f00';
const RED    = '#c0291d';
const PURPLE = '#7c3aed';
const TEAL   = '#0891b2';
const MUTED  = '#6b7280';
const PIE_COLORS = [BLUE, GREEN, GOLD, RED, PURPLE, TEAL, '#ec4899', '#f97316'];

const fmt = (n: number) =>
  n >= 1_000_000 ? `${(n/1_000_000).toFixed(1)}M` :
  n >= 1_000     ? `${(n/1_000).toFixed(1)}K`      : String(n);

// ─── rich analytics shape from updated backend ───────────────
interface RichAdAnalytics {
  plays:                  number;
  matches:                number;
  by_period:              Record<string, number>;
  plays_per_day:          { date: string; count: number }[];
  audience_by_platform:   Record<string, { plays: number; avg_concurrent: number; peak_concurrent: number }>;
  plays_without_audience: number;
  by_match:            Record<string, number>;
  match_labels?:       Record<string, string>;
  // Is the money doing the work
  reach?: {
    matches: number;
    total:   number;                       // not de-duplicated across matches or platforms
    basis:   'concurrent_at_play' | 'none';
    plays_without_audience: number;
    by_platform: Record<string, { viewers: number; matches: number; basis: string }>;
    by_match: { match_id: string; label: string; match_date: string | null; viewers: number }[];
  };
  spend?: { currency: string; total: number; general: number; match_bids: number; league_bids: number; pending: number };
  efficiency?: {
    cost_per_viewer:         number | null;
    cost_per_1000_viewers:   number | null;
    cost_per_play:           number | null;
  };
}

// ─── sub-components ──────────────────────────────────────────
function StatCard({
  label, value, sub, icon, color,
}: {
  label: string; value: string; sub?: string; icon: React.ReactNode; color: string;
}) {
  return (
    <div className="broadcast-card rounded-lg p-4 flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold uppercase tracking-[.05em] text-[color:var(--muted)]">{label}</span>
        <span className="w-7 h-7 rounded-lg grid place-items-center" style={{ background: color + '22', color }}>
          {icon}
        </span>
      </div>
      <div className="text-[26px] font-bold leading-none tracking-[-0.03em]" style={{ color }}>{value}</div>
      {sub && <div className="text-[11px] text-[color:var(--muted)]">{sub}</div>}
    </div>
  );
}

function SectionTitle({ children }: { children: React.ReactNode }) {
  return <div className="text-[13px] font-semibold text-[color:var(--text)] mb-4">{children}</div>;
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
  title, data,
}: {
  title: string; data: { name: string; value: number }[];
}) {
  const total = data.reduce((s, d) => s + d.value, 0);
  return (
    <div className="broadcast-card rounded-lg p-4">
      <SectionTitle>{title}</SectionTitle>
      {total === 0 ? (
        <div className="h-36 flex items-center justify-center text-[color:var(--muted)] text-[13px]">No data yet</div>
      ) : (
        <>
          <ResponsiveContainer width="100%" height={160}>
            <PieChart>
              <Pie data={data} cx="50%" cy="50%" outerRadius={60} dataKey="value" nameKey="name">
                {data.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
              </Pie>
              <Tooltip formatter={(v: unknown) => [(v as number).toLocaleString(), '']} />
              <Legend iconType="circle" iconSize={8}
                formatter={(v) => <span className="text-[11px] text-[color:var(--muted)]">{v}</span>} />
            </PieChart>
          </ResponsiveContainer>
          <div className="flex flex-col gap-1 mt-1">
            {data.map((d, i) => (
              <div key={d.name} className="flex items-center justify-between text-[12px]">
                <div className="flex items-center gap-1.5">
                  <div className="w-2 h-2 rounded-full" style={{ background: PIE_COLORS[i % PIE_COLORS.length] }} />
                  <span className="text-[color:var(--text2)]">{d.name}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-semibold text-[color:var(--text)]">{d.value.toLocaleString()}</span>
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

// ─── Main analytics panel ─────────────────────────────────────
export function AdvertiserAnalyticsPanel({ ads, single = false }: { ads: AdvertisementData[]; single?: boolean }) {
  // Selected ad is remembered; each ad's analytics are cached, so switching back and forth is instant.
  // `single`: the page is already about one ad, so there is no campaign picker.
  const [viewId, setViewId] = useViewState<string | null>('ads:analytics:selected', null);
  const selectedId = single ? (ads[0]?.id ?? null) : viewId;
  const setSelectedId = single ? () => {} : setViewId;
  const q = useQuery(selectedId ? `ad-analytics:${selectedId}` : null, () => getAdvertisementAnalytics(selectedId!), { staleTime: 60_000 });
  const data = (q.data as unknown as RichAdAnalytics | undefined) ?? null;
  const loading = q.isLoading;

  const selectedAd = useMemo(
    () => ads.find(a => a.id === selectedId) ?? null,
    [ads, selectedId],
  );

  const loadAnalytics = useCallback((id: string) => setSelectedId(id), [setSelectedId]);

  // Auto-select the first ad (also when the remembered one no longer exists)
  useEffect(() => {
    if (!single && ads.length > 0 && (!selectedId || !ads.some(a => a.id === selectedId))) {
      loadAnalytics(ads[0].id);
    }
  }, [ads, selectedId, loadAnalytics, single]);

  if (ads.length === 0) {
    return (
      <div className="broadcast-card rounded-lg p-10 text-center text-[color:var(--muted)]">
        <BarChart3 size={36} className="mx-auto mb-3 opacity-40" />
        <p className="font-semibold text-[color:var(--text)] mb-1">No data yet</p>
        <p className="text-[13px]">Create a campaign to start tracking performance</p>
      </div>
    );
  }

  // Build derived data for charts
  const plays        = data?.plays ?? 0;

  const periodPie = Object.entries(data?.by_period ?? {})
    .map(([name, value]) => ({ name, value: value as number }));

  // Audience while the ad played, per platform (never added together).
  const platformPie = Object.entries(data?.reach?.by_platform ?? {})
    .map(([name, p]) => ({ name, value: p.viewers }));

  const perDay = (data?.plays_per_day ?? []);

  const reach = data?.reach;
  const spend = data?.spend;
  const eff   = data?.efficiency;
  const money = (n: number | null | undefined, dp = 0) =>
    n == null ? '—' : `${spend?.currency ?? 'KES'} ${n.toLocaleString(undefined, { minimumFractionDigits: dp, maximumFractionDigits: dp })}`;
  const fmtTime = (secs: number) => {
    if (secs < 60) return `${Math.round(secs)}s`;
    return `${Math.floor(secs / 60)}m ${Math.round(secs % 60)}s`;
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Campaign selector */}
      {!single && <div className="flex flex-wrap gap-2">
        {ads.map(ad => (
          <button key={ad.id} type="button" onClick={() => loadAnalytics(ad.id)}
            className={`flex items-center gap-2 px-3 h-8 rounded-lg text-[12px] font-medium cursor-pointer border transition-colors
              ${selectedId === ad.id
                ? 'border-green-500/40 bg-green-500/[.08] text-[color:var(--green)]'
                : 'border-[color:var(--border)] bg-[color:var(--surface2)] text-[color:var(--muted)] hover:text-[color:var(--text)]'}`}>
            {ad.file_type === 'video' ? <Video size={12}/> : <ImageIcon size={12}/>}
            <span className="max-w-[140px] truncate">{ad.title}</span>
            {selectedId === ad.id && loading && <Loader2 size={11} className="animate-spin" />}
          </button>
        ))}
      </div>}

      {loading ? (
        <div className="flex flex-col gap-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[0,1,2,3].map(i => <div key={i} className="h-24 rounded-lg bg-[color:var(--surface2)] animate-pulse" />)}
          </div>
          <div className="h-64 rounded-lg bg-[color:var(--surface2)] animate-pulse" />
        </div>
      ) : !data ? (
        <div className="broadcast-card rounded-lg p-8 text-center text-[color:var(--muted)] text-[13px]">
          {selectedId ? 'No analytics data available yet for this campaign' : 'Select a campaign above to view analytics'}
        </div>
      ) : (
        <>
          {/* Selected campaign info */}
          {selectedAd && (
            <div className="flex items-center gap-3 px-4 py-3 rounded-lg bg-[color:var(--surface2)] border border-[color:var(--border)]">
              <div className="w-8 h-8 rounded-lg bg-[color:var(--surface3)] grid place-items-center text-[color:var(--muted)]">
                {selectedAd.file_type === 'video' ? <Video size={15}/> : <ImageIcon size={15}/>}
              </div>
              <div>
                <div className="text-[13px] font-semibold text-[color:var(--text)]">{selectedAd.title}</div>
                <div className="text-[11px] text-[color:var(--muted)]">
                  {selectedAd.file_type} · {selectedAd.duration}s ·{' '}
                  {selectedAd.periods?.length ? selectedAd.periods.map(p => p.replace('_', ' ')).join(', ') : (selectedAd.period ?? 'All slots')} ·{' '}
                  <span className={`font-semibold ${selectedAd.status === 'active' ? 'text-green-400' : 'text-[color:var(--muted)]'}`}>
                    {selectedAd.status}
                  </span>
                </div>
              </div>
            </div>
          )}

          {/* The ad itself */}
          {selectedAd?.file_url && (
            <div className="broadcast-card rounded-lg p-4">
              <SectionTitle>Your ad</SectionTitle>
              {selectedAd.file_type === 'video'
                ? <video key={selectedAd.id} src={selectedAd.file_url} controls playsInline preload="metadata" className="w-full max-h-[360px] rounded-lg bg-black" />
                : <img src={selectedAd.file_url} alt={selectedAd.title} className="max-w-full max-h-[360px] mx-auto rounded-lg object-contain" />}
            </div>
          )}

          {/* Is the money doing the work? */}
          {reach && spend && eff && (
            <div className="broadcast-card rounded-lg p-4 flex flex-col gap-4">
              <div>
                <SectionTitle>Is your money doing the work?</SectionTitle>
                <p className="text-[12px] text-[color:var(--muted)] -mt-2 mb-0">
                  What this campaign cost, how many viewers it reached across the matches it ran in, and what each viewer cost you.
                </p>
              </div>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <StatCard label="Amount spent" value={money(spend.total)} icon={<TrendingUp size={14}/>} color={GOLD}
                  sub={spend.pending > 0 ? `plus ${money(spend.pending)} awaiting a bid result` : 'paid and not refunded'} />
                <StatCard label="Total reach" value={fmt(reach.total)} icon={<Users size={14}/>} color={BLUE}
                  sub={`viewers across ${reach.matches} ${reach.matches === 1 ? 'match' : 'matches'}`} />
                <StatCard label="Cost per viewer" value={money(eff.cost_per_viewer, 2)} icon={<Eye size={14}/>} color={GREEN}
                  sub={eff.cost_per_1000_viewers != null ? `${money(eff.cost_per_1000_viewers, 2)} per 1,000 viewers` : 'needs spend and reach'} />
                <StatCard label="Cost per ad play" value={money(eff.cost_per_play, 2)} icon={<CheckCircle2 size={14}/>} color={PURPLE}
                  sub={spend.total > 0 && plays > 0 ? `${money(spend.total)} ÷ ${plays.toLocaleString()} plays` : 'spend ÷ times played'} />
              </div>
              {reach.total === 0 ? (
                <div className="text-[13px] text-[color:var(--muted)]">
                  No audience has been recorded yet for the matches this ad ran in, so cost per viewer cannot be worked out.
                </div>
              ) : (
                <>
                  <div className="grid gap-4 md:grid-cols-2">
                    <div>
                      <div className="text-[12px] font-semibold text-[color:var(--text)] mb-2">Reach by platform</div>
                      <div className="flex flex-col gap-1.5">
                        {Object.entries(reach.by_platform).map(([name, p]) => (
                          <div key={name} className="flex items-center justify-between text-[12px]">
                            <span className="text-[color:var(--text2)] capitalize">{name} <span className="text-[color:var(--muted)]">· {p.matches} {p.matches === 1 ? 'match' : 'matches'}</span></span>
                            <span className="font-semibold text-[color:var(--text)]">{p.viewers.toLocaleString()}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div>
                      <div className="text-[12px] font-semibold text-[color:var(--text)] mb-2">Biggest matches</div>
                      <div className="flex flex-col gap-1.5">
                        {reach.by_match.slice(0, 5).map(m => (
                          <div key={m.match_id} className="flex items-center justify-between gap-3 text-[12px]">
                            <span className="text-[color:var(--text2)] truncate">{m.label}{m.match_date ? <span className="text-[color:var(--muted)]"> · {m.match_date}</span> : null}</span>
                            <span className="font-semibold text-[color:var(--text)] shrink-0">{m.viewers.toLocaleString()}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                  <p className="text-[11px] text-[color:var(--muted)] m-0">
                    Reach is the largest audience watching on each platform while your ad played, added up across matches. It is not de-duplicated: platforms do not share who watched, so a person who watched two matches is counted twice.{reach.plays_without_audience > 0 ? ` ${reach.plays_without_audience} ${reach.plays_without_audience === 1 ? 'play has' : 'plays have'} no audience recorded and ${reach.plays_without_audience === 1 ? 'is' : 'are'} not counted.` : ''}
                  </p>
                </>
              )}
            </div>
          )}

          {/* Plays */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <StatCard label="Times played" value={fmt(plays)} sub="ads are part of the stream" icon={<Play size={14}/>} color="var(--green)" />
            <StatCard label="Matches" value={fmt(data?.matches ?? 0)} sub="where it played" icon={<Globe size={14}/>} color="var(--blue)" />
          </div>

          {/* Audience while the ad played, per platform */}
          {Object.keys(data?.audience_by_platform ?? {}).length > 0 && (
            <div className="broadcast-card rounded-lg p-4">
              <SectionTitle>Audience while your ad played</SectionTitle>
              <div className="grid gap-3 sm:grid-cols-2">
                {Object.entries(data!.audience_by_platform).map(([name, p]) => (
                  <div key={name} className="rounded-lg bg-[color:var(--surface2)] p-3">
                    <div className="text-[12px] font-semibold text-[color:var(--text)] capitalize mb-1.5">{name}</div>
                    <div className="flex justify-between text-[12px]"><span className="text-[color:var(--muted)]">Average watching</span><span className="font-semibold text-[color:var(--text)] tabular-nums">{fmt(p.avg_concurrent)}</span></div>
                    <div className="flex justify-between text-[12px]"><span className="text-[color:var(--muted)]">Largest audience</span><span className="font-semibold text-[color:var(--text)] tabular-nums">{fmt(p.peak_concurrent)}</span></div>
                    <div className="flex justify-between text-[12px]"><span className="text-[color:var(--muted)]">Plays measured</span><span className="font-semibold text-[color:var(--text)] tabular-nums">{p.plays}</span></div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Impressions trend */}
          {perDay.length > 0 && (
            <div className="broadcast-card rounded-lg p-4">
              <SectionTitle>Plays per day</SectionTitle>
              <ResponsiveContainer width="100%" height={180}>
                <AreaChart data={perDay} margin={{ top:4, right:4, bottom:0, left:0 }}>
                  <defs>
                    <linearGradient id="impGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%"  stopColor={BLUE} stopOpacity={0.25} />
                      <stop offset="95%" stopColor={BLUE} stopOpacity={0}    />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(255,255,255,.06)" />
                  <XAxis dataKey="date" tick={{ fontSize:10, fill:MUTED }} tickLine={false} axisLine={false}
                    tickFormatter={d => d.slice(5)} interval="preserveStartEnd" />
                  <YAxis tick={{ fontSize:10, fill:MUTED }} tickLine={false} axisLine={false} width={32} />
                  <Tooltip content={<ChartTooltip />} />
                  <Area type="monotone" dataKey="count" name="Plays" stroke={BLUE} strokeWidth={2} fill="url(#impGrad)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          )}

          {/* Period + Platform pies */}
          <div className="grid gap-4 md:grid-cols-2">
            <PieCard title="Plays by match period" data={periodPie} />
            <PieCard title="Audience by platform" data={platformPie} />
          </div>

          {/* Match distribution (if available) */}
          {Object.keys(data.by_match ?? {}).length > 0 && (
            <div className="broadcast-card rounded-lg overflow-hidden">
              <div className="px-4 py-3 border-b border-[color:var(--border)] text-[13px] font-semibold text-[color:var(--text)]">
                Plays by match
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-[13px]">
                  <thead>
                    <tr className="border-b border-[color:var(--border)]">
                      {['Match', 'Plays', 'Share'].map(h => (
                        <th key={h} className="text-left px-4 py-3 text-[11px] font-semibold uppercase tracking-[.05em] text-[color:var(--muted)]">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(data.by_match).slice(0, 10).map(([matchId, count]) => {
                      const total = Object.values(data.by_match).reduce((s, v) => s + (v as number), 0);
                      return (
                        <tr key={matchId} className="border-b border-[color:var(--border)] last:border-0 hover:bg-[color:var(--surface2)] transition-colors">
                          <td className="px-4 py-3 text-[color:var(--text)]">{data.match_labels?.[matchId] ?? 'Match no longer available'}</td>
                          <td className="px-4 py-3 font-semibold text-[color:var(--text)]">{(count as number).toLocaleString()}</td>
                          <td className="px-4 py-3 text-[color:var(--muted)]">
                            {total > 0 ? Math.round((count as number) / total * 100) : 0}%
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}