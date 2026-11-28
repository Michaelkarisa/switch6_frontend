import { type ClubPlayer } from './club';
import { apiFetch, apiWrite, type FileFields } from './core';

// ─────────────────────────────────────────────────────────────────────────────
// Players
// ─────────────────────────────────────────────────────────────────────────────
/** `files.profile_image` = the player's photo. */
export async function addPlayer(payload: Record<string, unknown>, files?: FileFields): Promise<ClubPlayer> {
  const { data } = await apiWrite<ClubPlayer>('/players', 'POST', payload, files);
  return data;
}

// ─────────────────────────────────────────────────────────────────────────────
// Players: profile, analytics, history, update, transfer
// ─────────────────────────────────────────────────────────────────────────────
export interface PlayerAnalytics {
  summary: {
    appearances: number; starts: number; goals: number; own_goals: number; assists: number;
    yellow_cards: number; red_cards: number; fouls: number; goals_per_match: number; contributions: number;
  };
  rank: { platform: { position: number; out_of: number; goals: number }; club: { position: number; out_of: number; goals: number } };
  recent_matches: {
    match_id: string; date: string | null; status: string; league: string; home: string; away: string;
    home_score: number; away_score: number; goals: number; assists: number; yellow: number; red: number;
  }[];
}

export interface PlayerHistoryRow { id: string; club_id: string | null; club: string; logo_url: string | null; joined_at: string | null; left_at: string | null; note: string | null }

export interface PlayerProfile {
  player: ClubPlayer & { club?: { id: string; name: string; logo_url?: string | null; city?: string | null; display_name?: string } | null };
  can_edit: boolean; history: PlayerHistoryRow[]; analytics: PlayerAnalytics;
}

export async function getPlayerProfile(id: string): Promise<PlayerProfile> {
  const { data } = await apiFetch<PlayerProfile>(`/players/${id}`, {}, true);
  return data;
}

export async function updatePlayer(id: string, payload: Record<string, unknown>, files?: FileFields): Promise<ClubPlayer> {
  const { data } = await apiWrite<ClubPlayer>(`/players/${id}`, 'PUT', payload, files);
  return data;
}

export async function transferPlayer(id: string, payload: { club_id: string; jersey_number?: number | null; note?: string }): Promise<ClubPlayer> {
  const { data } = await apiFetch<ClubPlayer>(`/players/${id}/transfer`, { method: 'POST', body: JSON.stringify(payload) }, true);
  return data;
}

export async function deletePlayer(id: string): Promise<void> {
  await apiFetch(`/players/${id}`, { method: 'DELETE' }, true);
}
