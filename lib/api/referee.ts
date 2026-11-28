import { apiFetch, apiWrite, type FileFields } from './core';

export interface Referee {
  id:    string;
  name:  string;
  phone?: string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Referees
// GET /referees → data = Referee[]
// ─────────────────────────────────────────────────────────────────────────────
export async function getReferees(search?: string): Promise<Referee[]> {
  const qs = search ? `?search=${encodeURIComponent(search)}` : '';
  const { data } = await apiFetch<Referee[]>(`/referees${qs}`);
  return Array.isArray(data) ? data : [];
}

export async function searchReferees(q: string): Promise<Referee[]> {
  return getReferees(q);
}

/** `files.profile_image` = the referee's photo. */
export async function addReferee(payload: Record<string, unknown>, files?: FileFields): Promise<Referee> {
  const { data } = await apiWrite<Referee>('/referee', 'POST', payload, files);
  return data;
}
