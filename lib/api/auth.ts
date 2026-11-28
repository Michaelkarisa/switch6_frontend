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

export async function registerUser(payload: {
  name: string; email: string; phone: string; password: string; role: string; game_type: string;
} | FormData): Promise<UserData> {
  const { data, meta } = await apiFetch<UserData>('/auth/register', {
    method: 'POST', body: payload instanceof FormData ? payload : JSON.stringify(payload),
  });

  const token = (meta.token ?? data?.api_token) as string | undefined;
  if (token) setAuthToken(token);
if (data.role) {
    setRoleCookie(data.role);
  }
  UserPrefs.save(data);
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
