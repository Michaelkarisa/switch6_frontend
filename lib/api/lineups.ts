import { type Club, type ClubPlayer } from './club';
import { type UserData, apiFetch } from './core';
import { type MatchData } from './matches';

// ─────────────────────────────────────────────────────────────────────────────
// Lineups
// GET /lineups/by-match/{match} → data = Lineup[] (raw model with player+club eager)
// POST /lineups → data = Lineup[]
// ─────────────────────────────────────────────────────────────────────────────
export interface LineupRow {
  id:         string;
  match_id:   string;
  player_id:  string;
  club_id:    string;
  position:   string;
  is_starter: boolean;
  minute_in?: number | null;
  minute_out?: number | null;
  player?: ClubPlayer;
  club?:   Club;
}

export async function getLineupsByMatch(matchId: string): Promise<LineupRow[]> {
  const { data } = await apiFetch<LineupRow[]>(`/lineups/by-match/${matchId}`);
  return Array.isArray(data) ? data : [];
}

export async function addLineups(items: Record<string, unknown>[]): Promise<LineupRow[]> {
  const { data } = await apiFetch<LineupRow[]>('/lineups', {
    method: 'POST', body: JSON.stringify(items),
  }, true);
  return Array.isArray(data) ? data : [];
}

export async function deleteLineupsByMatch(matchId: string): Promise<void> {
  await apiFetch(`/lineups/by-match/${matchId}`, { method: 'DELETE' }, true);
}

// ─────────────────────────────────────────────────────────────────────────────
// Share Lineup
// POST /share-lineups → data = ShareLineupData
// GET  /share-lineups → data = ShareLineupData[] (shared with me)
// GET  /share-lineups/sent → data = ShareLineupData[] (shared by me)
// GET  /share-lineups/{id}/preview → data = LineupRow[]
// POST /share-lineups/{id}/import → data = LineupRow[]
// DELETE /share-lineups/{id} → data = null
// GET  /broadcasters/search?q= → data = BroadcasterOption[]
// ─────────────────────────────────────────────────────────────────────────────
export interface BroadcasterOption {
  id:    string;
  name:  string;
  email: string;
}

export interface ShareLineupData {
  id:                      string;
  club_id:                 string;
  match_id:                string;
  sender_id:               string;
  recepient_id:            string;
  status:                  'pending' | 'imported';
  imported_at:             string | null;
  imported_into_match_id:  string | null;
  created_at?:             string;
  sender?:    Pick<UserData, 'id' | 'name' | 'email'>;
  recepient?: Pick<UserData, 'id' | 'name' | 'email'>;
  club?:      Club;
  match?:     MatchData;
}

export async function searchBroadcasters(q: string): Promise<BroadcasterOption[]> {
  const { data } = await apiFetch<BroadcasterOption[]>(`/broadcasters/search?q=${encodeURIComponent(q)}`, {}, true);
  return Array.isArray(data) ? data : [];
}

export async function shareLineup(matchId: string, clubId: string, recepientId: string): Promise<ShareLineupData> {
  const { data } = await apiFetch<ShareLineupData>('/share-lineups', {
    method: 'POST', body: JSON.stringify({ match_id: matchId, club_id: clubId, recepient_id: recepientId }),
  }, true);
  return data;
}

/** Lineups shared with me — backs the "Shared lineup" page on the matches page. */
export async function getReceivedSharedLineups(): Promise<ShareLineupData[]> {
  const { data } = await apiFetch<ShareLineupData[]>('/share-lineups', {}, true);
  return Array.isArray(data) ? data : [];
}

export async function getSentSharedLineups(): Promise<ShareLineupData[]> {
  const { data } = await apiFetch<ShareLineupData[]>('/share-lineups/sent', {}, true);
  return Array.isArray(data) ? data : [];
}

export async function previewSharedLineup(shareId: string): Promise<LineupRow[]> {
  const { data } = await apiFetch<LineupRow[]>(`/share-lineups/${shareId}/preview`, {}, true);
  return Array.isArray(data) ? data : [];
}

export async function importSharedLineup(shareId: string, targetMatchId: string): Promise<LineupRow[]> {
  const { data } = await apiFetch<LineupRow[]>(`/share-lineups/${shareId}/import`, {
    method: 'POST', body: JSON.stringify({ match_id: targetMatchId }),
  }, true);
  return Array.isArray(data) ? data : [];
}

export async function deleteSharedLineup(shareId: string): Promise<void> {
  await apiFetch(`/share-lineups/${shareId}`, { method: 'DELETE' }, true);
}
