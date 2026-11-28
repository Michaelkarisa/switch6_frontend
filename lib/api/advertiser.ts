import { apiFetch } from './core';

export interface AdvertiserProfile {
  business_name: string; category: string; category_label: string; advertising_summary: string; website?: string | null;
  license_number?: string | null; license_url?: string | null; requires_license: boolean;
  license_verified_at?: string | null; is_league_sponsor: boolean; league_sponsor_requested_at?: string | null;
  vetting_status: 'pending' | 'approved' | 'rejected' | 'suspended';
  vetting_notes?: string | null; violation_reason?: string | null;
}

export async function getAdvertiserProfile(): Promise<AdvertiserProfile | null> {
  try {
    const { data, meta } = await apiFetch<AdvertiserProfile>('/advertiser/profile', {}, true);
    void meta; return data ?? null;
  } catch { return null; }
}

export async function applyForLeagueSponsor(): Promise<AdvertiserProfile> {
  const { data } = await apiFetch<AdvertiserProfile>('/advertiser/league-sponsor/apply', { method: 'POST', body: JSON.stringify({}) }, true);
  return data;
}


/** Mirrors AdvertiserProfile::blockedReason() on the server: why this advertiser can't create ads yet (null = they can). */
export function advertiserBlockedReason(p: AdvertiserProfile | null | undefined): string | null {
  if (!p) return null;
  if (p.vetting_status === 'suspended') return 'Your advertiser account was suspended for a policy violation. Your ads were stopped and no refund is due.';
  if (p.vetting_status === 'rejected') return `We couldn’t verify your details${p.vetting_notes ? `: ${p.vetting_notes}` : '.'}`;
  if (p.vetting_status !== 'approved') return 'Your account is being reviewed. You can start advertising once an admin has verified your details.';
  if (p.requires_license && !p.license_verified_at) return 'Your licence is still being verified. You can advertise once it is approved.';
  return null;
}
