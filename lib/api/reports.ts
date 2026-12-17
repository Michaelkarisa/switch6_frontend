import { BASE_URL, apiFetch, getAuthToken } from './core';

// ─────────────────────────────────────────────────────────────────────────────
// Reports  (GET /reports, /reports/{type}, /reports/{type}/export)
// What a user can run depends on their role; every report has the same shape.
// ─────────────────────────────────────────────────────────────────────────────
export type ReportFormat = 'number' | 'decimal' | 'currency' | 'percent' | 'duration' | 'text' | 'date' | 'datetime';

export interface ReportCatalogueItem {
  key:                    string;
  title:                  string;
  description:            string;
  supports_league_filter: boolean;
}

export interface ReportKpi {
  key:        string;
  label:      string;
  format:     ReportFormat;
  value:      number | null;
  previous:   number | null;
  change:     number | null;
  /** null when there was nothing in the previous period to compare with. */
  change_pct: number | null;
  direction:  'up' | 'down' | 'flat';
  /** Whether the movement is good news, bad news, or just a change. */
  tone:       'good' | 'bad' | 'neutral';
}

export interface ReportSeries { key: string; label: string; points: { date: string; value: number }[]; }

export interface ReportTrend {
  key: string; label: string; format: ReportFormat; kind: 'line' | 'bar'; series: ReportSeries[];
}

export interface ReportBreakdown {
  key: string; label: string; format: ReportFormat;
  rows: { label: string; value: number; share: number; count?: number }[];
}

export interface ReportTable {
  key: string; label: string;
  columns: { key: string; label: string; format: ReportFormat }[];
  rows: Record<string, string | number | null>[];
}

export interface ReportData {
  type:         string;
  title:        string;
  description:  string;
  scope:        'platform' | 'mine';
  period:       { from: string; to: string; days: number; interval: 'day' | 'week' | 'month'; previous_from: string; previous_to: string };
  league_id:    string | null;
  summary:      ReportKpi[];
  trends:       ReportTrend[];
  breakdowns:   ReportBreakdown[];
  tables:       ReportTable[];
  highlights:   string[];
  options:      { leagues?: { id: string; name: string }[] };
  generated_at: string;
}

export interface ReportParams {
  from?:      string;   // YYYY-MM-DD
  to?:        string;
  interval?:  'day' | 'week' | 'month';
  league_id?: string;
}

export const reportQuery = (params: ReportParams): string => {
  const qs = new URLSearchParams();
  (Object.entries(params) as [string, string | undefined][]).forEach(([k, v]) => { if (v) qs.set(k, v); });
  const s = qs.toString();
  return s ? `?${s}` : '';
};

export async function getReportCatalogue(): Promise<ReportCatalogueItem[]> {
  const { data } = await apiFetch<ReportCatalogueItem[]>('/reports', {}, true);
  return data;
}

export async function getReport(type: string, params: ReportParams = {}): Promise<ReportData> {
  const { data } = await apiFetch<ReportData>(`/reports/${type}${reportQuery(params)}`, {}, true);
  return data;
}

export type ReportFileFormat = 'pdf' | 'csv';

/** Downloads the report as a PDF or CSV file (the request needs the auth header, so it can't be a plain link). */
export async function downloadReport(type: string, params: ReportParams = {}, format: ReportFileFormat = 'pdf'): Promise<void> {
  const token = getAuthToken();
  if (!token) throw new Error('Authentication required — please log in');

  const res = await fetch(`${BASE_URL}/reports/${type}/export${reportQuery(params)}${reportQuery(params) ? '&' : '?'}format=${format}`, {
    headers: { Authorization: `Bearer ${token}`, Accept: format === 'pdf' ? 'application/pdf' : 'text/csv' },
  });
  if (!res.ok) {
    let message = 'Could not export the report';
    try { message = (await res.json())?.message ?? message; } catch { /* not JSON */ }
    throw new Error(message);
  }

  const name = /filename="?([^";]+)"?/i.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? `${type}-report.${format}`;
  const blob = await res.blob();
  // A real PDF starts with "%PDF-". If the server sent anything else, say so rather than saving a file that will not open.
  if (format === 'pdf' && !(await blob.slice(0, 5).text()).startsWith('%PDF-')) {
    throw new Error('The server did not return a valid PDF. Try again, or export as CSV.');
  }
  const url  = URL.createObjectURL(blob);
  const a    = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}
