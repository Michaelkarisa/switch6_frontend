'use client';

import { useState } from 'react';
import { useViewState, useOnChange } from '@/lib/view-state';
import Link from 'next/link';
import { PageShell, EmptyState, SectionCard, Btn } from '@/components/ui';
import { Modal, Field, ErrorLine } from '@/components/club-modals';
import { Pagination } from '@/components/pagination';
import {
  ROLES, adminGetAdvertisers, adminRejectAdvertiser, adminReportViolation, adminVerifyLicense,
  adminApproveLeagueSponsor, adminRevokeLeagueSponsor, type AdminAdvertiserRow, type VettingFilter,
} from '@/lib/api';
import { useQuery } from '@/lib/query';
import { useRoleGuard } from '@/lib/auth';
import { useDebounced } from '@/lib/use-debounced';
import { toast } from '@/lib/toast';

const TABS: { key: VettingFilter; label: string; count?: 'pending_vetting' | 'approved' | 'rejected' | 'suspended' | 'pending_league' }[] = [
  { key: 'pending_vetting', label: 'To vet', count: 'pending_vetting' },
  { key: 'pending_league', label: 'League applications', count: 'pending_league' },
  { key: 'approved', label: 'Approved', count: 'approved' },
  { key: 'rejected', label: 'Rejected', count: 'rejected' },
  { key: 'suspended', label: 'Suspended', count: 'suspended' },
  { key: '', label: 'All' },
];
const STATUS_TONE: Record<string, string> = {
  pending: 'bg-amber-500/15 text-amber-600', approved: 'bg-green-500/15 text-[color:var(--green)]',
  rejected: 'bg-red-500/15 text-[color:var(--red)]', suspended: 'bg-red-500/15 text-[color:var(--red)]',
};
const inputCls = 'h-11 w-full px-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[14px] text-[color:var(--text)] outline-none focus:border-green-500/50 focus-visible:ring-2 focus-visible:ring-green-500/25';

type Dialog = { kind: 'reject' | 'violation'; row: AdminAdvertiserRow } | null;

/**
 * Manual vetting. Every advertiser starts "pending" and can't run ads until an admin checks their details are
 * real (a company claiming to sell drinks must not run betting ads). A violation stops all their ads,
 * suspends the account and means no refund.
 */
export default function AdvertiserVettingPage() {
  useRoleGuard([ROLES.SUPERADMIN, ROLES.ADMIN_FINANCE, ROLES.ADMIN]);
  const [filter, setFilter] = useViewState<VettingFilter>('admin:adv:filter', 'pending_vetting');
  const [text, setText] = useViewState('admin:adv:text', '');
  const q = useDebounced(text, 350);
  const [page, setPage] = useViewState('admin:adv:page', 1);
  const [busy, setBusy] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);

  // A new search or tab always starts at page 1.
  useOnChange(() => setPage(1), [filter, q]);

  const list = useQuery(`admin:advertisers:${filter}:${q}:${page}`, () => adminGetAdvertisers({ filter, q: q.trim(), page, per_page: 20 }), { staleTime: 5_000, keepPrevious: true });
  const rows: AdminAdvertiserRow[] = list.data?.data ?? [];
  const meta = list.data?.meta;
  const counts = list.data?.counts;

  const act = async (row: AdminAdvertiserRow, fn: (id: string) => Promise<unknown>, ok: string) => {
    setBusy(row.user_id);
    try { await fn(row.user_id); toast.success(ok); list.refetch(); }
    catch (e: any) { toast.error(e?.message || 'That did not work.'); }
    finally { setBusy(null); }
  };

  return (
    <PageShell title="Advertiser vetting">
      <div className="fluid-pad flex flex-col gap-4 pb-10">
        <div>
          <p className="text-[13px] text-[color:var(--muted)] mt-0.5 mb-0 max-w-2xl">
            Confirm each advertiser is who they say they are before they can run ads. Reject if the details don’t check out. If an approved advertiser later breaks the rules, report a violation: their ads stop, the account is suspended and no refund is paid.
          </p>
        </div>

        <input type="search" value={text} onChange={e => setText(e.target.value)} aria-label="Search advertisers"
          placeholder="Search by business, name, email, phone or licence number" className={`${inputCls} sm:max-w-xl`} />

        <div role="tablist" aria-label="Queue" className="flex gap-1 p-1 bg-[color:var(--surface2)] rounded-xl self-start max-w-full overflow-x-auto">
          {TABS.map(t => (
            <button key={t.label} role="tab" aria-selected={filter === t.key} onClick={() => setFilter(t.key)}
              className={`whitespace-nowrap px-3.5 h-11 sm:h-8 rounded-lg text-[13px] font-medium cursor-pointer border-none ${filter === t.key ? 'bg-[color:var(--surface)] text-[color:var(--text)] shadow-sm' : 'bg-transparent text-[color:var(--muted)]'}`}>
              {t.label}{t.count && counts ? <span className="ml-1.5 text-[11px] tabular-nums rounded-full bg-[color:var(--surface3)] px-1.5 py-0.5">{counts[t.count]}</span> : null}
            </button>
          ))}
        </div>

        {list.isLoading ? <div className="h-32 rounded-xl bg-[color:var(--surface2)] animate-pulse" aria-busy="true" />
          : list.error ? <EmptyState icon="error" title="We couldn’t load advertisers" subtitle={list.error.message} />
          : rows.length === 0 ? <EmptyState icon="advertisement" title="Nothing here" subtitle={q ? 'No advertiser matches that search.' : 'This queue is empty.'} />
          : (
          <SectionCard title={`${(meta?.total ?? rows.length).toLocaleString()} advertiser${(meta?.total ?? rows.length) === 1 ? '' : 's'}`} noPad>
            <ul className="m-0 p-0 list-none">
              {rows.map(r => {
                const licenceOk = !!r.license_verified_at;
                const isBusy = busy === r.user_id;
                return (
                  <li key={r.id} className="flex flex-col gap-3 px-4 py-3 border-b last:border-b-0 border-[color:var(--border)] lg:flex-row lg:items-start">
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[14px] font-medium text-[color:var(--text)]">{r.business_name}</span>
                        <span className={`text-[11px] font-semibold rounded-md px-1.5 py-0.5 capitalize ${STATUS_TONE[r.vetting_status] ?? ''}`}>{r.vetting_status}</span>
                        <span className="text-[12px] text-[color:var(--muted)]">{r.category_label}</span>
                      </div>
                      <div className="text-[12px] text-[color:var(--muted)]">{r.user?.name} · {r.user?.email}{r.user?.phone ? ` · ${r.user.phone}` : ''}</div>
                      <p className="text-[12px] text-[color:var(--text2)] mt-1 mb-0">“{r.advertising_summary}”</p>
                      {r.website && <a href={r.website} target="_blank" rel="noreferrer" className="text-[12px] text-[color:var(--green)] break-all">{r.website}</a>}
                      <div className="flex flex-wrap gap-2 mt-1.5 text-[11px] font-semibold">
                        {r.requires_license && <span className={`rounded-md px-1.5 py-0.5 ${licenceOk ? 'bg-green-500/15 text-[color:var(--green)]' : 'bg-amber-500/15 text-amber-600'}`}>{licenceOk ? 'Licence verified' : 'Licence not verified'}</span>}
                        {r.license_number && <span className="rounded-md px-1.5 py-0.5 bg-[color:var(--surface3)] text-[color:var(--text2)]">Licence #{r.license_number}</span>}
                        {r.is_league_sponsor && <span className="rounded-md px-1.5 py-0.5 bg-purple-500/15 text-purple-500">League sponsor</span>}
                        {r.league_sponsor_requested_at && !r.is_league_sponsor && <span className="rounded-md px-1.5 py-0.5 bg-blue-500/15 text-blue-500">Applied for leagues</span>}
                      </div>
                      {(r.vetting_notes || r.violation_reason) && <p className="text-[12px] text-[color:var(--red)] mt-1.5 mb-0">{r.violation_reason ?? r.vetting_notes}</p>}
                    </div>
                    <div className="flex gap-1.5 flex-wrap lg:w-[300px] lg:justify-end">
                      {r.license_url && <a href={r.license_url} target="_blank" rel="noreferrer" className="inline-flex items-center h-11 sm:h-8 px-3 rounded-lg border border-[color:var(--border)] text-[13px] text-[color:var(--text)] no-underline hover:bg-[color:var(--surface2)]">View licence</a>}
                      <Link href={`/admin/advertisers/${r.user_id}`} className="inline-flex items-center h-11 sm:h-8 px-3 rounded-lg bg-[color:var(--green)] text-white text-[13px] font-medium no-underline">{r.vetting_status === 'pending' ? 'Review & decide' : 'View details'}</Link>
                                            {r.vetting_status === 'approved' && r.requires_license && !licenceOk && <Btn size="sm" variant="outline" className="!h-11 sm:!h-8" loading={isBusy} onClick={() => act(r, adminVerifyLicense, 'Licence verified')}>Verify licence</Btn>}
                      {r.vetting_status === 'approved' && r.league_sponsor_requested_at && !r.is_league_sponsor && <Btn size="sm" variant="outline" className="!h-11 sm:!h-8" loading={isBusy} onClick={() => act(r, adminApproveLeagueSponsor, 'Approved for league sponsorship')}>Approve for leagues</Btn>}
                      {r.is_league_sponsor && <Btn size="sm" variant="ghost" className="!h-11 sm:!h-8" loading={isBusy} onClick={() => act(r, adminRevokeLeagueSponsor, 'League approval revoked')}>Revoke leagues</Btn>}
                      {r.vetting_status === 'approved' && <Btn size="sm" variant="danger" className="!h-11 sm:!h-8" onClick={() => setDialog({ kind: 'violation', row: r })}>Report violation</Btn>}
                    </div>
                  </li>
                );
              })}
            </ul>
            <Pagination busy={list.isFetching} prevDisabled={page <= 1} nextDisabled={page >= (meta?.last_page ?? 1)} onPrev={() => setPage(p => Math.max(1, p - 1))} onNext={() => setPage(p => p + 1)}>
              Page {meta?.current_page ?? page} of {meta?.last_page ?? 1} · {(meta?.total ?? rows.length).toLocaleString()} advertisers
            </Pagination>
          </SectionCard>
        )}
      </div>

      {dialog && <ReasonDialog dialog={dialog} onClose={() => setDialog(null)} onDone={() => { setDialog(null); list.refetch(); }} />}
    </PageShell>
  );
}

function ReasonDialog({ dialog, onClose, onDone }: { dialog: NonNullable<Dialog>; onClose: () => void; onDone: () => void }) {
  const violation = dialog.kind === 'violation';
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (reason.trim().length < 5) { setError('Give a reason of at least 5 characters. The advertiser will see it.'); return; }
    setBusy(true); setError('');
    try {
      if (violation) {
        const r = await adminReportViolation(dialog.row.user_id, reason.trim());
        toast.success(`Account suspended. ${r.ads_stopped} ad${r.ads_stopped === 1 ? '' : 's'} stopped.`);
      } else {
        await adminRejectAdvertiser(dialog.row.user_id, reason.trim());
        toast.success('Advertiser rejected');
      }
      onDone();
    } catch (e: any) { setError(e?.message || 'That did not work.'); }
    finally { setBusy(false); }
  };

  return (
    <Modal title={violation ? 'Report a violation' : 'Reject advertiser'} onClose={onClose} onSubmit={submit}>
      <p className="text-[13px] text-[color:var(--text)] m-0">
        {violation
          ? <>This stops <strong>every ad</strong> from {dialog.row.business_name}, suspends their account and means <strong>no refund</strong>. Use it when ads don’t match what they registered to advertise.</>
          : <>{dialog.row.business_name} will be told their details couldn’t be verified, and can’t advertise.</>}
      </p>
      <Field label="Reason (shown to the advertiser)" required>
        <textarea className={`${inputCls} h-auto py-2`} rows={3} value={reason} maxLength={500} onChange={e => setReason(e.target.value)} />
      </Field>
      <ErrorLine msg={error} />
      <div className="flex justify-end gap-2">
        <Btn variant="ghost" className="!h-11 sm:!h-9" onClick={onClose}>Cancel</Btn>
        <Btn type="submit" variant="danger" className="!h-11 sm:!h-9" loading={busy}>{violation ? 'Stop ads and suspend' : 'Reject'}</Btn>
      </div>
    </Modal>
  );
}
