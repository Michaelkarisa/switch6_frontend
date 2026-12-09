import { type AdminUserData } from './admin';
import { apiFetch } from './core';

/** Plan model */
export interface PlanData {
  id:                 string;
  name:               string;
  slug:               string;
  description:        string | null;
  currency:           string | null;
  price:              number;
  /** KES for one match, plus the video-quality charge. null = only sold monthly. */
  match_price?:       number | null;
  /** What one match costs: the admin's per-match price, else the monthly price ÷ average matches per month. null = monthly only. */
  effective_match_price?: number | null;
  /** quality → KES added to ONE match (the monthly quality charge ÷ matches per month), from the server. */
  match_quality_prices?: Record<string, number>;
  duration_days:      number;
  max_matches:        number | null;
  max_cameras:        number | null;
  quality:            number[];
  ads_enabled:        boolean;
  analytics_enabled:  boolean;
  is_active:          boolean;
  most_popular?:      boolean;
  created_at?:        string;
  deleted_at?:        string | null;  // soft-delete timestamp
}

/** UserPlanSubscription model */
export interface SubscriptionData {
  id:                     string;
  user_id:                string;
  plan_id:                string;
  plan?:                  PlanData;
  user?:                  Pick<AdminUserData, 'id' | 'name' | 'email'>;
  status:                 'active' | 'expired' | 'cancelled' | 'grace';
  starts_at:              string;
  expires_at:             string;
  cancelled_at:           string | null;
  expiry_warning_sent_at: string | null;
  payment_id:             string | null;
  created_at?:            string;
}

// ─────────────────────────────────────────────────────────────────────────────
// Plans & Subscriptions
// GET /plans → data = Plan[]
// POST /plans/{plan}/subscribe → data = SubscriptionData, meta.subscription_id, meta.expires_at
// GET /subscriptions/current → data = SubscriptionData | null
// GET /subscriptions/history → data = SubscriptionData[]
// DELETE /subscriptions/{id} → data = SubscriptionData
// ─────────────────────────────────────────────────────────────────────────────
export async function getPlans(): Promise<PlanData[]> {
  const { data } = await apiFetch<PlanData[]>('/plans');
  return Array.isArray(data) ? data : [];
}

export async function getPlan(planId: string): Promise<PlanData> {
  const { data } = await apiFetch<PlanData>(`/plans/${planId}`);
  return data;
}

export async function subscribeToPlan(planId: string, quality: number,paymentDetails:any,method: string): Promise<SubscriptionData> {
  const { data } = await apiFetch<SubscriptionData>(`/plans/${planId}/subscribe`, {
    method: 'POST', body: JSON.stringify({ plan_id:planId, quality:quality,details:paymentDetails,method:method}),
  }, true);
  return data;
}

export async function cancelSubscription(subscriptionId: string): Promise<SubscriptionData> {
  const { data } = await apiFetch<SubscriptionData>(`/subscriptions/${subscriptionId}`, {
    method: 'DELETE',
  }, true);
  return data;
}

export async function getCurrentSubscription(): Promise<SubscriptionData | null> {
  const { data } = await apiFetch<SubscriptionData | null>('/subscriptions/current', {}, true);
  return data;
}

export async function getSubscriptionHistory(): Promise<SubscriptionData[]> {
  const { data } = await apiFetch<SubscriptionData[]>('/subscriptions/history', {}, true);
  return Array.isArray(data) ? data : [];
}

// ─────────────────────────────────────────────────────────────────────────────
// Pay per match: POST /v1/match-passes · GET /v1/match-passes
// A pass unlocks ONE match at the plan's per-match price plus the video-quality charge.
// ─────────────────────────────────────────────────────────────────────────────
export interface MatchPassData {
  id: string;
  match_id: string;
  plan_id: string;
  payment_id: string | null;
  quality: number;
  amount: number;
  status: 'inactive' | 'active' | 'cancelled';
  created_at?: string;
  plan?: { id: string; name: string; slug: string };
  match?: { id: string; status: string; match_date?: string; home_club?: { name: string }; away_club?: { name: string } };
}

export async function buyMatchPass(matchId: string, planId: string, quality: number, paymentDetails: any, method: string): Promise<MatchPassData> {
  const { data } = await apiFetch<MatchPassData>('/match-passes', {
    method: 'POST', body: JSON.stringify({ match_id: matchId, plan_id: planId, quality, details: paymentDetails, method }),
  }, true);
  return data;
}

export async function getMatchPasses(): Promise<MatchPassData[]> {
  const { data } = await apiFetch<MatchPassData[]>('/match-passes', {}, true);
  return Array.isArray(data) ? data : [];
}

// ─────────────────────────────────────────────────────────────────────────────
// Which ways of paying this broadcaster can use. An admin may pilot one of them with a group of clubs, so one may be off.
// GET /v1/billing/options
// ─────────────────────────────────────────────────────────────────────────────
export interface BillingOptions { monthly: boolean; per_match: boolean }
export async function getBillingOptions(): Promise<BillingOptions> {
  const { data } = await apiFetch<BillingOptions>('/billing/options', {}, true);
  return { monthly: data?.monthly !== false, per_match: data?.per_match !== false };
}
