'use client';

import { useQuery } from '@/lib/query';
import { fmtMoney, getBidFeePercent, processingFee } from '@/lib/api';

/** Percent added to every bid; falls back to 5 while loading so totals never flash wrong by much. */
export function useBidFee(amounts: number[]) {
  const q = useQuery('bid-fee-percent', getBidFeePercent, { staleTime: 30 * 60_000 });
  const percent = q.data ?? 5;
  const bids = amounts.reduce((s, a) => s + a, 0);
  const fee = processingFee(amounts, percent);
  return { percent, bids, fee, payable: bids + fee };
}

/**
 * The bid total, the processing fee as its own line, and what the advertiser actually pays.
 * The fee is shown up front and kept apart from the bid, so a lost bid comes back in full.
 */
export function BidFeeSummary({ amounts, compact = false }: { amounts: number[]; compact?: boolean }) {
  const { percent, bids, fee, payable } = useBidFee(amounts);
  const row = 'flex items-baseline justify-between text-[13px]';
  return (
    <div className="flex flex-col gap-1.5">
      <div className={row}><span className="text-[color:var(--muted)]">Your bids</span><span className="text-[color:var(--text)] tabular-nums">{fmtMoney(bids)}</span></div>
      <div className={row}><span className="text-[color:var(--muted)]">Processing fee ({percent}%)</span><span className="text-[color:var(--text)] tabular-nums">{fmtMoney(fee)}</span></div>
      <div className="flex items-baseline justify-between pt-2 border-t border-[color:var(--border)]">
        <span className="text-[13px] font-semibold text-[color:var(--text)]">You pay now</span>
        <span className="text-[18px] font-semibold text-[color:var(--text)] tabular-nums">{fmtMoney(payable)}</span>
      </div>
      {!compact && (
        <p className="text-[12px] text-[color:var(--muted)] m-0">
          If a bid doesn’t win, your full bid is refunded. The processing fee is not refundable.
        </p>
      )}
    </div>
  );
}
