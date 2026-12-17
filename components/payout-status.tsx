'use client';

import type { PayoutFields } from '@/lib/api/revenue';
import { openPdf } from '@/lib/pdf';

const day = (d?: string | null) => (d ? new Date(d).toLocaleDateString('en-KE', { day: 'numeric', month: 'short', year: 'numeric' }) : '');

export function PayoutStatusBar({ kind, id, payout }: { kind: 'match' | 'league'; id: string; payout: PayoutFields }) {
  const s = payout.payout_status ?? 'pending';
  const done = s === 'disbursed' || s === 'paid';
  const text = {
    pending:   kind === 'match' ? 'Pending: waiting for the match and its campaigns to finish.' : 'Pending: waiting for the league season to finish.',
    reviewing: `Reviewing: expected payment by ${day(payout.expected_payout_at)}.`,
    disbursed: `Disbursed to your account on ${day(payout.disbursed_at)}.`,
    paid:      `Paid: confirmed on ${day(payout.paid_at)}.`,
  }[s];

  return (
    <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-[12px]">
      <span className={done ? 'text-[color:var(--green)]' : 'text-[color:var(--muted)]'}>{text}</span>
      {done && (
        <button type="button" onClick={() => openPdf(`/revenue/${kind}/${id}/invoice`)}
          className="h-8 px-3 rounded-lg cursor-pointer border border-[color:var(--border)] bg-[color:var(--surface2)] text-[color:var(--text)]">
          Invoice
        </button>
      )}
    </div>
  );
}
