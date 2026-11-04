'use client';

import { createStore } from './store';
import { onReset } from './cache-registry';
import type { BidPeriod } from './api';

/* ─────────────────────────────────────────────────────────────
 * State of the "create an ad" steps. It lives at module level so Back / Next between the step
 * pages keep everything (including the chosen file), and is cleared on logout or when finished.
 * ───────────────────────────────────────────────────────────── */

export type AdType = 'bid' | 'general';
export type MediaKind = 'image' | 'video';

export interface BasketItem {
  key: string;            // `${match_id}:${period}`
  match_id: string;
  period: BidPeriod;
  amount: number;
  label: string;          // "Home vs Away"
  date: string | null;
}

export interface WizardState {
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
  selfAdvertise: boolean;
  // bid
  basket: BasketItem[];
  // review
  phone: string;
}

const initial: WizardState = {
  title: '', altText: '', file: null, previewUrl: null, mediaType: null, videoSeconds: null,
  type: null, slots: [], matchCount: 1, selfAdvertise: false, basket: [], phone: '',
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

export const IMAGE_MIN_WIDTH = 720;
export const IMAGE_MIN_HEIGHT = 480;
export const IMAGE_MAX_MB = 10;
export const VIDEO_MAX_SECONDS = 60;
export const VIDEO_MAX_MB = 50;

export type CreativeResult =
  | { ok: true; file: File; url: string; mediaType: MediaKind; videoSeconds: number | null }
  | { ok: false; error: string };

export function validateCreative(file: File): Promise<CreativeResult> {
  const url = URL.createObjectURL(file);
  const fail = (error: string): CreativeResult => { URL.revokeObjectURL(url); return { ok: false, error }; };

  if (file.type.startsWith('image/')) {
    if (file.size / (1024 * 1024) > IMAGE_MAX_MB) return Promise.resolve(fail(`Image is too large. The maximum is ${IMAGE_MAX_MB} MB.`));
    return new Promise(resolve => {
      const img = new Image();
      img.onload = () => resolve(
        img.width >= IMAGE_MIN_WIDTH && img.height >= IMAGE_MIN_HEIGHT
          ? { ok: true, file, url, mediaType: 'image', videoSeconds: null }
          : fail(`Image is too small. It needs to be at least ${IMAGE_MIN_WIDTH}×${IMAGE_MIN_HEIGHT} px (yours is ${img.width}×${img.height}).`));
      img.onerror = () => resolve(fail('We couldn’t read that image. Try a PNG, JPG, WebP or GIF.'));
      img.src = url;
    });
  }

  if (file.type.startsWith('video/')) {
    if (file.size / (1024 * 1024) > VIDEO_MAX_MB) return Promise.resolve(fail(`Video is too large. The maximum is ${VIDEO_MAX_MB} MB.`));
    return new Promise(resolve => {
      const probe = document.createElement('video');
      probe.preload = 'metadata';
      probe.onloadedmetadata = () => {
        const secs = Math.ceil(probe.duration || 0);
        resolve(secs > 0 && secs <= VIDEO_MAX_SECONDS
          ? { ok: true, file, url, mediaType: 'video', videoSeconds: secs }
          : fail(secs > VIDEO_MAX_SECONDS ? `Video is ${secs}s long. The maximum is ${VIDEO_MAX_SECONDS}s.` : 'We couldn’t read that video’s length.'));
      };
      probe.onerror = () => resolve(fail('We couldn’t read that video.'));
      probe.src = url;
    });
  }

  return Promise.resolve(fail('Upload an image (PNG, JPG, WebP, GIF) or a video.'));
}

export const isValidKenyanPhone = (phone: string): boolean => {
  const cleaned = phone.replace(/\D/g, '');
  return /^254[0-9]{9}$/.test(cleaned) || /^0[79][0-9]{8}$/.test(cleaned);
};

export const PERIOD_LABEL: Record<BidPeriod, string> = {
  before_match: 'Before the match',
  halftime: 'Half-time',
  fulltime: 'Full-time',
};

export const PERIOD_HINT: Record<BidPeriod, string> = {
  before_match: 'Viewers are tuning in',
  halftime: 'Peak attention, break in play',
  fulltime: 'After the final whistle',
};

/** Length the server will bill for: images are always 10 s, videos their real length. */
export const adDuration = (s: WizardState) => (s.mediaType === 'video' ? s.videoSeconds ?? 10 : 10);
