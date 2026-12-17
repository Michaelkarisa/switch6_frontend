import { type UserData, UserPrefs, apiFetch, setAuthToken, setRoleCookie } from './core';

// ─────────────────────────────────────────────────────────────────────────────
// Auth
// Login/register: data = UserData, meta.token = string
// ─────────────────────────────────────────────────────────────────────────────
export async function loginUser(payload: { email: string; password: string }): Promise<UserData> {
  const { data, meta } = await apiFetch<UserData>('/auth/login', {
    method: 'POST', body: JSON.stringify(payload),
  });

  // token is in meta.token per AuthController
  const token = (meta.token ?? data?.api_token) as string | undefined;
  if (token) setAuthToken(token);
if (data.role) {
    setRoleCookie(data.role);
  }
  UserPrefs.save(data);
  return data;
}

/** Registration no longer signs the person in: it creates the account and emails a one-time code. */
export interface RegisterResult { email: string; requires_verification: boolean; resend_in: number }

export async function registerUser(payload: {
  name: string; email: string; phone: string; password: string; role: string; game_type: string;
  /** Agreement to the Terms and Privacy Policy, the version agreed to, and the optional marketing choice. Recorded server-side. */
  accepted_terms: boolean; terms_version: string; marketing_consent: boolean;
} | FormData): Promise<RegisterResult> {
  const { data } = await apiFetch<RegisterResult>('/auth/register', {
    method: 'POST', body: payload instanceof FormData ? payload : JSON.stringify(payload),
  });
  return data;
}

/** Confirm the emailed code. On success the person is signed in, exactly like a login. */
export async function verifyEmail(payload: { email: string; code: string }): Promise<UserData> {
  const { data, meta } = await apiFetch<UserData>('/auth/verify-email', {
    method: 'POST', body: JSON.stringify(payload),
  });

  const token = meta.token as string | undefined;
  if (token) setAuthToken(token);
  if (data.role) setRoleCookie(data.role);
  UserPrefs.save(data);
  return data;
}

/** Ask for a new code. Rejects with a message (and `data.retry_after`) while the cooldown is running. */
export async function resendVerification(email: string): Promise<{ resend_in: number }> {
  const { data } = await apiFetch<{ resend_in: number }>('/auth/resend-verification', {
    method: 'POST', body: JSON.stringify({ email }),
  });
  return data;
}

export async function logoutUser(): Promise<void> {
  try { await apiFetch('/auth/logout', { method: 'POST' }, true); } catch {}
  finally { UserPrefs.clear(); }
}

export async function changePassword(payload: {
  old_password: string; new_password: string;
}): Promise<void> {
  await apiFetch('/auth/change-password', { method: 'POST', body: JSON.stringify(payload) }, true);
}
