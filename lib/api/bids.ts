import { type AdvertisementData } from './ads';
import { apiFetch } from './core';
import { type MatchData } from './matches';

// ─────────────────────────────────────────────────────────────────────────────
// Match Bids (bid tab)
// GET  /match-bids/matches → data = MatchData[] (ranked by traction, filterable)
// GET  /match-bids/base-price?period= → data = { period, base_price }
// POST /match-bids → data = { advertisement: AdvertisementData, payment_id, total }
// GET  /match-bids/my → data = MatchBidData[]
// ─────────────────────────────────────────────────────────────────────────────
/**
 * When an ad plays.
 *   before_match  the moment the match session goes active
 *   first_half / second_half  IMAGE ads only: shown again every 10 minutes through the half
 *   halftime, fulltime
 * Video takes the whole screen, so it can only use before_match, halftime and fulltime.
 */
export type BidPeriod = 'before_match' | 'first_half' | 'halftime' | 'second_half' | 'fulltime';

export const AD_PERIODS: BidPeriod[] = ['before_match', 'first_half', 'halftime', 'second_half', 'fulltime'];
export const VIDEO_PERIODS: BidPeriod[] = ['before_match', 'halftime', 'fulltime'];
export const IN_MATCH_PERIODS: BidPeriod[] = ['first_half', 'second_half'];
/** Periods a format may be bought for (video is limited to the natural breaks). */
export const periodsForFormat = (format: 'video' | 'image' | 'banner'): BidPeriod[] => (format === 'video' ? VIDEO_PERIODS : AD_PERIODS);

export interface MatchBidData {
  id:                string;
  match_id:          string;
  advertisement_id:  string;
  user_id:           string;
  payment_id:        string | null;
  period:            BidPeriod;
  slot_rank:         number | null;
  amount:            number;
  currency:          string;
  status:            'pending_payment' | 'pending' | 'won' | 'lost' | 'refunded';
  created_at?:       string;
  match?: MatchData;
  ad?:    AdvertisementData;
}

export interface BidEntry {
  match_id: string;
  period:   BidPeriod;
  amount:   number;
}

export async function getBidEligibleMatches(filters?: {
  date?: string; stadium?: string; club_id?: string;
}): Promise<MatchData[]> {
  const qs = filters ? '?' + new URLSearchParams(
    Object.fromEntries(Object.entries(filters).filter(([, v]) => !!v)) as Record<string, string>
  ).toString() : '';
  const { data } = await apiFetch<MatchData[]>(`/match-bids/matches${qs}`, {}, true);
  return Array.isArray(data) ? data : [];
}

export async function getBidBasePrice(period: BidPeriod): Promise<number> {
  const { data } = await apiFetch<{ period: string; base_price: number }>(`/match-bids/base-price?period=${period}`, {}, true);
  return data.base_price;
}

export interface BidAuctionStatus {
  base_price:        number;
  current_highest:   number;
  minimum_next_bid:  number;
  deadline:          string | null;
  bidding_closed:    boolean;
  /** Places in this slot and how many are already taken. */
  slots_total?:      number;
  bids_count?:       number;
}

/** Live snapshot of a match+period auction: current leading bid, minimum to outbid it, and the 1-hour deadline. */
export async function getBidAuctionStatus(matchId: string, period: BidPeriod): Promise<BidAuctionStatus> {
  const { data } = await apiFetch<BidAuctionStatus>(`/match-bids/status?match_id=${matchId}&period=${period}`, {}, true);
  return data;
}

export async function createBidCampaign(payload: {
  title: string; file: File; bids: BidEntry[]; details: { phone: string };
  ad_format?: 'image' | 'banner'; width?: number; height?: number;
  target_tags?: string[]; currency?: string;
}): Promise<{ advertisement: AdvertisementData; payment_id: string; total: number }> {
  const form = new FormData();
  form.append('title', payload.title);
  form.append('ad_format', payload.ad_format ?? 'image');
  if (payload.width)  form.append('width',  String(payload.width));
  if (payload.height) form.append('height', String(payload.height));
  form.append('file', payload.file);
  form.append('currency', payload.currency ?? 'KES');
  form.append('method', 'mpesa');
  form.append('details[phone]', payload.details.phone);
  payload.bids.forEach((b, i) => {
    form.append(`bids[${i}][match_id]`, b.match_id);
    form.append(`bids[${i}][period]`, b.period);
    form.append(`bids[${i}][amount]`, String(b.amount));
  });
  const { data } = await apiFetch<{ advertisement: AdvertisementData; payment_id: string; total: number }>('/match-bids', {
    method: 'POST', body: form,
  }, true);
  return data;
}

export async function getMyBids(): Promise<MatchBidData[]> {
  const { data } = await apiFetch<MatchBidData[]>('/match-bids/my', {}, true);
  return Array.isArray(data) ? data : [];
}


// ─────────────────────────────────────────────────────────────────────────────
// "Bids on my ads": every bid the signed-in advertiser placed, won, lost, pending or payment failed
// ─────────────────────────────────────────────────────────────────────────────
export type BidGroup = 'won' | 'lost' | 'pending' | 'failed';
export interface AdvertiserBidRow {
  id: string; scope: 'match' | 'league'; target: string; match_date: string | null; period: BidPeriod;
  amount: number; status: 'won' | 'completed' | 'lost' | 'pending' | 'pending_payment' | 'payment_failed' | string; slot_rank: number | null;
  ad: { id: string; title: string; ad_format: string; status: string } | null;
  /** The non-refundable 5% bid cost, and the 95% that came back. */
  fee_amount: number; refund_amount: number; refunded_at: string | null;
  /** For a lost bid not refunded yet: what to expect. */
  expected_refund: number | null; expected_fee: number | null; payment_id: string | null; created_at: string;
}
export interface AdvertiserBidsPage {
  rows: AdvertiserBidRow[]; page: number; lastPage: number; total: number;
  counts: Record<'all' | BidGroup, number>;
  totals: { bid_value: number; refunded: number; bid_cost_kept: number };
  feePercent: number;
}
export async function getAdvertiserBids(status?: BidGroup, page = 1): Promise<AdvertiserBidsPage> {
  const qs = new URLSearchParams({ page: String(page) });
  if (status) qs.set('status', status);
  const { data, meta } = await apiFetch<AdvertiserBidRow[]>(`/advertiser/bids?${qs}`, {}, true);
  return {
    rows: Array.isArray(data) ? data : [], page: Number(meta.current_page ?? 1), lastPage: Number(meta.last_page ?? 1), total: Number(meta.total ?? 0),
    counts: (meta.counts as AdvertiserBidsPage['counts']) ?? { all: 0, won: 0, lost: 0, pending: 0, failed: 0 },
    totals: (meta.totals as AdvertiserBidsPage['totals']) ?? { bid_value: 0, refunded: 0, bid_cost_kept: 0 },
    feePercent: Number(meta.fee_percent ?? 5),
  };
}

// ─────────────────────────────────────────────────────────────────────────────
// Processing fee: charged on top of every bid and not refundable. A bid that doesn't win gets its FULL bid amount back.
// GET /v1/advertiser/bid-fee → { percent }
// ─────────────────────────────────────────────────────────────────────────────
export async function getBidFeePercent(): Promise<number> {
  const { data } = await apiFetch<{ percent: number }>('/advertiser/bid-fee', {}, true);
  return Number(data?.percent ?? 5);
}
/** Same rounding as the server: the fee is worked out per bid and rounded up to a whole shilling. */
export const processingFee = (amounts: number[], percent: number): number =>
  amounts.reduce((sum, a) => sum + (a > 0 ? Math.ceil(a * percent / 100) : 0), 0);
