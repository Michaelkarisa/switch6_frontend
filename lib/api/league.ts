import { type AdvertisementData } from './ads';
import { type BidPeriod } from './bids';
import { type MatchRow } from './club';
import { apiFetch, apiWrite, type FileFields } from './core';

export interface League {
  id:          string;
  /** Full name: base name + season, e.g. "Football Kenya Federation Shield Cup 2026/2027". Show this. */
  name?:       string;
  /** The name without the season: what you type into the "League name" field. */
  base_name?:  string;
  /** Season as text: 2026 or 2026/2027. */
  season?:     string;
  /** Short name with the season, e.g. "FKF Shield Cup 2026/2027". */
  short_name?: string | null;
  base_short_name?: string | null;
  type?:       string;
  region?:     string | null;
  country?:    string | null;
  tier?:       number | null;
  teams_count?: number | null;
  start_date?: string | null;
  end_date?:   string | null;
  description?: string | null;
  logo_url?:   string | null;
  animated_logo_url?: string | null;
  matches_count?: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Leagues
// GET /leagues → data = League[]
// ─────────────────────────────────────────────────────────────────────────────
export async function getLeagues(search?: string): Promise<League[]> {
  const qs = search ? `?search=${encodeURIComponent(search)}` : '';
  const { data } = await apiFetch<League[]>(`/leagues${qs}`);
  return Array.isArray(data) ? data : [];
}

export async function searchLeagues(q: string): Promise<League[]> {
  return getLeagues(q);
}

/**
 * Create a league. `leaguename` + `season` build the full name; `short_name` (optional) + season builds the short name.
 * `files.logo` is the logo image, `files.animated_logo` the optional animated logo.
 */
export async function addLeague(payload: Record<string, unknown>, files?: FileFields): Promise<League> {
  const { data } = await apiWrite<League>('/league', 'POST', payload, files);
  return data;
}

export interface StandingRow {
  id: string; name: string; played: number; won: number; drawn: number; lost: number;
  goals_for: number; goals_against: number; goal_difference: number; points: number;
  form: ('W' | 'D' | 'L')[];
}

export interface LeagueOverview {
  league: League;
  summary: {
    total: number; completed: number; live: number; scheduled: number; cancelled: number;
    goals: number; avg_goals: number; completion_pct: number;
  };
  standings: StandingRow[];
  matches: MatchRow[];
  analytics: LeagueAnalytics;
  sponsorship: LeagueSponsorship;
}

export interface LeagueAnalytics {
  top_scorers: { rank: number; player_id: string; name: string; club: string; club_id: string | null; photo: string | null; goals: number; penalties: number; assists: number }[];
  top_assists: { rank: number; player_id: string; name: string; club: string; assists: number }[];
  discipline: { yellow: number; red: number; most_carded: { player_id: string; name: string; club: string; cards: number }[] };
  results: {
    home_wins: number; away_wins: number; draws: number; clean_sheets: number;
    biggest_win: LeagueMatchLabel | null; highest_scoring: LeagueMatchLabel | null;
  };
  teams: { best_attack: StandingRow | null; best_defence: StandingRow | null; most_wins: StandingRow | null };
  goals_by_minute: { segment: string; goals: number }[];
}
export interface LeagueMatchLabel { match_id: string; home: string; away: string; score: string; date: string | null }

/** Ads running in the league and what was bid for them. */
export interface LeagueSponsorship {
  sponsors: {
    id: string; advertiser: string; ad_title: string | null; ad_format: string | null; period: BidPeriod;
    amount: number; status: string; slot_rank: number | null; created_at: string;
  }[];
  summary: {
    league_sponsorship_total: number; active_sponsors: number; open_bids: number;
    match_bids_total: number; ad_impressions: number; ads_running: number;
  };
}

export async function getMyLeagues(): Promise<League[]> {
  const { data } = await apiFetch<League[]>('/my-leagues', {}, true);
  return Array.isArray(data) ? data : [];
}

export async function getLeagueOverview(leagueId: string): Promise<LeagueOverview> {
  const { data } = await apiFetch<LeagueOverview>(`/my-leagues/${encodeURIComponent(leagueId)}`, {}, true);
  return data;
}

export async function updateLeague(leagueId: string, payload: Record<string, unknown>, files?: FileFields): Promise<League> {
  const { data } = await apiWrite<League>(`/leagues/${leagueId}`, 'PUT', payload, files);
  return data;
}

/** Ownership transfer = update the league's author_id. */
export async function transferLeagueOwnership(leagueId: string, newAuthorId: string): Promise<League> {
  return updateLeague(leagueId, { author_id: newAuthorId });
}

/** Backend refuses (409) while the league still has matches. */
export async function deleteLeague(leagueId: string): Promise<void> {
  await apiFetch(`/leagues/${leagueId}`, { method: 'DELETE' }, true);
}

// ─────────────────────────────────────────────────────────────────────────────
// League sponsorship (vetted advertisers)
// ─────────────────────────────────────────────────────────────────────────────
export interface LeagueBidLeague { id: string; name: string; short_name?: string | null; logo_url?: string | null; upcoming_matches_count: number }

export interface LeagueAuctionStatus {
  base_price: number; current_highest: number; minimum_next_bid: number;
  deadline: string | null; bidding_closed: boolean; slots_total: number; bids_count: number;
}

export interface LeagueBidData {
  id: string; league_id: string; period: BidPeriod; amount: number; status: string; slot_rank: number | null;
  league?: { id: string; name: string; logo_url?: string | null } | null; ad?: AdvertisementData | null; created_at?: string;
}

export async function getLeagueBidLeagues(q?: string): Promise<LeagueBidLeague[]> {
  const { data } = await apiFetch<LeagueBidLeague[]>(`/league-bids/leagues${q ? `?q=${encodeURIComponent(q)}` : ''}`, {}, true);
  return Array.isArray(data) ? data : [];
}

export async function getLeagueAuctionStatus(leagueId: string, period: BidPeriod): Promise<LeagueAuctionStatus> {
  const { data } = await apiFetch<LeagueAuctionStatus>(`/league-bids/status?league_id=${leagueId}&period=${period}`, {}, true);
  return data;
}

export async function getMyLeagueBids(): Promise<LeagueBidData[]> {
  const { data } = await apiFetch<LeagueBidData[]>('/league-bids/my', {}, true);
  return Array.isArray(data) ? data : [];
}

export async function createLeagueBidCampaign(payload: {
  title: string; file: File; ad_format: 'image' | 'banner'; width?: number; height?: number;
  bids: { league_id: string; period: BidPeriod; amount: number }[]; phone: string;
}): Promise<{ advertisement: AdvertisementData; payment_id: string; total: number }> {
  const form = new FormData();
  form.append('title', payload.title);
  form.append('ad_format', payload.ad_format);
  form.append('file', payload.file);
  if (payload.width)  form.append('width',  String(payload.width));
  if (payload.height) form.append('height', String(payload.height));
  form.append('method', 'mpesa');
  form.append('details[phone]', payload.phone);
  payload.bids.forEach((b, i) => {
    form.append(`bids[${i}][league_id]`, b.league_id);
    form.append(`bids[${i}][period]`, b.period);
    form.append(`bids[${i}][amount]`, String(b.amount));
  });
  const { data } = await apiFetch<{ advertisement: AdvertisementData; payment_id: string; total: number }>('/league-bids', { method: 'POST', body: form }, true);
  return data;
}


// ─────────────────────────────────────────────────────────────────────────────
// League-sponsored campaigns: analytics
// Not general campaigns. A league campaign belongs to specific leagues and runs through each league's
// whole season, so the numbers are framed around the season (progress, matches reached, what each slot delivered).
// ─────────────────────────────────────────────────────────────────────────────
export interface LeagueCampaignStats { impressions: number; plays: number; completions: number; views: number }

export interface LeagueCampaignHeader {
  id: string; title: string;
  /** bidding = auction still open · running = season in progress · completed = season over */
  status: 'bidding' | 'running' | 'completed' | string;
  ad_format: string; file_type: string; leagues: string[]; periods: BidPeriod[];
  bids_count: number; spend: number; created_at: string;
}

export interface LeagueCampaignSummary extends LeagueCampaignStats {
  spend: number; matches_reached: number; matches_total: number; matches_played: number;
  /** % of the league's matches already played */
  season_progress: number; completion_rate: number; avg_views_per_match: number; cost_per_1000_views: number;
}

export interface LeagueCampaignCard { campaign: LeagueCampaignHeader; summary: LeagueCampaignSummary }

export interface LeagueCampaignPeriodRow extends LeagueCampaignStats {
  period: BidPeriod; amount: number; status: string; slot_rank: number | null;
}
export interface LeagueCampaignLeagueRow extends LeagueCampaignStats {
  league_id: string; name: string; logo_url: string | null;
  matches_total: number; matches_played: number; matches_live: number; matches_upcoming: number;
  season_progress: number; season_finished: boolean; matches_reached: number;
  periods: LeagueCampaignPeriodRow[];
}
export interface LeagueCampaignAnalytics {
  campaign: LeagueCampaignHeader; summary: LeagueCampaignSummary;
  leagues: LeagueCampaignLeagueRow[];
  by_period:   (LeagueCampaignStats & { period: BidPeriod })[];
  by_platform: { platform: string; impressions: number; views: number }[];
  timeline:    { week: string; impressions: number; views: number }[];
  matches: (LeagueCampaignStats & { match_id: string; home: string; away: string; date: string | null; status: string })[];
}

/** The signed-in advertiser's league campaigns (finance admins see everyone's). */
export async function getLeagueCampaigns(): Promise<LeagueCampaignCard[]> {
  const { data } = await apiFetch<LeagueCampaignCard[]>('/league-campaigns', {}, true);
  return Array.isArray(data) ? data : [];
}

export async function getLeagueCampaignAnalytics(adId: string): Promise<LeagueCampaignAnalytics> {
  const { data } = await apiFetch<LeagueCampaignAnalytics>(`/league-campaigns/${adId}`, {}, true);
  return data;
}
