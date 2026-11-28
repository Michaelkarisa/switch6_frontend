import { type AdminUserData } from './admin';
import { apiFetch } from './core';

/** AdPayment model */
export interface PaymentData {
  id:               string;
  user_id:          string;
  amount:           number;
  currency:         string;
  payment_method:   'mpesa' | 'card' | 'bank_transfer';
  reference:        string | null;
  transaction_code: string | null;
  status:           'pending' | 'completed' | 'failed' | 'refunded';
  type:             'subscription' | 'advertisement';
  paid_at:          string | null;
  notes:            string | null;
  phone:            string;
  created_at?:      string;
  failure_reason?:  string | null;
  /** Admin list only: who paid. */
  user?:            Pick<AdminUserData, 'id' | 'name' | 'email'> | null;
  /** What the payment was for. Preferred source for the admin "Paid for" column. */
  purpose?:         PaymentPurpose | null;
  /** Fallbacks if the API sends the related record instead of `purpose`. */
  advertisement?:   { id: string; title: string } | null;
  subscription?:    { id: string; plan?: { name: string } | null } | null;
}

/** What a payment was made for (subscription, an ad campaign, or slot bids). */
export interface PaymentPurpose {
  kind:    'subscription' | 'advertisement' | 'bid' | 'other';
  /** Headline, e.g. the ad title or "Pro plan". */
  label:   string;
  /** Optional second line, e.g. "720p · 30 days" or "3 slot bids". */
  detail?: string | null;
}

/**
 * Re-send the M-Pesa prompt (STK push) for a payment that failed or never got an answer. Same payment, so it
 * stays linked to its ad / bids / plan. POST /payments/{payment}/retry  body { phone }  → PaymentData ('pending')
 * (409 if a prompt was sent in the last ~90s, 422 if already paid/refunded.) Poll /payments/{id}/status after.
 */
export async function retryPayment(paymentId: string, phone: string): Promise<PaymentData> {
  const { data } = await apiFetch<PaymentData>(`/payments/${paymentId}/retry`, {
    method: 'POST', body: JSON.stringify({ phone }),
  }, true);
  return data;
}

/**
 * Pay for an ad that has no payment yet and send the M-Pesa prompt.
 * POST /ads/{advertisement}/payments  body { phone }  → data = PaymentData (status 'pending')
 * (If the ad already has a payment the server retries that one, so this is safe to call either way.)
 */
export async function payForAdvertisement(adId: string, phone: string): Promise<PaymentData> {
  const { data } = await apiFetch<PaymentData>(`/ads/${adId}/payments`, {
    method: 'POST', body: JSON.stringify({ phone }),
  }, true);
  return data;
}

export async function failAdPayment(paymentId: string, reason?: string): Promise<PaymentData> {
  const { data } = await apiFetch<PaymentData>(`/payments/${paymentId}/fail`, {
    method: 'POST', body: JSON.stringify({ reason: reason ?? '' }),
  }, true);
  return data;
}

export async function getPayments(type: string): Promise<PaymentData[]> {
  const { data } = await apiFetch<PaymentData[]>(`/${type}/payments`, {}, true);
  return Array.isArray(data) ? data : [];
}

/** Poll GET /payments/{id}/status — mirrors "latest transaction status" on the backend. */
export async function getPaymentStatus(paymentId: string): Promise<PaymentData> {
  const { data } = await apiFetch<PaymentData>(`/payments/${paymentId}/status`, {}, true);
  return data;
}

/**
 * Poll a payment until it reaches a terminal status (completed/failed) or
 * the timeout elapses. Used instead of a fake fixed delay so the UI
 * reflects what the M-Pesa callback actually confirmed.
 */
export async function pollPaymentUntilSettled(
  paymentId: string,
  { intervalMs = 2500, timeoutMs = 60000 }: { intervalMs?: number; timeoutMs?: number } = {},
): Promise<PaymentData> {
  const deadline = Date.now() + timeoutMs;
  let last: PaymentData | null = null;

  while (Date.now() < deadline) {
    last = await getPaymentStatus(paymentId);
    if (last.status === 'completed' || last.status === 'failed' || last.status === 'refunded') {
      return last;
    }
    await new Promise(r => setTimeout(r, intervalMs));
  }

  if (last) return last;
  throw new Error('Payment is taking longer than expected. Check your phone for the M-Pesa prompt.');
}

export async function getMyPayments(): Promise<PaymentData[]> {
  const response = await apiFetch<PaymentData[]>('/payments/my', {}, true);
  console.log("MY",response.data);
  return Array.isArray(response.data) ? response.data : [];
}
