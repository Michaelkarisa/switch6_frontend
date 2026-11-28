import { apiFetch } from './core';

// ─────────────────────────────────────────────────────────────────────────────
// Notifications (polled every 5 s - no websockets) and settings
// ─────────────────────────────────────────────────────────────────────────────
export interface ServerNotification {
  id: string; kind: string; title: string; message: string; match_id: string | null;
  read: boolean; read_at: string | null; created_at: string; data: Record<string, unknown>;
}

export interface NotificationPage {
  items: ServerNotification[];
  page: number; hasMore: boolean; total: number; unread: number;
}

export async function fetchNotifications(page = 1, perPage = 10): Promise<NotificationPage> {
  const { data, meta } = await apiFetch<ServerNotification[]>(`/user/notifications?page=${page}&per_page=${perPage}`, {}, true);
  return {
    items: Array.isArray(data) ? data : [],
    page: Number(meta.current_page ?? page),
    hasMore: !!meta.has_more,
    total: Number(meta.total ?? 0),
    unread: Number(meta.unread_count ?? 0),
  };
}

export interface UserSettings {
  match_notifications: boolean; email_notifications: boolean; lineup_auto_save: boolean;
  theme: 'light' | 'dark' | 'night'; language: string; timezone: string;
}

export async function getUserSettings(): Promise<UserSettings> {
  const { data } = await apiFetch<UserSettings>('/user/settings', {}, true);
  return data;
}

export async function updateUserSettings(payload: Partial<UserSettings>): Promise<UserSettings> {
  const { data } = await apiFetch<UserSettings>('/user/settings', { method: 'PUT', body: JSON.stringify(payload) }, true);
  return data;
}

export async function updateUserProfile(payload: { name?: string; email?: string; phone?: string }): Promise<{ id: string; name: string; email: string; phone: string }> {
  const { data } = await apiFetch<{ id: string; name: string; email: string; phone: string }>('/user/profile', { method: 'PUT', body: JSON.stringify(payload) }, true);
  return data;
}

export async function markNotificationRead(id: string): Promise<void> {
  await apiFetch(`/notifications/${id}/read`, { method: 'POST', body: JSON.stringify({}) }, true);
}

export async function markAllNotificationsRead(): Promise<void> {
  await apiFetch('/notifications/read-all', { method: 'POST', body: JSON.stringify({}) }, true);
}
