import { type BidPeriod } from './bids';
import { apiFetch } from './core';

/** Advertisement model */
export interface AdvertisementData {
  id:            string;
  title:         string;
  file_type:     'image' | 'video';
  /** video = full screen · image = 1/3 of the screen · banner = 4:3 payment card */
  ad_format?:    AdFormat;
  width?:        number | null;
  height?:       number | null;
  banner_type?:  'paybill' | 'till' | 'donation' | 'custom' | null;
  banner_details?: Record<string, string | null> | null;
  content_category?: string | null;
  file_path:     string;
  /** Public URL of the creative (for thumbnails). */
  file_url?:     string | null;
  duration:      number;
  period:        string | null;
  end_date:      string | null;
  status:        'active' | 'paused' | 'expired' | 'pending' | 'payment_failed';
  target_tags:   string[] | null;
  user_id?:      string;
  alt_text?:     string | null;
  created_at?:   string;
  deleted_at?:   string | null;  // soft-delete timestamp
  payment_id?:   string | null;
  price?:        number | null;
  campaign_type?: 'general' | 'bid' | 'league' | 'self' | 'banner';
  broadcaster_id?: string | null;
  /** Donation banners only: the M-Pesa details on the card. */
  banner?:       BannerData | null;
  /** Slots a slot-bought general campaign plays in, and how many matches it is shown in. */
  periods?:      BidPeriod[] | null;
  match_count?:  number | null;
  plays_count?:           number;
  matches_served_count?:  number;
  payment?:      { id: string; status: string } | null;
}

/** AdvertisementAnalyticsService::summary() */
export interface AdAnalyticsData {
  plays:              number;    // stream events of type 'ad': an ad is played or it is not
  matches?:           number;
  // admin analytics (AdminAdvertisementService::analytics)
  advertisement_id?:  string;
  title?:             string;
  by_period?:         Record<string, number>;
  audience_by_platform?: Record<string, { plays: number; avg_concurrent: number; peak_concurrent: number; reach: number }>;
}

/** Enriched per-ad analytics from AdvertisementAnalyticsService::summary() */
export interface RichAdAnalyticsData {
  plays:                  number;
  matches:                number;
  by_period:              Record<string, number>;
  plays_per_day:          { date: string; count: number }[];
  by_match:               Record<string, number>;
  audience_by_platform:   Record<string, { plays: number; avg_concurrent: number; peak_concurrent: number }>;
  plays_without_audience: number;
}

// ─────────────────────────────────────────────────────────────────────────────
// Advertisements
// GET /ads → data = AdvertisementData[]
// POST /ads → data = AdvertisementData, meta.advertisement_id
// GET /ads/{id} → data = AdvertisementData
// DELETE /ads/{id} → data = null
// GET /ads/{id}/analytics → data = AdAnalyticsData (plays)
// GET /ads/select → data = AdvertisementData | null
// ─────────────────────────────────────────────────────────────────────────────
export async function getAdvertisements(): Promise<AdvertisementData[]> {
  const { data } = await apiFetch<AdvertisementData[]>('/ads', {}, true);
  return Array.isArray(data) ? data : [];
}

// FormData fields: title, file_type, file (binary), duration, period?, status?, alt_text?
export async function createAdvertisement(payload: FormData): Promise<AdvertisementData> {
  const { data } = await apiFetch<AdvertisementData>('/ads', {
    method: 'POST', body: payload,
  }, true);
  return data;
}

export async function getAdvertisement(id: string): Promise<AdvertisementData> {
  const { data } = await apiFetch<AdvertisementData>(`/ads/${id}`, {}, true);
  return data;
}

export async function deleteAdvertisement(id: string): Promise<void> {
  await apiFetch(`/ads/${id}`, { method: 'DELETE' }, true);
}

// ─────────────────────────────────────────────────────────────────────────────
// Ad pricing, owner pause/resume, role dashboards
// ─────────────────────────────────────────────────────────────────────────────
export interface AdPricing {
  slots:            BidPeriod[];
  slots_by_format:  { video: BidPeriod[]; image: BidPeriod[] };
  in_match_slots:   BidPeriod[];
  /** An in-match image repeats this often (minutes) through the half. */
  image_interval_minutes: number;
  appearances_per_half:   number;
  /** Video and image are priced separately: video is full-screen exposure. */
  slot_prices:      { video: Partial<Record<BidPeriod, number>>; image: Partial<Record<BidPeriod, number>> };
  default_seconds:  number;
  price_per_second: number;
  max_matches:      number;
  bid_base_prices:  Partial<Record<BidPeriod, number>>;
  league_min_bid?:  number;
  slots_per_period: number;
  currency:         string;
}

export async function getAdPricing(): Promise<AdPricing> {
  const { data } = await apiFetch<AdPricing>('/ads/pricing', {}, true);
  return data;
}

/**
 * Same formula as the server's AdPricingService::generalSlotsPrice — used only to show the amount
 * instantly; the server recalculates (and is the only price that is charged).
 */
export function generalSlotsPrice(p: AdPricing, fileType: 'image' | 'video', duration: number, periods: BidPeriod[], matches: number): number {
  const overage = fileType === 'video' ? Math.max(0, duration - p.default_seconds) * p.price_per_second : 0;
  const table = p.slot_prices[fileType === 'video' ? 'video' : 'image'];
  const perMatch = periods.reduce((sum, s) => sum + (table[s] ?? 0) + overage, 0);
  return perMatch * Math.max(1, Math.min(matches, p.max_matches));
}

/** Owner pauses / resumes an ad. Only active <-> paused is allowed by the server. */
export async function setAdStatus(id: string, status: 'active' | 'paused'): Promise<AdvertisementData> {
  const { data } = await apiFetch<AdvertisementData>(`/ads/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }, true);
  return data;
}

export async function getAdvertisementAnalytics(id: string): Promise<AdAnalyticsData> {
  // Route: GET /v1/ads/{advertisement}/analytics → AdvertisementAnalyticsController::show()
  // Returns: { plays, matches, ... }
  const { data } = await apiFetch<AdAnalyticsData>(`/ads/${id}/analytics`, {}, true);
  return data;
}

export async function getAdvertisementForStream(params?: {
  league?: string; match_id?: string; period?: string;
}): Promise<AdvertisementData | null> {
  const qs = new URLSearchParams();
  if (params?.league)   qs.append('league', params.league);
  if (params?.match_id) qs.append('match_id', params.match_id);
  if (params?.period)   qs.append('period', params.period);
  const { data } = await apiFetch<AdvertisementData | null>(`/ads/select?${qs.toString()}`);
  return data;
}

// ─────────────────────────────────────────────────────────────────────────────
// Donation banners (broadcasters): a 4:3 landscape M-Pesa payment card shown to the audience during their live matches.
// A banner is an advertisement with campaign_type 'banner': free, active straight away, never an ad slot.
// ─────────────────────────────────────────────────────────────────────────────
export type BannerKind = 'till' | 'paybill' | 'send_money';

export interface BannerData {
  kind:         BannerKind;
  number:       string;
  account?:     string | null;     // paybill account number
  account_name: string;            // the name M-Pesa shows donors when they pay
  tagline?:     string | null;
}

/** POST /ads/banner (multipart): title, kind, number, account?, account_name, tagline?, file (PNG, 800x600, 4:3). */
export async function createBanner(form: FormData): Promise<AdvertisementData> {
  const { data } = await apiFetch<AdvertisementData>('/ads/banner', { method: 'POST', body: form }, true);
  return data;
}

// ─────────────────────────────────────────────────────────────────────────────
// Ad formats (same rules for advertisers and broadcasters)
//   video   full screen, 16:9, 720p up to 1080p
//   image   one third of the screen width: 427 wide at 720 tall
//   banner  4:3, wider than tall - broadcasters' donation cards only (advertisers have no banners)
// ─────────────────────────────────────────────────────────────────────────────
export type AdFormat = 'video' | 'image' | 'banner';

export const AD_FORMATS: Record<AdFormat, { label: string; hint: string; ratio: number; tolerance: number; minHeight: number; minWidth?: number; maxWidth?: number; maxHeight?: number; ideal: string }> = {
  // Video is full screen and may be anywhere from 720p to 1080p; it is not tied to exactly 1080.
  video:  { label: 'Video',      hint: 'Full screen · 720p to 1080p (16:9)',     ratio: 16 / 9,     tolerance: 0.06, minHeight: 720, maxHeight: 1088, minWidth: 1280, maxWidth: 1920, ideal: '1280×720 up to 1920×1080' },
  image:  { label: 'Side image', hint: 'Takes 1/3 of the screen · 427×720 min', ratio: 427 / 720,  tolerance: 0.06, minHeight: 720, ideal: '427×720 (640×1080 for 1080p)' },
  banner: { label: 'Banner',     hint: '4:3 card · 800×600',                    ratio: 4 / 3,      tolerance: 0.05, minHeight: 300, ideal: '800×600' },
};

/** Client-side mirror of the server's AdFormatService. Returns an error message, or null when the size is fine. */
export function checkAdDimensions(format: AdFormat, width: number, height: number): string | null {
  const r = AD_FORMATS[format];
  if (r.maxHeight && height > r.maxHeight) return `${r.label} ads can be at most ${r.maxHeight}px tall (this one is ${height}px). Accepted: ${r.ideal}.`;
  if (height < r.minHeight) return `${r.label} ads must be at least ${r.minHeight}px tall (this one is ${height}px). Ideal: ${r.ideal}.`;
  // Video: anything inside the 720p to 1080p (1088p) range is accepted.
  if (format === 'video') return width < 1280 || width > 1920 ? `Video ads must be 1280 to 1920px wide. This file is ${width}×${height}.` : null;
  const drift = Math.abs(width / height - r.ratio) / r.ratio;
  if (drift > r.tolerance) return `${r.label} ads need a ${r.hint.split('·').pop()?.trim() ?? 'different'} shape. This file is ${width}×${height}. Ideal: ${r.ideal}.`;
  return null;
}

/** Reads the pixel size of an image or video file in the browser. */
export function readMediaSize(file: File): Promise<{ width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const done = (w: number, h: number) => { URL.revokeObjectURL(url); resolve({ width: w, height: h }); };
    const fail = () => { URL.revokeObjectURL(url); reject(new Error('Could not read this file.')); };
    if (file.type.startsWith('video/')) {
      const v = document.createElement('video');
      v.preload = 'metadata';
      v.onloadedmetadata = () => done(v.videoWidth, v.videoHeight);
      v.onerror = fail;
      v.src = url;
    } else {
      const img = new Image();
      img.onload = () => done(img.naturalWidth, img.naturalHeight);
      img.onerror = fail;
      img.src = url;
    }
  });
}

// ─────────────────────────────────────────────────────────────────────────────
// Self ads (broadcasters, own matches only)
// ─────────────────────────────────────────────────────────────────────────────
export interface SelfAdUsage {
  used: number; free_limit: number; free_remaining: number; extra_price: number;
  ads_enabled: boolean; resets_at: string; currency: string;
}

export async function getSelfAdUsage(): Promise<SelfAdUsage> {
  const { data } = await apiFetch<SelfAdUsage>('/ads/self/usage', {}, true);
  return data;
}

/** FormData: title, ad_format, file, width?, height?, periods[], duration?, phone? (needed once over the free allowance) */
export async function createSelfAd(form: FormData): Promise<{ advertisement: AdvertisementData; billed: boolean; price: number; usage: SelfAdUsage }> {
  const { data, meta } = await apiFetch<AdvertisementData>('/ads/self', { method: 'POST', body: form }, true);
  return { advertisement: data, billed: !!meta.billed, price: Number(meta.price ?? 0), usage: meta.usage as SelfAdUsage };
}
