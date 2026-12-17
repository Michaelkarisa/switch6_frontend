import { BASE_URL, apiFetch, getAuthToken } from './core';

// Data-protection rights (Kenya Data Protection Act, 2019): consents, a copy of your data, how data is handled, and deleting your account.

export type ConsentType = 'terms_privacy' | 'marketing' | 'cookies_preferences' | 'cookies_analytics';

export interface PrivacyState {
  consents: Partial<Record<ConsentType, { granted: boolean; version: string; at: string }>>;
  legal_version: string;
  /** Reasons the account can't be deleted yet (a live match, active ad campaigns, admin role). Empty = free to delete. */
  delete_blockers: string[];
}

export interface DataCategory {
  data: string; purpose: string; basis: string; recipients: string; retention: string; disposal: string;
}
export interface DataHandling {
  version: string; controller: string; law: string;
  transport: string[]; transformation: string[]; categories: DataCategory[]; your_rights: string[];
}

export async function getPrivacyState(): Promise<PrivacyState> {
  const { data } = await apiFetch<PrivacyState>('/user/privacy', {}, true);
  return data;
}

export async function updateConsent(type: ConsentType, granted: boolean, version?: string): Promise<void> {
  await apiFetch('/user/consents', { method: 'PUT', body: JSON.stringify({ type, granted, version }) }, true);
}

/** Public: how each kind of data is collected, used, transported, transformed, kept and disposed of. */
export async function getDataHandling(): Promise<DataHandling> {
  const { data } = await apiFetch<DataHandling>('/privacy/data-handling');
  return data;
}

/** Downloads everything we hold about the signed-in person as a JSON file. */
export async function downloadMyData(): Promise<void> {
  const token = getAuthToken();
  if (!token) throw new Error('Authentication required — please log in');

  const res = await fetch(`${BASE_URL}/user/data-export`, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' } });
  if (!res.ok) {
    let message = 'Could not prepare your data';
    try { message = (await res.json())?.message ?? message; } catch { /* not JSON */ }
    throw new Error(message);
  }
  const name = /filename="?([^";]+)"?/i.exec(res.headers.get('Content-Disposition') ?? '')?.[1] ?? 'dimbacast-my-data.json';
  const url = URL.createObjectURL(await res.blob());
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  URL.revokeObjectURL(url);
}

/** Step 1 of deleting the account: prove it's you with the password; we email a code. */
export async function requestAccountDeletion(password: string): Promise<{ resend_in: number; expires_in_minutes: number }> {
  const { data } = await apiFetch<{ resend_in: number; expires_in_minutes: number }>(
    '/user/account/delete/request', { method: 'POST', body: JSON.stringify({ password }) }, true);
  return data;
}

/** Step 2: the emailed code. On success the account is deleted and the session is over. */
export async function confirmAccountDeletion(code: string): Promise<void> {
  await apiFetch('/user/account/delete/confirm', { method: 'POST', body: JSON.stringify({ code }) }, true);
}
