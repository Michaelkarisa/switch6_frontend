import { apiFetch, apiWrite, type FileFields } from './core';
import { type MatchData } from './matches';

export interface Club {
  id:           string;
  name:         string;
  /** Who may modify this club's data: owner | selected | any */
  edit_policy?: 'owner' | 'selected' | 'any';
  is_owner?:    boolean;
  can_edit?:    boolean;
  city?:        string;
  stadium?:     string;
  logo_url?:    string;
  display_name?: string;
  founded_year?: number | null;
  jersey_color?: number | null;   // outfield shirt, integer 0xRRGGBB
  gk_jersey_color?: number | null; // goalkeeper shirt
  players?:     ClubPlayer[];
  managers?:    ClubManager[];
  players_count?:  number;
  managers_count?: number;
}

export interface ClubPlayer {
  id:             string;
  name:           string;
  position?:      string;
  jersey_number?: number;
  age?:           number;
  nationality?:   string;
  market_value?:  number | string | null;
  club_id:        string;
  role:           string;
  nick_name?:     string | null;
  profile_url?:   string | null;
  attributes?:    Record<string, unknown> | null;
  slug?:          string | null;
}

// ─────────────────────────────────────────────────────────────────────────────
// Clubs
// GET /clubs → data = Club[]  (with players eager-loaded)
// GET /club/{identifier} → data = Club
// ─────────────────────────────────────────────────────────────────────────────
export async function getClubs(search?: string): Promise<Club[]> {
  const qs = search ? `?search=${encodeURIComponent(search)}` : '';
  const { data } = await apiFetch<Club[]>(`/clubs${qs}`);
  return Array.isArray(data) ? data : [];
}

export async function searchClubs(q: string): Promise<Club[]> {
  return getClubs(q);
}

export async function getClub(identifier: string): Promise<Club> {
  const { data } = await apiFetch<Club>(`/club/${encodeURIComponent(identifier)}`);
  return data;
}

export async function getPlayersByClub(clubId: string): Promise<ClubPlayer[]> {
  const club = await getClub(clubId);
  return club.players ?? [];
}

/** `files.logo` = the club logo image. */
export async function addClub(payload: Record<string, unknown>, files?: FileFields): Promise<Club> {
  const { data } = await apiWrite<Club>('/clubs', 'POST', payload, files);
  return data;
}

export async function deleteClub(clubId: string): Promise<void> {
  await apiFetch(`/clubs/${clubId}`, { method: 'DELETE' }, true);
}

// ─────────────────────────────────────────────────────────────────────────────
// Club & league management (owner-scoped; ownership = author_id)
// GET    /my-clubs, /my-clubs/{id}       PUT /clubs/{id}   (author_id → transfer)
// GET    /my-leagues, /my-leagues/{id}   PUT /leagues/{id} (author_id → transfer)
// DELETE /clubs/{id}, /leagues/{id}      POST /club-managers, DELETE /club-managers/{id}
// ─────────────────────────────────────────────────────────────────────────────
export interface ClubManager {
  id: string; name: string; phone?: string | null; nationality?: string | null; role?: string | null; club_id: string;
}

export interface MatchRow {
  id: string; slug: string | null; date: string | null; time: string | null; status: MatchData['status'];
  league: string | null;
  home: { id: string; name: string; goals: number };
  away: { id: string; name: string; goals: number };
}

export interface ClubPerformance {
  played: number; won: number; drawn: number; lost: number;
  goals_for: number; goals_against: number; goal_difference: number;
  points: number; win_rate: number; form: ('W' | 'D' | 'L')[];
}

export interface ClubOverview {
  /** Broadcasters the owner allowed to edit this club (only sent to the owner). */
  editors?: { id: string; name: string; email: string }[];
  club: Club;
  players: ClubPlayer[];
  managers: ClubManager[];
  players_count: number;
  managers_count: number;
  matches_total: number;
  performance: ClubPerformance;
  recent_matches: MatchRow[];
}

export async function getMyClubs(): Promise<Club[]> {
  const { data } = await apiFetch<Club[]>('/my-clubs', {}, true);
  return Array.isArray(data) ? data : [];
}

export async function getClubOverview(clubId: string): Promise<ClubOverview> {
  const { data } = await apiFetch<ClubOverview>(`/my-clubs/${encodeURIComponent(clubId)}`, {}, true);
  return data;
}

export async function updateClub(clubId: string, payload: Record<string, unknown>, files?: FileFields): Promise<Club> {
  const { data } = await apiWrite<Club>(`/clubs/${clubId}`, 'PUT', payload, files);
  return data;
}

/** Ownership transfer = update the club's author_id. */
export async function transferClubOwnership(clubId: string, newAuthorId: string): Promise<Club> {
  return updateClub(clubId, { author_id: newAuthorId });
}

/** `files.profile_image` = the manager's photo. */
export async function addClubManager(payload: Record<string, unknown>, files?: FileFields): Promise<ClubManager> {
  const { data } = await apiWrite<ClubManager>('/club-managers', 'POST', payload, files);
  return data;
}

export interface ClubLookup { id: string; name: string; display_name?: string; city?: string | null; logo_url?: string | null }

export async function lookupClubs(q: string): Promise<ClubLookup[]> {
  const { data } = await apiFetch<ClubLookup[]>(`/clubs/lookup?q=${encodeURIComponent(q)}`, {}, true);
  return Array.isArray(data) ? data : [];
}

export async function setClubEditPolicy(clubId: string, edit_policy: 'owner' | 'selected' | 'any', editor_ids: string[] = []): Promise<Club> {
  const { data } = await apiFetch<Club>(`/clubs/${clubId}/edit-policy`, { method: 'PUT', body: JSON.stringify({ edit_policy, editor_ids }) }, true);
  return data;
}
