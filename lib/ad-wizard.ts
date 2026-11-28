'use client';

import { createStore } from './store';
import { onReset } from './cache-registry';
import { checkAdDimensions, type AdFormat, type BidPeriod } from './api';

/* ─────────────────────────────────────────────────────────────
 * State of the "create an ad" steps. It lives at module level so Back / Next between the step
 * pages keep everything (including the chosen file), and is cleared on logout or when finished.
 * ───────────────────────────────────────────────────────────── */

/** bid = per-match auction · general = fixed-price slots · league = league sponsorship (vetted) · self = broadcaster on their own matches */
export type AdType = 'bid' | 'general' | 'league' | 'self';
export type MediaKind = 'image' | 'video';

export interface BasketItem {
  key: string;            // `${match_id}:${period}`
  match_id: string;
  period: BidPeriod;
  amount: number;
  label: string;          // "Home vs Away"
  date: string | null;
}

export interface LeagueBasketItem {
  key: string;            // `${league_id}:${period}`
  league_id: string;
  period: BidPeriod;
  amount: number;
  label: string;          // league name
}

export interface WizardState {
  /** video = full screen · image = 1/3 of the screen · banner = 4:3 card */
  adFormat: AdFormat;
  width: number | null;
  height: number | null;
  leagueBasket: LeagueBasketItem[];
  title: string;
  altText: string;
  file: File | null;
  previewUrl: string | null;
  mediaType: MediaKind | null;
  /** Length of an uploaded video, rounded up (seconds). */
  videoSeconds: number | null;
  type: AdType | null;
  // general
  slots: BidPeriod[];
  matchCount: number;
  // bid
  basket: BasketItem[];
  // review
  phone: string;
}

const initial: WizardState = {
  adFormat: 'image', width: null, height: null, leagueBasket: [],
  title: '', altText: '', file: null, previewUrl: null, mediaType: null, videoSeconds: null,
  type: null, slots: [], matchCount: 1, basket: [], phone: '',
};

export const wizard = createStore<WizardState>(initial);

export const setWizard = (patch: Partial<WizardState>) => wizard.set(patch);

export function resetWizard() {
  const url = wizard.get().previewUrl;
  if (url) URL.revokeObjectURL(url);
  wizard.set({ ...initial });
}
onReset(() => wizard.set({ ...initial }));

/* ── Creative validation (same limits as before) ─────────────── */

export const IMAGE_MAX_MB = 10;
export const VIDEO_MAX_SECONDS = 60;
export const VIDEO_MAX_MB = 50;

export type CreativeResult =
  | { ok: true; file: File; url: string; mediaType: MediaKind; videoSeconds: number | null; width: number; height: number }
  | { ok: false; error: string };

/** Checks the file against the chosen format (video, side image or banner), dimensions included. */
export function validateCreative(file: File, format: AdFormat): Promise<CreativeResult> {
  const url = URL.createObjectURL(file);
  const fail = (error: string): CreativeResult => { URL.revokeObjectURL(url); return { ok: false, error }; };
  const wantsVideo = format === 'video';

  if (wantsVideo && !file.type.startsWith('video/')) return Promise.resolve(fail('A video ad needs a video file (MP4, WebM or MOV).'));
  if (!wantsVideo && !file.type.startsWith('image/')) return Promise.resolve(fail('This format needs an image (PNG, JPG or WebP).'));

  if (!wantsVideo) {
    if (file.size / (1024 * 1024) > IMAGE_MAX_MB) return Promise.resolve(fail(`Image is too large. The maximum is ${IMAGE_MAX_MB} MB.`));
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => {
        const problem = checkAdDimensions(format, img.naturalWidth, img.naturalHeight);
        resolve(problem ? fail(problem) : { ok: true, file, url, mediaType: 'image', videoSeconds: null, width: img.naturalWidth, height: img.naturalHeight });
      };
      img.onerror = () => resolve(fail('We couldn’t read that image. Try a PNG, JPG or WebP.'));
      img.src = url;
    });
  }

  if (file.size / (1024 * 1024) > VIDEO_MAX_MB) return Promise.resolve(fail(`Video is too large. The maximum is ${VIDEO_MAX_MB} MB.`));
  return new Promise(resolve => {
    const probe = document.createElement('video');
    probe.preload = 'metadata';
    probe.onloadedmetadata = () => {
      const secs = Math.ceil(probe.duration || 0);
      if (!(secs > 0)) return resolve(fail('We couldn’t read that video’s length.'));
      if (secs > VIDEO_MAX_SECONDS) return resolve(fail(`Video is ${secs}s long. The maximum is ${VIDEO_MAX_SECONDS}s.`));
      const problem = checkAdDimensions('video', probe.videoWidth, probe.videoHeight);
      resolve(problem ? fail(problem) : { ok: true, file, url, mediaType: 'video', videoSeconds: secs, width: probe.videoWidth, height: probe.videoHeight });
    };
    probe.onerror = () => resolve(fail('We couldn’t read that video.'));
    probe.src = url;
  });
}

export const isValidKenyanPhone = (phone: string): boolean => {
  const cleaned = phone.replace(/\D/g, '');
  return /^254[0-9]{9}$/.test(cleaned) || /^0[79][0-9]{8}$/.test(cleaned);
};

export const PERIOD_LABEL: Record<BidPeriod, string> = {
  before_match: 'Match start',
  first_half: 'First half',
  halftime: 'Half-time',
  second_half: 'Second half',
  fulltime: 'Full-time',
};

export const PERIOD_HINT: Record<BidPeriod, string> = {
  before_match: 'Shown the moment the match session goes live',
  first_half: 'Images only · shown again every 10 minutes during the 1st half',
  halftime: 'Peak attention, break in play',
  second_half: 'Images only · shown again every 10 minutes during the 2nd half',
  fulltime: 'After the final whistle',
};

/** How many matches a general campaign is bought for. */
export const effectiveMatchCount = (s: WizardState) => s.matchCount;

/** Length the server will bill for: images are always 10 s, videos their real length. */
export const adDuration = (s: WizardState) => (s.mediaType === 'video' ? s.videoSeconds ?? 10 : 10);
