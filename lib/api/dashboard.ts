import { type BidPeriod } from './bids';
import { apiFetch } from './core';

export interface AdvertiserDashboard {
  summary: {
    ads_total: number; ads_active: number; ads_pending: number; ads_paused: number; ads_expired: number;
    impressions: number; plays: number; completed: number;
    play_rate_pct: number; completion_rate_pct: number; watch_time_secs: number;
    matches_reached: number; impressions_7d: number; impressions_change_pct: number;
    total_spent: number; pending_payments: number; currency: string;
  };
  bids: { total: number; won: number; lost: number; pending: number; pending_payment: number; refunded: number; win_rate_pct: number; won_value: number };
  trend: { date: string; impressions: number; plays: number }[];
  by_period: { period: string; count: number }[];
  top_ads: { id: string; title: string; status: string; campaign_type: 'general' | 'bid'; impressions: number; plays: number; completion_rate_pct: number; matches: number }[];
  upcoming_slots: { match_id: string; home: string | null; away: string | null; date: string | null; period: BidPeriod; slot_rank: number | null; amount: number }[];
  attention: { type: 'awaiting_payment'; ad_id: string; title: string }[];
}

export async function getAdvertiserDashboard(): Promise<AdvertiserDashboard> {
  const { data } = await apiFetch<AdvertiserDashboard>('/advertiser/dashboard', {}, true);
  return data;
}

export interface BroadcasterMatchRow {
  id: string; slug: string | null; status: string; home: string | null; away: string | null; league: string | null;
  date: string | null; score: { home: number; away: number } | null; views: number;
}

export interface BroadcasterDashboard {
  summary: {
    matches_total: number; live: number; scheduled: number; completed: number; cancelled: number;
    matches_this_month: number; total_views: number; clubs: number; leagues: number; rank_points: number;
  };
  earnings: { enabled: boolean; total_earned: number; earned_this_month: number; currency: string };
  plan: { name: string | null; quality: number | null; expires_at: string | null; days_left: number | null } | null;
  upcoming: BroadcasterMatchRow[];
  recent_results: BroadcasterMatchRow[];
  top_matches: BroadcasterMatchRow[];
  recent_performance: { id: string; label: string; date: string | null; views: number }[];
}

export async function getBroadcasterDashboard(): Promise<BroadcasterDashboard> {
  const { data } = await apiFetch<BroadcasterDashboard>('/broadcaster/dashboard', {}, true);
  return data;
}
