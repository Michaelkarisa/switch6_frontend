import { apiFetch } from './core';

/** MatchFormatterService::format() */
export interface MatchData {
  id:         string;
  slug:       string| null;
  league:{
    id:     string;
    name:   string;
  };    
  match_date?: string;   
  date:       string;           // Y-m-d
  time:       string;          // H:i
  stadium:    string;          // venue field
  status:     'scheduled' | 'live' | 'completed' | 'cancelled';
  views:    number;
  has_replay?: boolean;       // a completed match with an HLS recording
  is_league_fixture?: boolean; // the league manager's official match (not streamed)
  flagged?: boolean;          // flagged for misconduct: earns no ad revenue
  flagged_at?: string | null;
  flag_reason?: string | null;
  league_match_id?: string | null; // the fixture this broadcaster match belongs to
  camera:     number;
  type:       string;
  created_at?: string;
  updated_at?: string;
  deleted_at?: string | null;  // soft-delete timestamp
  author: {
    id:     string;
    name:   string;
  };
  referee: {
    id:    string;
    name:  string;
    phone: string;
  };
  homeTeam: TeamData;
  awayTeam: TeamData;
  home_club: TeamData;
  away_club: TeamData;
}

export interface TeamData {
  id:              string;  // club uuid
  name:            string;
  formation:       string;
  url?:           string;  // homeTeam logo_url
  color?:          number | string | null;   // club jersey_color: integer 0xRRGGBB from the API
  gk_color?:       number | string | null;   // goalkeeper shirt colour
  goals:           number;  // home_score / away_score cast to int
  startingPlayers: PlayerData[];
  substitutes:     PlayerData[];
}

/** MatchFormatterService::players() */
export interface PlayerData {
  id:        string;
  name:      string;
  number?:   number;        // jersey_number
  position?: string;
  team:      string;        // club.name
  lineup_id: string;
}

export interface MatchPayload {
  // Club & league
  home_club_id?:    string;
  away_club_id?:    string;
  league_id?:       string;
  leagueid?:        string;       // alias used by create form
  // Author
  authorid?:        string;
  author_id?:       string;
  // Referee
  referee_id?:      string;
  referee?:         string;       // alias used by create form
  // Scheduling
  date?:            string;       // Y-m-d
  time?:            string;       // H:i
  match_date?:      string;       // ISO datetime alias used by create form
  venue?:           string;
  // Score
  home_score?:      number;
  away_score?:      number;
  // Meta
  status?:          MatchData['status'];
  camera?:          number;
  home_formation?:  string;
  away_formation?:  string;
  // Extra pass-through
  [key: string]:    unknown;
}

export interface UpdateMatchPayload {
  status?:     MatchData['status'];
  venue?:      string;
  date?:       string;
  time?:       string;
  home_score?: number;
  away_score?: number;
  camera?:     number;
}


// ─────────────────────────────────────────────────────────────────────────────
// NEW TYPES — append after existing AdAnalyticsData interface in lib/api.ts
// ─────────────────────────────────────────────────────────────────────────────

export interface PlatformViews {
  peak_concurrent:  number;
  peak_minute:      number | null;
  avg_concurrent:   number;
  first_half_peak:  number;
  second_half_peak: number;
  extra_time_peak:  number;
  /** Total views the platform reports (null until it reports one). Different platforms define this differently. */
  total_views:      number | null;
  total_views_at:   string | null;
}

/** Per-match analytics returned by MatchAnalyticsService::forMatch() */
export interface MatchAnalyticsData {
  overview: {
    match_id:        string;
    status:          string;
    home_club:       string;
    away_club:       string;
    league:          string;
    match_date:      string;
    home_score:      number;
    away_score:      number;
    platforms:       string[];
    total_ad_events: number;
    ad_impressions:  number;
  };
  /** Audience is reported per platform and never added together. */
  views: {
    platforms: Record<string, PlatformViews>;
  };
  timeline:    Record<string, { minute: number; concurrent: number }[]>;
  /** Audience on each platform when each logged match event happened. */
  events: {
    type:         string | null;
    match_period: string | null;
    minute:       number | null;
    minute_label: string | null;
    occurred_at:  string | null;
    platforms:    Record<string, { concurrent: number | null; total: number | null }>;
  }[];
  ads: {
    impressions:           number;
    plays:                 number;
    completed:             number;
    play_rate_pct:         number;
    completion_rate_pct:   number;
    total_play_time_secs:  number;
    by_period:             { period: string; event_type: string; count: number }[];
    by_platform:           Record<string, number>;
  };
  ad_timeline:  { minute: number; impressions: number }[];
  engagement:   Record<string, { segment: string; concurrent: number }[]>;
  peak_minutes: Record<string, { minute: number; concurrent: number }[]>;
  device_split: {
    devices:  Record<string, number>;
    browsers: Record<string, number>;
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Matches
// GET /matches → data = Record<uuid, MatchData> (mapWithKeys)
// GET /matches/{id} → data = MatchData
// ─────────────────────────────────────────────────────────────────────────────
export async function getMatches(): Promise<MatchData[]> {
  const { data } = await apiFetch<Record<string, MatchData>>('/matches');
  return Object.values(data ?? {});
}

export async function getMatchById(id: string): Promise<MatchData> {
  const { data } = await apiFetch<MatchData>(`/matches/${id}`);
  if (!data?.id) throw new Error('Match not found');
  return data;
}

export async function getMatchesByAuthorId(authorId: string): Promise<Record<string, MatchData>> {
  const { data } = await apiFetch<Record<string, MatchData>>(`/mymatches/${authorId}`);
  // data is mapWithKeys → Record<uuid, MatchData>
  return data ?? {};
}

export async function getLiveMatches(): Promise<MatchData[]> {
  const { data } = await apiFetch<Record<string, MatchData>>('/matches/live');
  return Object.values(data ?? {});
}

export async function getUpcomingMatches(): Promise<MatchData[]> {
  const { data } = await apiFetch<Record<string, MatchData>>('/matches/upcoming');
  return Object.values(data ?? {});
}

export async function getCompletedMatches(): Promise<MatchData[]> {
  const { data } = await apiFetch<Record<string, MatchData>>('/matches/completed');
  return Object.values(data ?? {});
}

export async function addMatch(payload: MatchPayload | Record<string, unknown>): Promise<MatchData> {
  // POST /matches → data = formatted match (MatchData), meta.match_id
  const { data } = await apiFetch<MatchData>('/matches', {
    method: 'POST', body: JSON.stringify(payload),
  }, true);
  return data;
}

export async function updateMatch(matchId: string, payload: UpdateMatchPayload | Record<string, unknown>): Promise<MatchData> {
  const { data } = await apiFetch<MatchData>(`/matches/${matchId}`, {
    method: 'PUT', body: JSON.stringify(payload),
  }, true);
  return data;
}

export async function updateMatchStatus(matchId: string, status: string): Promise<void> {
  await apiFetch(`/matches/${matchId}/status`, {
    method: 'POST', body: JSON.stringify({ status }),
  }, true);
}

export async function deleteMatch(matchId: string): Promise<void> {
  await apiFetch(`/delete-matches/${matchId}`, { method: 'DELETE' }, true);
}

// Broadcaster: per-match analytics
// Route: GET /v1/matches/{match}/analytics → MatchAnalyticsController::show()
export async function getMatchAnalytics(matchId: string): Promise<MatchAnalyticsData> {
  const { data } = await apiFetch<MatchAnalyticsData>(`/matches/${matchId}/analytics`, {}, true);
  return data;
}

// ─────────────────────────────────────────────────────────────────────────────
// Goals / scorers. A match's score is never typed in: it is the number of scorers per side.
// ─────────────────────────────────────────────────────────────────────────────
export interface ScorerRow {
  id: string; club_id: string; club: string | null; side: 'home' | 'away';
  player_id: string; player: string | null; assist_player_id: string | null; assist: string | null;
  minute: number | null; goal_type: 'regular' | 'penalty' | 'own_goal' | 'free_kick';
}

export interface MatchGoals { home_score: number; away_score: number; scorers: ScorerRow[] }

export async function getMatchGoals(matchId: string): Promise<MatchGoals> {
  const { data } = await apiFetch<MatchGoals>(`/matches/${matchId}/goals`, {}, true);
  return { home_score: Number(data?.home_score ?? 0), away_score: Number(data?.away_score ?? 0), scorers: Array.isArray(data?.scorers) ? data.scorers : [] };
}

export async function addMatchGoal(matchId: string, payload: {
  player_id: string; club_id: string; minute: number; goal_type?: ScorerRow['goal_type']; assist_player_id?: string | null;
}): Promise<{ scorer_id: string; home_score: number; away_score: number }> {
  const { data } = await apiFetch<{ scorer_id: string; home_score: number; away_score: number }>(
    `/matches/${matchId}/goals`, { method: 'POST', body: JSON.stringify(payload) }, true);
  return data;
}

export async function removeGoal(scorerId: string): Promise<void> {
  await apiFetch(`/goals/${scorerId}`, { method: 'DELETE' }, true);
}

// ─────────────────────────────────────────────────────────────────────────────
// Replay: GET /v1/matches/{match}/replay → MatchReplayController::show()
// The owner (or an admin) rewatches a completed match and sees every match event.
// ─────────────────────────────────────────────────────────────────────────────
export interface ReplayEvent {
  type: string;                 // goal | card | substitute | foul | switch | ...
  minute: number | null;
  /** the minute as shown: "32'", or "45+2'" in stoppage time. Worked out on the server from match_time. */
  minute_label: string | null;
  /** seconds since kick-off (a 90-minute match runs 0-5400) */
  match_time: number | null;
  /** before_match | first_half | halftime | second_half | extra_time | penalties | fulltime */
  period: string | null;
  /** where the event sits in the recording, from the server timestamp: what "Watch" jumps to */
  recording_seconds: number | null;
  club: string | null;
  club_id?: string | null;
  player: string | null;
  assist: string | null;
  detail: string | null;
  /** true when recording_seconds is known, so "Watch" can jump there */
  in_recording: boolean;
}
export interface MatchReplay {
  match: {
    id: string; status: string; date: string | null; venue: string | null;
    home: { id: string; name: string; logo_url: string | null; score: number };
    away: { id: string; name: string; logo_url: string | null; score: number };
  };
  replay_url: string | null;
  replay_posted_at: string | null;
  events: ReplayEvent[];
}
export async function getMatchReplay(matchId: string): Promise<MatchReplay> {
  const { data } = await apiFetch<MatchReplay>(`/matches/${matchId}/replay`, {}, true);
  return data;
}

// ─────────────────────────────────────────────────────────────────────────────
// League fixtures: GET /v1/leagues/{league}/fixtures → LeagueFixtureController::index()
// The league's official match at an exact date/time, so a broadcaster's match can reference it (optional).
// ─────────────────────────────────────────────────────────────────────────────
export interface LeagueFixtureOption {
  id: string;
  date: string;
  venue: string | null;
  status: string;
  home: { id: string; name: string; logo_url: string | null };
  away: { id: string; name: string; logo_url: string | null };
  /** you already have a match linked to this one */
  already_linked: boolean;
}
export async function getLeagueFixtures(leagueId: string, matchDateIso: string, homeClubId?: string, awayClubId?: string): Promise<LeagueFixtureOption[]> {
  const qs = new URLSearchParams({ match_date: matchDateIso });
  if (homeClubId) qs.set('home_club_id', homeClubId);
  if (awayClubId) qs.set('away_club_id', awayClubId);
  const { data } = await apiFetch<LeagueFixtureOption[]>(`/leagues/${leagueId}/fixtures?${qs}`, {}, true);
  return Array.isArray(data) ? data : [];
}
