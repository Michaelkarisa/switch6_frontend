'use client';

import { PageShell } from '@/components/ui';
import { useRoleGuard } from '@/lib/auth';
import { apiFetch, ROLES } from '@/lib/api/core';
import { useQuery } from '@/lib/query';
import { useState } from 'react';
import { toast } from '@/lib/toast';

interface Payout { kind: 'match' | 'league'; id: string; status: 'reviewing' | 'disbursed'; payee: string | null; title: string; amount: number }

export default function PayoutsPage() {
  useRoleGuard([ROLES.SUPERADMIN, ROLES.ADMIN_FINANCE, ROLES.ADMIN]);
  const q = useQuery('admin:payouts', async () => (await apiFetch<Payout[]>('/admin/payouts', {}, true)).data, { staleTime: 0 });
  const [refs, setRefs] = useState<Record<string, string>>({});

  const advance = async (p: Payout) => {
    try {
      await apiFetch(`/admin/payouts/${p.kind}/${p.id}`, { method: 'POST', body: JSON.stringify({ reference: refs[p.id] }) }, true);
      window.location.reload();
    } catch (e) { toast.error(e instanceof Error ? e.message : 'Could not update the payout'); }
  };

  return (
    <PageShell title="Payouts">
      <div className="fluid-pad flex flex-col gap-2 pb-10">
        {q.data?.length === 0 && <p className="text-[13px] text-[color:var(--muted)]">Nothing to review.</p>}
        {q.data?.map(p => (
          <div key={p.kind + p.id} className="broadcast-card rounded-lg p-4 flex flex-wrap items-center justify-between gap-3 text-[13px]">
            <div>
              <div className="font-semibold text-[color:var(--text)]">{p.title}</div>
              <div className="text-[color:var(--muted)]">{p.payee} · KES {p.amount.toLocaleString()} · {p.status}</div>
            </div>
            <div className="flex gap-2">
              {p.status === 'reviewing' && (
                <input placeholder="M-Pesa reference" value={refs[p.id] ?? ''} onChange={e => setRefs({ ...refs, [p.id]: e.target.value })}
                  className="h-9 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] px-3" />
              )}
              <button type="button" onClick={() => advance(p)} className="h-9 px-4 rounded-lg border-none bg-[color:var(--green)] text-white cursor-pointer">
                {p.status === 'reviewing' ? 'Mark disbursed' : 'Mark paid'}
              </button>
            </div>
          </div>
        ))}
      </div>
    </PageShell>
  );
}
