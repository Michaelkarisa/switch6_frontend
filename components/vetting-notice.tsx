'use client';

import { advertiserBlockedReason, getAdvertiserProfile, isAdvertiser, type AdvertiserProfile } from '@/lib/api';
import { useQuery } from '@/lib/query';

/** The advertiser's vetting state, fetched fresh so an approval shows up without logging in again. */
export function useAdvertiserVetting() {
  const advertiser = typeof window !== 'undefined' && isAdvertiser();
  const q = useQuery('advertiser:profile', getAdvertiserProfile, { staleTime: 30_000, enabled: advertiser });
  const profile: AdvertiserProfile | null = q.data ?? null;

  return { profile, loading: advertiser && q.isLoading, blockedReason: advertiserBlockedReason(profile), refetch: q.refetch };
}

/** A clear, calm banner while an advertiser can't create ads (reviewing, rejected, suspended). Nothing when they can. */
export function VettingNotice({ className = '' }: { className?: string }) {
  const { profile, blockedReason } = useAdvertiserVetting();
  if (!profile || !blockedReason) return null;

  const bad = profile.vetting_status === 'rejected' || profile.vetting_status === 'suspended';

  return (
    <div role={bad ? 'alert' : 'status'} className={`rounded-xl border px-4 py-3 text-[13px] leading-[1.5] ${bad ? 'border-red-500/40 bg-red-500/10' : 'border-amber-500/40 bg-amber-500/10'} text-[color:var(--text)] ${className}`}>
      <strong className="block text-[14px] mb-0.5">
        {profile.vetting_status === 'suspended' ? 'Account suspended' : profile.vetting_status === 'rejected' ? 'Details not verified' : 'Under review'}
      </strong>
      {blockedReason}
      {profile.vetting_status === 'pending' && <span className="block text-[12px] text-[color:var(--muted)] mt-1">You’ll get a notification as soon as you’re approved.</span>}
    </div>
  );
}
