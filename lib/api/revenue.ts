import { type BidPeriod } from './bids';
import { apiFetch, setAuthToken } from './core';
import { type MatchData } from './matches';

// ─────────────────────────────────────────────────────────────────────────────
// Broadcaster Revenue tab
// GET /revenue → data = { enabled, total_gross, total_earned, matches: MatchRevenueRow[] }
// GET /revenue/matches/{match} → data = MatchRevenueRow[]
// ─────────────────────────────────────────────────────────────────────────────
export interface MatchRevenueRow {
  id:                  string;
  match_id:            string;
  broadcaster_id:      string | null;
  period:              BidPeriod;
  gross_amount:        number;
  broadcaster_amount:  number;
  platform_amount:     number;
  /** What the broadcaster would have earned but didn't, because the match was flagged for misconduct. */
  withheld_amount?:    number;
  /** Why: "Flagged for misconduct", or the reason an admin gave for switching revenue off. */
  withheld_reason?:    string | null;
  share_percent:       number;
  currency:            string;
  created_at?:         string;
  match?: MatchData;
}

export interface RevenueSummary {
  enabled:       boolean;
  total_gross:   number;
  total_earned:  number;
  /** Not paid because the match was flagged for misconduct. */
  total_withheld?: number;
  matches:       MatchRevenueRow[];
}

export async function getRevenueSummary(): Promise<RevenueSummary> {
  const { data } = await apiFetch<RevenueSummary>('/revenue', {}, true);
  return data;
}

export async function getMatchRevenue(matchId: string): Promise<MatchRevenueRow[]> {
  const { data } = await apiFetch<MatchRevenueRow[]>(`/revenue/matches/${matchId}`, {}, true);
  return Array.isArray(data) ? data : [];
}

// ─────────────────────────────────────────────────────────────────────────────
// Init
// ─────────────────────────────────────────────────────────────────────────────
if (typeof window !== 'undefined') {
  const stored = localStorage.getItem('dimbacast-token');
  if (stored) setAuthToken(stored);
}



// ─────────────────────────────────────────────────────────────────────────────
// NEW API FUNCTIONS — append after adminGetRevenueSummary() in lib/api.ts
// ─────────────────────────────────────────────────────────────────────────────
