import { type AdAnalyticsData, type AdvertisementData } from './ads';
import { type AdvertiserProfile } from './advertiser';
import { type Paginated, type UserData, apiFetch } from './core';
import { type MatchData } from './matches';
import { type PaymentData } from './payments';
import { type PlanData, type SubscriptionData } from './plans';

/** Admin paginated user */
export interface AdminUserData extends UserData {
  matches_count?:       number;
  subscriptions_count?: number;
  created_at?:          string;
  updated_at?:          string;
  deleted_at?:          string | null;  // soft-delete timestamp
  last_login_at?:       string | null;
}

/** AdminAnalyticsService::dashboard() */
export interface AdminDashboardData {
  users: {
    total: number; active: number; suspended: number;
    new_today: number; new_7_days: number;
  };
  matches: {
    total: number; live: number; scheduled: number;
    finished: number; today: number;
  };
  subscriptions: {
    active_total: number; expiring_7_days: number;
    by_plan: { plan: string; active: number }[];
  };
  revenue: {
    total: number; today: number; month: number; transactions: number; currency:number;
  };
  system: {
    audit_logs_today: number; failed_jobs: number;
    pending_jobs: number; cache_driver: string; queue_driver: string;
  };

}
// ─────────────────────────────────────────────────────────────────────────────
// Admin-specific typed responses
// ─────────────────────────────────────────────────────────────────────────────

/** AdminAdvertisementService::revenueBreakdown() */
export interface AdminRevenueData {
  total:           number;
  today:           number;
  month:           number; // ← added to match UI (aligns with `this_month_kes` from backend)
  currency:        string;
  transactions:    number; // ← added (used in the Revenue summary table)
  by_method:       { payment_method: string; total: number; count: number }[];
  pending_total:   number;
  pending_count:   number;
  sparkline:       { date: string; total: number; currency: string}[]; // ← added for the 14-day trend chart
}

/** AdminSystemController::health() */
export interface SystemHealthData {
  app:      Record<string, string | number | boolean| any>;
  database: Record<string, string | number | boolean| any>;
  cache:    { status: string; driver: string; error?: string };
  queue:    { driver: string; pending: number; failed: number; after_commit: boolean | null };
}

/** Failed job row from DB */
export interface FailedJob {
  id:         number;
  uuid:       string;
  connection: string;
  queue:      string;
  payload:    string;
  exception:  string;
  failed_at:  string;
}

/** Audit log row */
export interface AuditLogRow {
  id:           string;
  user_id:      string | null;
  action:       string;
  module:       string | null;
  reference_id: string | null;
  description:  string | null;
  ip_address:   string | null;
  user_agent:   string | null;
  metadata:     Record<string, unknown> | null;
  created_at:   string;
  user?:        { id: string; name: string; email: string };
}

/** Revenue over time row */
export interface RevenueRow {
  date:         string;
  /** The API may send this as a string — always wrap in Number() before doing arithmetic. */
  total:        number | string;
  transactions: number;
  currency:     string;
}

/** User growth row */
export interface UserGrowthRow {
  date:      string;
  new_users: number;
}

/** Admin: match analytics overview */
export interface AdminMatchAnalyticsData {
  per_day:      { date: string; count: number }[];
  by_status:    Record<string, number>;
  by_league:    { league: string; count: number }[];
  viewer_stats: { total_viewers: number; avg_viewers: number; peak_viewers: number };
  by_hour:      { hour: number; count: number }[];
  top_matches:  { id: string; viewer_count: number; match_date: string; status: string }[];
  live_now:     number;
  total_period: number;
}

/** Admin: global ad performance */
export interface AdminAdPerformanceData {
  funnel:               Record<string, number>;
  by_platform:          { platform: string; event_type: string; count: number }[];
  impressions_per_day:  { date: string; count: number }[];
  by_period:            { period: string; count: number }[];
  top_ads: {
    id: string; title: string; file_type: string; status: string;
    impressions_count: number; plays_count: number; completions_count: number;
  }[];
  avg_play_time_secs:    number;
  total_viewer_minutes:  number;
}

/** Admin: device / user-agent analytics */
export interface AdminDeviceAnalyticsData {
  devices:             Record<string, number>;
  browsers:            Record<string, number>;
  oses:                Record<string, number>;
  top_ips:             { ip_address: string; requests: number }[];
  hourly_heatmap:      { hour: number; count: number }[];
  errors_by_day:       { date: string; errors: number }[];
  unique_users_by_day: { date: string; unique_users: number }[];
  total_requests:      number;
}

/** Admin: log / request analytics */
export interface AdminLogAnalyticsData {
  by_module:               { module: string; count: number }[];
  top_actions:             { action: string; count: number }[];
  status_codes:            Record<string, number>;
  avg_response_by_module:  { module: string; avg_ms: number; max_ms: number }[];
  slow_requests: {
    id: string; action: string; module: string | null;
    description: string | null; ip_address: string | null;
    created_at: string; metadata: Record<string, unknown>;
  }[];
  by_dow:  { day: string; count: number }[];
  per_day: { date: string; total: number; server_errors: number; client_errors: number }[];
}

// ─────────────────────────────────────────────────────────────────────────────
// Admin API  (/v1/admin/…)
// All paginated endpoints return Paginated<T> shape from Api::paginated()
// ─────────────────────────────────────────────────────────────────────────────
export const A = '/admin';

// Dashboard
export async function adminGetDashboard(): Promise<AdminDashboardData> {
  const { data } = await apiFetch<AdminDashboardData>(`${A}/dashboard`, {}, true);
  return data;
}

// Analytics
export async function adminGetAuditLogs(params?: Record<string, string>): Promise<Paginated<AuditLogRow>> {
  const qs = params ? '?' + new URLSearchParams(params).toString() : '';
  const { data, meta } = await apiFetch<AuditLogRow[]>(`${A}/analytics/audit-logs${qs}`, {}, true);
  return { data: Array.isArray(data) ? data : [], meta: meta as Paginated<unknown>['meta'] };
}

export async function adminGetRevenue(days = 30): Promise<RevenueRow[]> {
  const { data } = await apiFetch<RevenueRow[]>(`${A}/analytics/revenue?days=${days}`, {}, true);
  return Array.isArray(data) ? data : [];
}

export async function adminGetUserGrowth(days = 30): Promise<UserGrowthRow[]> {
  const { data } = await apiFetch<UserGrowthRow[]>(`${A}/analytics/user-growth?days=${days}`, {}, true);
  return Array.isArray(data) ? data : [];
}

// Users
export async function adminGetUsers(params?: Record<string, string>): Promise<Paginated<AdminUserData>> {
  const qs = params ? '?' + new URLSearchParams(params).toString() : '';
  const { data, meta } = await apiFetch<AdminUserData[]>(`${A}/users${qs}`, {}, true);
  return { data: Array.isArray(data) ? data : [], meta: meta as Paginated<unknown>['meta'] };
}

export async function adminGetUser(userId: string): Promise<AdminUserData> {
  const { data } = await apiFetch<AdminUserData>(`${A}/users/${userId}`, {}, true);
  return data;
}

export async function adminUpdateUser(userId: string, payload: Partial<AdminUserData>): Promise<AdminUserData> {
  const { data } = await apiFetch<AdminUserData>(`${A}/users/${userId}`, {
    method: 'PUT', body: JSON.stringify(payload),
  }, true);
  return data;
}

export async function adminSuspendUser(userId: string): Promise<AdminUserData> {
  const { data } = await apiFetch<AdminUserData>(`${A}/users/${userId}/suspend`, { method: 'POST' }, true);
  return data;
}

export async function adminActivateUser(userId: string): Promise<AdminUserData> {
  const { data } = await apiFetch<AdminUserData>(`${A}/users/${userId}/activate`, { method: 'POST' }, true);
  return data;
}

export async function adminDeleteUser(userId: string): Promise<void> {
  await apiFetch(`${A}/users/${userId}`, { method: 'DELETE' }, true);
}

export async function adminImpersonate(userId: string): Promise<{ token: string }> {
  // data = { token: string }
  const { data } = await apiFetch<{ token: string }>(`${A}/users/${userId}/impersonate`, { method: 'POST' }, true);
  return data;
}

export async function adminGetLoginHistory(userId: string): Promise<Record<string, unknown>[]> {
  const { data } = await apiFetch<Record<string, unknown>[]>(`${A}/users/${userId}/login-history`, {}, true);
  return Array.isArray(data) ? data : [];
}

export async function adminGrantSubscription(
  userId: string, planId: string, days: number,
): Promise<SubscriptionData> {
  const { data } = await apiFetch<SubscriptionData>(`${A}/users/${userId}/subscriptions/grant`, {
    method: 'POST', body: JSON.stringify({ plan_id: planId, days }),
  }, true);
  return data;
}

// Plans
export async function adminGetPlans(): Promise<PlanData[]> {
  const { data } = await apiFetch<PlanData[]>(`${A}/plans`, {}, true);
  return Array.isArray(data) ? data : [];
}

export async function adminCreatePlan(payload: Partial<PlanData>): Promise<PlanData> {
  const { data } = await apiFetch<PlanData>(`${A}/plans`, { method: 'POST', body: JSON.stringify(payload) }, true);
  return data;
}

export async function adminUpdatePlan(planId: string, payload: Partial<PlanData>): Promise<PlanData> {
  const { data } = await apiFetch<PlanData>(`${A}/plans/${planId}`, { method: 'PUT', body: JSON.stringify(payload) }, true);
  return data;
}

export async function adminTogglePlan(planId: string): Promise<PlanData> {
  const { data } = await apiFetch<PlanData>(`${A}/plans/${planId}/toggle`, { method: 'POST' }, true);
  return data;
}

export async function adminDeletePlan(planId: string): Promise<void> {
  await apiFetch(`${A}/plans/${planId}`, { method: 'DELETE' }, true);
}

// Subscriptions
export async function adminGetSubscriptions(params?: Record<string, string>): Promise<Paginated<SubscriptionData>> {
  const qs = params ? '?' + new URLSearchParams(params).toString() : '';
  const { data, meta } = await apiFetch<SubscriptionData[]>(`${A}/subscriptions${qs}`, {}, true);
  return { data: Array.isArray(data) ? data : [], meta: meta as Paginated<unknown>['meta'] };
}

export async function adminRevokeSubscription(subId: string): Promise<SubscriptionData> {
  const { data } = await apiFetch<SubscriptionData>(`${A}/subscriptions/${subId}/revoke`, { method: 'DELETE' }, true);
  return data;
}

export async function adminExtendSubscription(subId: string, days: number): Promise<SubscriptionData> {
  const { data } = await apiFetch<SubscriptionData>(`${A}/subscriptions/${subId}/extend`, {
    method: 'POST', body: JSON.stringify({ days }),
  }, true);
  return data;
}

// Matches (admin)
export async function adminGetMatches(params?: Record<string, string>): Promise<Paginated<MatchData>> {
  const qs = params ? '?' + new URLSearchParams(params).toString() : '';
  const { data, meta } = await apiFetch<MatchData[]>(`${A}/matches${qs}`, {}, true);
  return { data: Array.isArray(data) ? data : [], meta: meta as Paginated<unknown>['meta'] };
}

export async function adminSoftDeleteMatch(matchId: string): Promise<void> {
  await apiFetch(`${A}/matches/${matchId}`, { method: 'DELETE' }, true);
}

export async function adminForceDeleteMatch(matchId: string): Promise<void> {
  await apiFetch(`${A}/matches/${matchId}/force`, { method: 'DELETE' }, true);
}

export async function adminReassignMatch(matchId: string, authorId: string): Promise<MatchData> {
  const { data } = await apiFetch<MatchData>(`${A}/matches/${matchId}/reassign`, {
    method: 'PATCH', body: JSON.stringify({ author_id: authorId }),
  }, true);
  return data;
}

// Advertisements (admin)
export async function adminGetAdvertisements(params?: Record<string, string>): Promise<Paginated<AdvertisementData>> {
  const qs = params ? '?' + new URLSearchParams(params).toString() : '';
  const { data, meta } = await apiFetch<AdvertisementData[]>(`${A}/advertisements${qs}`, {}, true);
  return { data: Array.isArray(data) ? data : [], meta: meta as Paginated<unknown>['meta'] };
}

export async function adminSetAdStatus(adId: string, status: string): Promise<AdvertisementData> {
  const { data } = await apiFetch<AdvertisementData>(`${A}/advertisements/${adId}/status`, {
    method: 'PATCH', body: JSON.stringify({ status }),
  }, true);
  return data;
}

export async function adminDeleteAd(adId: string): Promise<void> {
  await apiFetch(`${A}/advertisements/${adId}`, { method: 'DELETE' }, true);
}

export async function adminGetAdAnalytics(adId: string): Promise<AdAnalyticsData> {
  const { data } = await apiFetch<AdAnalyticsData>(`${A}/advertisements/${adId}/analytics`, {}, true);
  return data;
}

// Payments (admin)
export async function adminGetPayments(params?: Record<string, string>): Promise<Paginated<PaymentData>> {
  const qs = params ? '?' + new URLSearchParams(params).toString() : '';
  const { data, meta } = await apiFetch<PaymentData[]>(`${A}/payments${qs}`, {}, true);
  return { data: Array.isArray(data) ? data : [], meta: meta as Paginated<unknown>['meta'] };
}

export async function adminGetRevenueSummary(): Promise<AdminRevenueData> {
  const { data } = await apiFetch<AdminRevenueData>(`${A}/payments/revenue`, {}, true);
  return data;
}

/** One line of an M-Pesa verification: what was checked and what came back. */
export interface PaymentVerificationCheck {
  key:    string;
  label:  string;
  status: 'pass' | 'fail' | 'warn' | 'pending' | 'skip';
  detail: string;
}

/** Result of checking an M-Pesa reference with M-Pesa (POST /admin/payments/{id}/verify). */
export interface PaymentVerification {
  id:           string;
  payment_id:   string;
  receipt:      string;
  /** pending = waiting on Safaricom · verified · unconfirmed = nothing wrong but not fully confirmed · rejected */
  status:       'pending' | 'verified' | 'unconfirmed' | 'rejected';
  summary:      string;
  checks:       PaymentVerificationCheck[];
  completed_at: string | null;
}

/** Checks a reference with M-Pesa. Safaricom answers asynchronously, so poll adminGetVerification while 'pending'. */
export async function adminVerifyPayment(paymentId: string, reference: string): Promise<PaymentVerification> {
  const { data } = await apiFetch<PaymentVerification>(`${A}/payments/${paymentId}/verify`, {
    method: 'POST', body: JSON.stringify({ reference }),
  }, true);
  return data;
}

export async function adminGetVerification(paymentId: string, verificationId: string): Promise<PaymentVerification> {
  const { data } = await apiFetch<PaymentVerification>(`${A}/payments/${paymentId}/verifications/${verificationId}`, {}, true);
  return data;
}

/** Only works after the same reference has been verified. `acknowledgeUnconfirmed` is needed when M-Pesa couldn't fully confirm it. */
export async function adminConfirmPayment(paymentId: string, transactionCode: string, acknowledgeUnconfirmed = false): Promise<PaymentData> {
  const { data } = await apiFetch<PaymentData>(`${A}/payments/${paymentId}/confirm`, {
    method: 'POST', body: JSON.stringify({ transaction_code: transactionCode, acknowledge_unconfirmed: acknowledgeUnconfirmed }),
  }, true);
  return data;
}

/** Marks a completed payment refunded and switches off what it paid for. The money is returned outside the platform. */
export async function adminRefundPayment(paymentId: string, reason = ''): Promise<PaymentData> {
  const { data } = await apiFetch<PaymentData>(`${A}/payments/${paymentId}/refund`, {
    method: 'POST', body: JSON.stringify({ reason }),
  }, true);
  return data;
}

// Notifications (admin)
export async function adminBroadcastNotification(payload: {
  title: string; body: string; role?: string; status?: string; user_ids?: string[];
}): Promise<{ recipient_count: number }> {
  const { data } = await apiFetch<{ recipient_count: number }>(`${A}/notifications/broadcast`, {
    method: 'POST', body: JSON.stringify(payload),
  }, true);
  return data;
}

// System (admin)
export async function adminGetHealth(): Promise<SystemHealthData> {
  const { data } = await apiFetch<SystemHealthData>(`${A}/system/health`, {}, true);
  return data;
}

export async function adminClearCache(): Promise<void> {
  await apiFetch(`${A}/system/cache/clear`, { method: 'POST' }, true);
}

export async function adminGetFailedJobs(params?: Record<string, string>): Promise<Paginated<FailedJob>> {
  const qs = params ? '?' + new URLSearchParams(params).toString() : '';
  const { data, meta } = await apiFetch<FailedJob[]>(`${A}/system/failed-jobs${qs}`, {}, true);
  return { data: Array.isArray(data) ? data : [], meta: meta as Paginated<unknown>['meta'] };
}

export async function adminRetryJob(id: number): Promise<void> {
  await apiFetch(`${A}/system/failed-jobs/${id}/retry`, { method: 'POST' }, true);
}

export async function adminFlushFailedJobs(): Promise<void> {
  await apiFetch(`${A}/system/failed-jobs`, { method: 'DELETE' }, true);
}

// ─────────────────────────────────────────────────────────────────────────────
// Trash / Restore helpers  (all entities support ?deleted=true, POST /{id}/restore, DELETE /{id}/force)
// ─────────────────────────────────────────────────────────────────────────────

// Users – trash
export async function adminGetTrashedUsers(params?: Record<string, string>): Promise<Paginated<AdminUserData>> {
  const base: Record<string, string> = { deleted: 'true', ...(params ?? {}) };
  const qs = '?' + new URLSearchParams(base).toString();
  const { data, meta } = await apiFetch<AdminUserData[]>(`${A}/users${qs}`, {}, true);
  return { data: Array.isArray(data) ? data : [], meta: meta as Paginated<unknown>['meta'] };
}

export async function adminRestoreUser(userId: string): Promise<AdminUserData> {
  const { data } = await apiFetch<AdminUserData>(`${A}/users/${userId}/restore`, { method: 'POST' }, true);
  return data;
}

export async function adminForceDeleteUser(userId: string): Promise<void> {
  await apiFetch(`${A}/users/${userId}/force`, { method: 'DELETE' }, true);
}

// Matches – trash
export async function adminGetTrashedMatches(params?: Record<string, string>): Promise<Paginated<MatchData>> {
  const base: Record<string, string> = { deleted: 'true', ...(params ?? {}) };
  const qs = '?' + new URLSearchParams(base).toString();
  const { data, meta } = await apiFetch<MatchData[]>(`${A}/matches${qs}`, {}, true);
  return { data: Array.isArray(data) ? data : [], meta: meta as Paginated<unknown>['meta'] };
}

export async function adminRestoreMatch(matchId: string): Promise<MatchData> {
  const { data } = await apiFetch<MatchData>(`${A}/matches/${matchId}/restore`, { method: 'POST' }, true);
  return data;
}

// Advertisements – trash
export async function adminGetTrashedAds(params?: Record<string, string>): Promise<Paginated<AdvertisementData>> {
  const base: Record<string, string> = { deleted: 'true', ...(params ?? {}) };
  const qs = '?' + new URLSearchParams(base).toString();
  const { data, meta } = await apiFetch<AdvertisementData[]>(`${A}/advertisements${qs}`, {}, true);
  return { data: Array.isArray(data) ? data : [], meta: meta as Paginated<unknown>['meta'] };
}

export async function adminRestoreAd(adId: string): Promise<AdvertisementData> {
  const { data } = await apiFetch<AdvertisementData>(`${A}/advertisements/${adId}/restore`, { method: 'POST' }, true);
  return data;
}

export async function adminForceDeleteAd(adId: string): Promise<void> {
  await apiFetch(`${A}/advertisements/${adId}/force`, { method: 'DELETE' }, true);
}

// Plans – trash
export async function adminGetTrashedPlans(): Promise<PlanData[]> {
  const { data } = await apiFetch<PlanData[]>(`${A}/plans/deleted`, {}, true);
  return Array.isArray(data) ? data : [];
}

export async function adminRestorePlan(planId: string): Promise<PlanData> {
  const { data } = await apiFetch<PlanData>(`${A}/plans/${planId}/restore`, { method: 'POST' }, true);
  return data;
}

export async function adminForceDeletePlan(planId: string): Promise<void> {
  await apiFetch(`${A}/plans/${planId}/force`, { method: 'DELETE' }, true);
}

// Admin: match analytics overview
// Route: GET /admin/analytics/matches?days=N
export async function adminGetMatchAnalytics(days = 30): Promise<AdminMatchAnalyticsData> {
  const { data } = await apiFetch<AdminMatchAnalyticsData>(`${A}/analytics/matches?days=${days}`, {}, true);
  return data;
}

// Admin: global ad performance
// Route: GET /admin/analytics/ads?days=N
export async function adminGetAdPerformance(days = 30): Promise<AdminAdPerformanceData> {
  const { data } = await apiFetch<AdminAdPerformanceData>(`${A}/analytics/ads?days=${days}`, {}, true);
  return data;
}

// Admin: device / browser / OS analytics
// Route: GET /admin/analytics/devices?days=N
export async function adminGetDeviceAnalytics(days = 30): Promise<AdminDeviceAnalyticsData> {
  const { data } = await apiFetch<AdminDeviceAnalyticsData>(`${A}/analytics/devices?days=${days}`, {}, true);
  return data;
}

// Admin: log / request analytics
// Route: GET /admin/analytics/logs?days=N
export async function adminGetLogAnalytics(days = 30): Promise<AdminLogAnalyticsData> {
  const { data } = await apiFetch<AdminLogAnalyticsData>(`${A}/analytics/logs?days=${days}`, {}, true);
  return data;
}

// Finance admins: vet advertisers
export interface AdminAdvertiserRow extends AdvertiserProfile {
  id: string; user_id: string; created_at?: string;
  user?: { id: string; name: string; email: string; phone?: string; status?: string; created_at?: string };
}
export interface VettingCounts { pending_vetting: number; approved: number; rejected: number; suspended: number; pending_league: number; total: number }
export type VettingFilter = '' | 'pending_vetting' | 'approved' | 'rejected' | 'suspended' | 'pending_license' | 'pending_league' | 'league_sponsors';

/** Searchable, filterable, paginated. Built for thousands of advertisers. */
export async function adminGetAdvertisers(params: { filter?: VettingFilter; q?: string; category?: string; page?: number; per_page?: number } = {}):
  Promise<{ data: AdminAdvertiserRow[]; meta: Paginated<AdminAdvertiserRow>['meta']; counts: VettingCounts }> {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== '') qs.set(k, String(v)); });
  const { data, meta } = await apiFetch<AdminAdvertiserRow[]>(`${A}/advertisers${qs.size ? `?${qs}` : ''}`, {}, true);
  return { data: Array.isArray(data) ? data : [], meta: meta as Paginated<AdminAdvertiserRow>['meta'], counts: (meta as { counts?: VettingCounts }).counts ?? { pending_vetting: 0, approved: 0, rejected: 0, suspended: 0, pending_league: 0, total: 0 } };
}
const vet = (userId: string, action: string, body: object = {}) =>
  apiFetch(`${A}/advertisers/${userId}/${action}`, { method: 'POST', body: JSON.stringify(body) }, true);
export async function adminApproveAdvertiser(userId: string): Promise<void> { await vet(userId, 'approve'); }
export async function adminRejectAdvertiser(userId: string, reason: string): Promise<void> { await vet(userId, 'reject', { reason }); }
/** Stops every ad, suspends the account, and means no refund. */
export async function adminReportViolation(userId: string, reason: string): Promise<{ ads_stopped: number }> {
  const { meta } = await vet(userId, 'violation', { reason });
  return { ads_stopped: Number(meta.ads_stopped ?? 0) };
}
export async function adminVerifyLicense(userId: string): Promise<void> { await vet(userId, 'verify-license'); }
export async function adminApproveLeagueSponsor(userId: string): Promise<void> { await vet(userId, 'approve-league'); }
export async function adminRevokeLeagueSponsor(userId: string): Promise<void> { await vet(userId, 'revoke-league'); }

// ─────────────────────────────────────────────────────────────────────────────
// Role dashboards: finance and content admins each get their own
// ─────────────────────────────────────────────────────────────────────────────
export interface FinanceDashboard {
  revenue: { today: number; this_month: number; total: number; refunded: number; bid_cost_kept: number; by_day: { date: string; total: number; transactions: number }[] };
  payments: { pending: number; failed_7d: number; recent: { id: string; amount: number; type: string; status: string; created_at: string; user?: { name: string; email: string } | null }[] };
  subscriptions: { active: number; by_plan: Record<string, number>; expiring_7d: number; new_this_month: number };
  ads: { active: number; pending: number; stopped: number; by_type: Record<string, number> };
  bids: { match: BidStatusCounts; league: BidStatusCounts; value_open: number };
  vetting: { pending: number; license_pending: number; league_applications: number; suspended: number; oldest_waiting: { id: string; user_id: string; business_name: string; category: string; created_at: string }[] };
}
export interface BidStatusCounts { won: number; lost: number; pending: number; failed: number }
export async function adminGetFinanceDashboard(): Promise<FinanceDashboard> {
  const { data } = await apiFetch<FinanceDashboard>(`${A}/finance/dashboard`, {}, true);
  return data;
}

export interface ContentMatchRow { id: string; home: string; away: string; league: string | null; status: string; date: string | null; score: string }
export interface ContentDashboard {
  counts: { matches: number; clubs: number; leagues: number; players: number; referees: number; broadcasters: number };
  matches: { live: number; scheduled: number; completed: number; cancelled: number; live_now: ContentMatchRow[]; next_up: ContentMatchRow[] };
  this_week: { matches: number; clubs: number; leagues: number; players: number };
  attention: { clubs_without_logo: number; players_without_photo: number; upcoming_without_referee: number; leagues_without_matches: number; clubs_without_players: number };
  top_leagues: { id: string; name: string; region: string | null; matches: number }[];
  recent: { clubs: { id: string; name: string; created_at: string }[]; leagues: { id: string; name: string; created_at: string }[] };
}
export async function adminGetContentDashboard(): Promise<ContentDashboard> {
  const { data } = await apiFetch<ContentDashboard>(`${A}/content/dashboard`, {}, true);
  return data;
}

/** Every bid on the platform with refund detail (finance). */
export interface AdminBidRow {
  id: string; scope: 'match' | 'league'; target: string; period: string; advertiser: string | null; email: string | null; ad_title: string | null;
  amount: number; status: string; slot_rank: number | null; fee_amount: number; refund_amount: number; refunded_at: string | null; payment_id: string | null; created_at: string;
}
export async function adminGetBids(params: { scope?: string; status?: string; q?: string; page?: number } = {}): Promise<Paginated<AdminBidRow>> {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== '') qs.set(k, String(v)); });
  const { data, meta } = await apiFetch<AdminBidRow[]>(`${A}/bids${qs.size ? `?${qs}` : ''}`, {}, true);
  return { data: Array.isArray(data) ? data : [], meta: meta as Paginated<AdminBidRow>['meta'] };
}

// ─────────────────────────────────────────────────────────────────────────────
// Content admin: browse, delete and restore football data
// ─────────────────────────────────────────────────────────────────────────────
export type AdminResource = 'clubs' | 'leagues' | 'players' | 'referees';
export async function adminListResource<T = Record<string, any>>(resource: AdminResource, params: { search?: string; deleted?: boolean; page?: number; per_page?: number; [k: string]: unknown } = {}): Promise<Paginated<T>> {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => { if (v !== undefined && v !== '' && v !== false) qs.set(k, v === true ? '1' : String(v)); });
  const { data, meta } = await apiFetch<T[]>(`${A}/${resource}${qs.size ? `?${qs}` : ''}`, {}, true);
  return { data: Array.isArray(data) ? data : [], meta: meta as Paginated<T>['meta'] };
}
export async function adminDeleteResource(resource: AdminResource, id: string): Promise<void> { await apiFetch(`${A}/${resource}/${id}`, { method: 'DELETE' }, true); }
export async function adminUpdateResource(resource: AdminResource, id: string, body: Record<string, unknown>): Promise<void> { await apiFetch(`${A}/${resource}/${id}`, { method: 'PUT', body: JSON.stringify(body) }, true); }
export async function adminRestoreResource(resource: AdminResource, id: string): Promise<void> { await apiFetch(`${A}/${resource}/${id}/restore`, { method: 'POST', body: JSON.stringify({}) }, true); }

// ─────────────────────────────────────────────────────────────────────────────
export interface AdminAccount {
  id: string; name: string; email: string; phone: string | null;
  role: 'superadmin' | 'admin_finance' | 'admin_content'; role_label: string; status: string; created_at: string;
}

export interface AdminRoleOption { value: AdminAccount['role']; label: string; description: string }

export async function adminGetAdmins(params?: Record<string, string>): Promise<Paginated<AdminAccount>> {
  const qs = params ? `?${new URLSearchParams(params)}` : '';
  const { data, meta } = await apiFetch<AdminAccount[]>(`${A}/admins${qs}`, {}, true);
  return { data: Array.isArray(data) ? data : [], meta: meta as Paginated<AdminAccount>['meta'] };
}

export async function adminGetAdminRoles(): Promise<AdminRoleOption[]> {
  const { data } = await apiFetch<AdminRoleOption[]>(`${A}/admins/roles`, {}, true);
  return Array.isArray(data) ? data : [];
}

export async function adminCreateAdmin(payload: { name: string; email: string; phone: string; role: AdminAccount['role']; password?: string }):
  Promise<{ admin: AdminAccount; temporaryPassword: string | null }> {
  const { data, meta } = await apiFetch<AdminAccount>(`${A}/admins`, { method: 'POST', body: JSON.stringify(payload) }, true);
  return { admin: data, temporaryPassword: (meta.temporary_password as string) ?? null };
}

export async function adminUpdateAdmin(id: string, payload: Partial<Pick<AdminAccount, 'name' | 'email' | 'phone' | 'role'>>): Promise<AdminAccount> {
  const { data } = await apiFetch<AdminAccount>(`${A}/admins/${id}`, { method: 'PUT', body: JSON.stringify(payload) }, true);
  return data;
}

export async function adminSuspendAdmin(id: string):  Promise<void> { await apiFetch(`${A}/admins/${id}/suspend`,  { method: 'POST', body: JSON.stringify({}) }, true); }

export async function adminActivateAdmin(id: string): Promise<void> { await apiFetch(`${A}/admins/${id}/activate`, { method: 'POST', body: JSON.stringify({}) }, true); }

export async function adminResetAdminPassword(id: string): Promise<string> {
  const { meta } = await apiFetch(`${A}/admins/${id}/reset-password`, { method: 'POST', body: JSON.stringify({}) }, true);
  return String(meta.temporary_password ?? '');
}

export async function adminDeleteAdmin(id: string): Promise<void> { await apiFetch(`${A}/admins/${id}`, { method: 'DELETE' }, true); }

// Advertiser review page: everything needed to decide on one advertiser
export interface AdminAdvertiserDetail {
  profile: AdminAdvertiserRow;
  vetted_by?: string | null;
  license_verified_by?: string | null;
  policy_accepted_at?: string | null;
  stats: { ads_total: number; ads_active: number; match_bids: number; league_bids: number };
  recent_ads: { id: string; title: string; status: string; created_at: string }[];
}
export async function adminGetAdvertiser(userId: string): Promise<AdminAdvertiserDetail> {
  const { data } = await apiFetch<AdminAdvertiserDetail>(`${A}/advertisers/${userId}`, {}, true);
  return data;
}

// Ownership transfer (content admin): settle a dispute by moving a club, league or match to another broadcaster
export type OwnableKind = 'club' | 'league' | 'match';
const OWN_PATH: Record<OwnableKind, string> = { club: 'clubs', league: 'leagues', match: 'matches' };
export async function adminTransferOwnership(kind: OwnableKind, id: string, authorId: string, reason: string): Promise<void> {
  await apiFetch(`${A}/${OWN_PATH[kind]}/${id}/transfer-ownership`, { method: 'PATCH', body: JSON.stringify({ author_id: authorId, reason }) }, true);
}

// Misconduct flag (content admin): a flagged match earns its broadcaster no ad revenue.
export async function adminFlagMatch(matchId: string, reason: string): Promise<void> {
  await apiFetch(`${A}/matches/${matchId}/flag`, { method: 'POST', body: JSON.stringify({ reason }) }, true);
}
export async function adminClearMatchFlag(matchId: string, note: string): Promise<void> {
  await apiFetch(`${A}/matches/${matchId}/flag`, { method: 'DELETE', body: JSON.stringify({ note }) }, true);
}

// ─────────────────────────────────────────────────────────────────────────────
// Feature restrictions: switch a feature off to stop misuse (all broadcasters, one, or by criteria like streaming to YouTube/Facebook)
// ─────────────────────────────────────────────────────────────────────────────
/** all · selected (hand-picked group) · sample (an A/B split by percentage) · criteria (streams to…) · broadcaster (one person; older records) */
export type RestrictionScope = 'all' | 'broadcaster' | 'selected' | 'sample' | 'criteria';
export interface RestrictionOptions {
  features: { key: string; label: string; description: string; /** 'billing' = a pilot of how clubs pay */ group?: string; /** false = broadcasters are not told */ notify?: boolean }[];
  platforms: { key: string; label: string }[];
}
export interface AdminRestriction {
  id: string; feature: string; feature_label: string; scope: RestrictionScope;
  user: { id: string; name: string; email: string } | null;
  criteria: { streams_to?: string[]; user_ids?: string[]; percent?: number; group?: 'A' | 'B' } | null;
  group?: string | null;
  /** the first few names of a hand-picked group */
  selected?: string[];
  /** billing pilots: what the group bought since it began */
  pilot?: PilotStats | null;
  reason: string; is_active: boolean;
  created_by: string | null; created_at: string | null;
  lifted_by: string | null; lifted_at: string | null; lift_note: string | null;
}
export interface PilotStats {
  broadcasters: number; since: string | null;
  monthly: { purchases: number; kes: number; buyers: number };
  per_match: { purchases: number; kes: number; buyers: number };
}
export interface RestrictionInput {
  feature: string; scope: RestrictionScope; user_id?: string;
  criteria?: { streams_to?: string[]; user_ids?: string[]; percent?: number; group?: 'A' | 'B' };
  reason?: string;
}
export interface RestrictionPreview {
  broadcasters: number; matches_with_revenue?: number; earnings_withheld?: number;
  /** billing pilots */
  with_active_subscription?: number; without_payment_option?: number;
}

export async function adminGetRestrictionOptions(): Promise<RestrictionOptions> {
  const { data } = await apiFetch<RestrictionOptions>(`${A}/restrictions/options`, {}, true);
  return data;
}
export async function adminGetRestrictions(params: Record<string, string>): Promise<Paginated<AdminRestriction>> {
  const { data, meta } = await apiFetch<AdminRestriction[] | { data: AdminRestriction[]; current_page: number; per_page: number; total: number; last_page: number; from: number | null; to: number | null }>(`${A}/restrictions?${new URLSearchParams(params)}`, {}, true);
  // Flat list + meta is the norm; also accept a paginator nested inside `data`.
  if (Array.isArray(data)) return { data, meta: meta as Paginated<unknown>['meta'] };
  const { data: rows, ...nested } = (data ?? {}) as { data?: AdminRestriction[] } & Record<string, unknown>;
  return { data: Array.isArray(rows) ? rows : [], meta: ((meta && Object.keys(meta).length ? meta : nested) as unknown) as Paginated<unknown>['meta'] };
}
export async function adminPreviewRestriction(input: RestrictionInput): Promise<RestrictionPreview> {
  const { data } = await apiFetch<RestrictionPreview>(`${A}/restrictions/preview`, { method: 'POST', body: JSON.stringify(input) }, true);
  return data;
}
export async function adminCreateRestriction(input: RestrictionInput): Promise<void> {
  await apiFetch(`${A}/restrictions`, { method: 'POST', body: JSON.stringify(input) }, true);
}
export async function adminLiftRestriction(id: string, note: string): Promise<void> {
  await apiFetch(`${A}/restrictions/${id}/lift`, { method: 'POST', body: JSON.stringify({ note }) }, true);
}
