'use client';

import { useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { PageShell, EmptyState, SectionCard, Btn } from '@/components/ui';
import { Modal, Field, ErrorLine } from '@/components/club-modals';
import {
  ROLES, adminGetAdvertiser, adminApproveAdvertiser, adminRejectAdvertiser, adminReportViolation, adminVerifyLicense,
} from '@/lib/api';
import { useQuery, invalidateQueries } from '@/lib/query';
import { useRoleGuard } from '@/lib/auth';
import { toast } from '@/lib/toast';

const inputCls = 'h-11 w-full px-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[14px] text-[color:var(--text)] outline-none focus:border-green-500/50 focus-visible:ring-2 focus-visible:ring-green-500/25';
const TONE: Record<string, string> = {
  pending: 'bg-amber-500/15 text-amber-600', approved: 'bg-green-500/15 text-[color:var(--green)]',
  rejected: 'bg-red-500/15 text-[color:var(--red)]', suspended: 'bg-red-500/15 text-[color:var(--red)]',
};
const fmtDate = (s?: string | null) => (s ? new Date(s).toLocaleString() : '—');
const isImage = (u?: string | null) => !!u && /\.(png|jpe?g|webp|gif)(\?|$)/i.test(u);

function Row({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:gap-4 py-2.5 border-b last:border-b-0 border-[color:var(--border)]">
      <dt className="text-[12px] text-[color:var(--muted)] sm:w-44 shrink-0">{label}</dt>
      <dd className="text-[14px] text-[color:var(--text)] m-0 min-w-0 break-words">{children || '—'}</dd>
    </div>
  );
}

/**
 * One advertiser, everything an admin needs before deciding: business, contact, what they will advertise,
 * licence (viewed, then verified) and track record. Approve / reject only live here for new applicants.
 */
export default function AdvertiserReviewPage() {
  useRoleGuard([ROLES.SUPERADMIN, ROLES.ADMIN_FINANCE, ROLES.ADMIN]);
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'reject' | 'violation' | null>(null);
  const [licenceSeen, setLicenceSeen] = useState(false);

  const q = useQuery(`admin:advertiser:${id}`, () => adminGetAdvertiser(id), { staleTime: 0 });
  const d = q.data;
  const p = d?.profile;

  const refresh = () => { invalidateQueries('admin:advertisers'); q.refetch(); };
  const act = async (key: string, fn: (id: string) => Promise<unknown>, ok: string) => {
    setBusy(key);
    try { await fn(id); toast.success(ok); refresh(); }
    catch (e: any) { toast.error(e?.message || 'That did not work.'); }
    finally { setBusy(null); }
  };

  const needsLicence = !!p?.requires_license;
  const licenceOk = !!p?.license_verified_at;
  const canApprove = p && (p.vetting_status === 'pending' || p.vetting_status === 'rejected');
  // A licensed category can't be approved blind: the admin must open the licence first.
  const approveBlocked = needsLicence && !!p?.license_url && !licenceSeen;

  return (
    <PageShell title="Review advertiser">
      <div className="fluid-pad flex flex-col gap-4 pb-10 max-w-4xl">
        {q.isLoading ? <div className="h-48 rounded-xl bg-[color:var(--surface2)] animate-pulse" aria-busy="true" />
          : q.error || !p ? <EmptyState icon="error" title="We couldn’t load this advertiser" subtitle={q.error?.message ?? 'Not found.'} />
          : (
          <>
            <div className="flex items-start gap-3 flex-wrap">
              <div className="flex-1 min-w-0">
                <h1 className="text-[22px] font-semibold tracking-[-0.03em] text-[color:var(--text)] m-0">{p.business_name}</h1>
                <div className="text-[13px] text-[color:var(--muted)]">{p.category_label}</div>
              </div>
              <span className={`text-[12px] font-semibold rounded-md px-2 py-1 capitalize ${TONE[p.vetting_status] ?? ''}`}>{p.vetting_status}</span>
            </div>

            <SectionCard title="Business and contact">
              <dl className="m-0">
                <Row label="Contact name">{p.user?.name}</Row>
                <Row label="Email">{p.user?.email}</Row>
                <Row label="Phone">{p.user?.phone}</Row>
                <Row label="Website">{p.website && <a href={p.website} target="_blank" rel="noreferrer" className="text-[color:var(--green)]">{p.website}</a>}</Row>
                <Row label="Signed up">{fmtDate(p.user?.created_at ?? p.created_at)}</Row>
                <Row label="Accepted ad policy">{fmtDate(d!.policy_accepted_at)}</Row>
              </dl>
            </SectionCard>

            <SectionCard title="What they will advertise">
              <p className="text-[14px] text-[color:var(--text)] m-0">{p.advertising_summary}</p>
              <p className="text-[12px] text-[color:var(--muted)] mt-2 mb-0">Ads must stay within <strong>{p.category_label}</strong>. Anything else is a violation.</p>
            </SectionCard>

            <SectionCard title="Licence">
              {!needsLicence ? (
                <p className="text-[13px] text-[color:var(--muted)] m-0">This category doesn’t need a licence.</p>
              ) : (
                <div className="flex flex-col gap-3">
                  <dl className="m-0">
                    <Row label="Licence number">{p.license_number}</Row>
                    <Row label="Status">{licenceOk ? `Verified ${fmtDate(p.license_verified_at)}${d!.license_verified_by ? ` by ${d!.license_verified_by}` : ''}` : 'Not verified'}</Row>
                  </dl>
                  {p.license_url ? (
                    <>
                      {isImage(p.license_url) && <img src={p.license_url} alt={`Licence of ${p.business_name}`} className="max-h-80 w-auto rounded-lg border border-[color:var(--border)] self-start" />}
                      <a href={p.license_url} target="_blank" rel="noreferrer" onClick={() => setLicenceSeen(true)}
                        className="inline-flex items-center h-11 sm:h-9 px-3 self-start rounded-lg border border-[color:var(--border)] text-[13px] text-[color:var(--text)] no-underline hover:bg-[color:var(--surface2)]">
                        Open licence document
                      </a>
                    </>
                  ) : <p className="text-[13px] text-[color:var(--red)] m-0">No licence file was uploaded.</p>}
                  {p.vetting_status === 'approved' && !licenceOk && (
                    <Btn size="sm" variant="outline" className="!h-11 sm:!h-9 self-start" loading={busy === 'lic'} onClick={() => act('lic', adminVerifyLicense, 'Licence verified')}>Mark licence as verified</Btn>
                  )}
                </div>
              )}
            </SectionCard>

            <SectionCard title="Track record">
              <dl className="m-0">
                <Row label="Ads">{`${d!.stats.ads_total} total · ${d!.stats.ads_active} active`}</Row>
                <Row label="Match bids">{String(d!.stats.match_bids)}</Row>
                <Row label="League bids">{String(d!.stats.league_bids)}</Row>
                <Row label="Last decision">{(p as { vetted_at?: string | null }).vetted_at ? `${fmtDate((p as { vetted_at?: string | null }).vetted_at)}${d!.vetted_by ? ` by ${d!.vetted_by}` : ''}` : 'Not reviewed yet'}</Row>
              </dl>
              {(p.vetting_notes || p.violation_reason) && <p className="text-[13px] text-[color:var(--red)] mt-2 mb-0">{p.violation_reason ?? p.vetting_notes}</p>}
              {d!.recent_ads.length > 0 && (
                <ul className="m-0 mt-3 p-0 list-none text-[13px] text-[color:var(--text2)]">
                  {d!.recent_ads.map(a => <li key={a.id} className="py-1">{a.title} <span className="text-[color:var(--muted)]">· {a.status}</span></li>)}
                </ul>
              )}
            </SectionCard>

            <div className="sticky bottom-0 -mx-1 px-1 py-3 bg-[color:var(--bg)]/95 backdrop-blur border-t border-[color:var(--border)] flex flex-wrap gap-2 items-center">
              {approveBlocked && <span className="text-[12px] text-amber-600 w-full">Open the licence document before approving.</span>}
              {canApprove && <Btn className="!h-11" loading={busy === 'approve'} disabled={approveBlocked} onClick={() => act('approve', adminApproveAdvertiser, 'Advertiser approved')}>Approve</Btn>}
              {p.vetting_status === 'pending' && <Btn variant="outline" className="!h-11" onClick={() => setDialog('reject')}>Reject</Btn>}
              {p.vetting_status === 'approved' && <Btn variant="danger" className="!h-11" onClick={() => setDialog('violation')}>Report violation</Btn>}
              <Btn variant="ghost" className="!h-11" onClick={() => router.push('/admin/advertisers')}>Back to list</Btn>
            </div>
          </>
        )}
      </div>
      {dialog && p && <ReasonDialog kind={dialog} name={p.business_name} userId={id} onClose={() => setDialog(null)} onDone={() => { setDialog(null); refresh(); }} />}
    </PageShell>
  );
}

function ReasonDialog({ kind, name, userId, onClose, onDone }: { kind: 'reject' | 'violation'; name: string; userId: string; onClose: () => void; onDone: () => void }) {
  const violation = kind === 'violation';
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (reason.trim().length < 5) { setError('Give a reason of at least 5 characters. The advertiser will see it.'); return; }
    setBusy(true); setError('');
    try {
      if (violation) { const r = await adminReportViolation(userId, reason.trim()); toast.success(`Account suspended. ${r.ads_stopped} ad${r.ads_stopped === 1 ? '' : 's'} stopped.`); }
      else { await adminRejectAdvertiser(userId, reason.trim()); toast.success('Advertiser rejected'); }
      onDone();
    } catch (e: any) { setError(e?.message || 'That did not work.'); }
    finally { setBusy(false); }
  };

  return (
    <Modal title={violation ? 'Report a violation' : 'Reject advertiser'} onClose={onClose} onSubmit={submit}>
      <p className="text-[13px] text-[color:var(--text)] m-0">
        {violation ? <>This stops <strong>every ad</strong> from {name}, suspends their account and means <strong>no refund</strong>.</>
          : <>{name} will be told their details couldn’t be verified, and can’t advertise.</>}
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
