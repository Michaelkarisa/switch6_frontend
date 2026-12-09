'use client';

import { useEffect, useState } from 'react';
import { PageShell, EmptyState, SectionCard, Btn, Icon } from '@/components/ui';
import { Pagination } from '@/components/pagination';
import { Modal, Field, ErrorLine } from '@/components/club-modals';
import {
  ROLES, adminGetRestrictions, adminGetRestrictionOptions, adminPreviewRestriction, adminCreateRestriction, adminLiftRestriction,
  adminGetUsers, fmtMoney, type AdminRestriction, type RestrictionScope, type RestrictionPreview, type AdminUserData, type PilotStats,
} from '@/lib/api';
import { useQuery } from '@/lib/query';
import { useViewState, useOnChange } from '@/lib/view-state';
import { useDebounced } from '@/lib/use-debounced';
import { useRoleGuard } from '@/lib/auth';
import { toast } from '@/lib/toast';

const field = 'w-full px-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[14px] text-[color:var(--text)] outline-none focus:border-green-500/50';
const fmtDate = (s?: string | null) => (s ? new Date(s).toLocaleDateString() : '—');

function appliesTo(r: Pick<AdminRestriction, 'scope' | 'user' | 'criteria' | 'selected'>, platforms: Record<string, string>) {
  if (r.scope === 'all') return 'All broadcasters';
  if (r.scope === 'broadcaster') return r.user ? `${r.user.name}` : 'One broadcaster';
  if (r.scope === 'selected') {
    const n = r.criteria?.user_ids?.length ?? 0;
    const names = (r.selected ?? []).join(', ');
    return `${n} selected broadcaster${n === 1 ? '' : 's'}${names ? ` (${names}${n > (r.selected?.length ?? 0) ? '…' : ''})` : ''}`;
  }
  if (r.scope === 'sample') {
    const pct = r.criteria?.percent ?? 0; const grp = r.criteria?.group ?? 'A';
    return `Pilot group ${grp}: ${grp === 'B' ? 100 - pct : pct}% of broadcasters`;
  }
  return `Broadcasters that stream to ${(r.criteria?.streams_to ?? []).map(k => platforms[k] ?? k).join(' or ')}`;
}

/** What a billing pilot's group has bought since it began: the answer to "which do clubs prefer?". */
function PilotLine({ p }: { p: PilotStats }) {
  const money = (n: number) => fmtMoney(n);
  return (
    <div className="mt-2 rounded-md border border-[color:var(--border)] bg-[color:var(--surface2)] px-2.5 py-2 text-[12px] text-[color:var(--text)]">
      <div className="text-[11px] font-semibold uppercase tracking-[.04em] text-[color:var(--muted)]">Pilot results · {p.broadcasters} broadcasters · since {fmtDate(p.since)}</div>
      <div className="mt-1">Monthly plans: <strong>{p.monthly.purchases}</strong> bought by {p.monthly.buyers} ({money(p.monthly.kes)})</div>
      <div>Pay per match: <strong>{p.per_match.purchases}</strong> passes bought by {p.per_match.buyers} ({money(p.per_match.kes)})</div>
    </div>
  );
}

export default function RestrictionsPage() {
  useRoleGuard([ROLES.SUPERADMIN, ROLES.ADMIN_FINANCE, ROLES.ADMIN]);
  const [tab, setTab] = useViewState<'active' | 'lifted'>('admin:restr:tab', 'active');
  const [page, setPage] = useViewState('admin:restr:page', 1);
  useOnChange(() => setPage(1), [tab]);
  const [adding, setAdding] = useState(false);
  const [lifting, setLifting] = useState<AdminRestriction | null>(null);

  const options = useQuery('admin:restr:options', adminGetRestrictionOptions, { staleTime: 10 * 60_000 });
  const platforms = Object.fromEntries((options.data?.platforms ?? []).map(p => [p.key, p.label]));
  const list = useQuery(`admin:restr:${tab}:${page}`, () => adminGetRestrictions({ status: tab, page: String(page), per_page: '15' }), { staleTime: 15_000, keepPrevious: true });
  const rows = list.data?.data ?? [];
  const meta = list.data?.meta;

  return (
    <PageShell title="Feature restrictions">
      <div className="fluid-pad flex flex-col gap-4 pb-10">
        <div className="flex items-start gap-3 flex-wrap">
          <p className="flex-1 min-w-[240px] m-0 text-[13px] text-[color:var(--muted)]">
            Switch a feature off to stop misuse, or to <b>pilot</b> how clubs prefer to pay: for every broadcaster, a hand-picked group, a percentage split, or those who meet a condition such as streaming to YouTube or Facebook.
            Broadcasters are told why, except in billing pilots, which are silent so they don't nudge the result. Nothing is deleted: lift a restriction to switch the feature back on.
          </p>
          <Btn variant="danger" className="!h-11 sm:!h-9" icon={<Icon name="revoke" size={14} />} onClick={() => setAdding(true)}>Switch off a feature</Btn>
        </div>

        <div role="tablist" aria-label="Restrictions" className="flex gap-1 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] p-1 self-start">
          {(['active', 'lifted'] as const).map(t => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}
              className={`h-9 px-4 rounded-md text-[13px] font-medium border-none cursor-pointer ${tab === t ? 'bg-[color:var(--surface)] text-[color:var(--text)] shadow-sm' : 'bg-transparent text-[color:var(--muted)]'}`}>
              {t === 'active' ? 'Switched off' : 'Lifted'}
            </button>
          ))}
        </div>

        <SectionCard title={tab === 'active' ? 'Currently switched off' : 'Switched back on'}>
          {list.isLoading ? <div className="h-32 animate-pulse rounded-lg bg-[color:var(--surface2)]" aria-busy="true" />
            : list.error ? <EmptyState icon="error" title="We couldn’t load restrictions" subtitle={list.error.message} />
            : rows.length === 0 ? <EmptyState icon="check" title={tab === 'active' ? 'Nothing is switched off' : 'Nothing has been lifted yet'} subtitle={tab === 'active' ? 'Every feature is on for every broadcaster.' : ''} />
            : (
              <div className="overflow-x-auto">
                <table className="w-full text-[13px]">
                  <thead>
                    <tr className="border-b border-[color:var(--border)]">
                      {['Feature', 'Applies to', 'Reason', tab === 'active' ? 'Since' : 'Lifted', ...(tab === 'active' ? ['Actions'] : [])].map(h => (
                        <th key={h} scope="col" className="px-3 py-2.5 text-left text-[11px] font-semibold uppercase tracking-[.05em] text-[color:var(--muted)] whitespace-nowrap">{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {rows.map(r => (
                      <tr key={r.id} className="border-b last:border-b-0 border-[color:var(--border)] align-top">
                        <td className="px-3 py-3 font-medium text-[color:var(--text)] whitespace-nowrap">{r.feature_label}</td>
                        <td className="px-3 py-3 text-[color:var(--text)] min-w-[160px]">{appliesTo(r, platforms)}</td>
                        <td className="px-3 py-3 text-[color:var(--muted)] min-w-[200px]">
                          {r.reason}
                          {r.pilot && <PilotLine p={r.pilot} />}
                          {tab === 'lifted' && r.lift_note && <div className="mt-1 text-[12px] text-[color:var(--faint)]">Lifted: {r.lift_note}</div>}
                        </td>
                        <td className="px-3 py-3 text-[color:var(--muted)] whitespace-nowrap">
                          {tab === 'active' ? fmtDate(r.created_at) : fmtDate(r.lifted_at)}
                          <div className="text-[11px] text-[color:var(--faint)]">by {(tab === 'active' ? r.created_by : r.lifted_by) ?? '—'}</div>
                        </td>
                        {tab === 'active' && (
                          <td className="px-3 py-3">
                            <Btn size="sm" variant="outline" className="!h-11 sm:!h-8" icon={<Icon name="restore" size={13} />} onClick={() => setLifting(r)}>Lift</Btn>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          {meta && (
            <Pagination onPrev={() => setPage(p => Math.max(1, p - 1))} onNext={() => setPage(p => p + 1)}
              prevDisabled={meta.current_page <= 1} nextDisabled={meta.current_page >= meta.last_page}>
              Page {meta.current_page} of {meta.last_page} · {meta.total} restrictions
            </Pagination>
          )}
        </SectionCard>
      </div>

      {adding && <AddRestrictionModal onClose={() => setAdding(false)} onDone={() => { setAdding(false); list.refetch(); }} />}
      {lifting && <LiftModal restriction={lifting} platforms={platforms} onClose={() => setLifting(null)} onDone={() => { setLifting(null); list.refetch(); }} />}
    </PageShell>
  );
}

function AddRestrictionModal({ onClose, onDone }: { onClose: () => void; onDone: () => void }) {
  const options = useQuery('admin:restr:options', adminGetRestrictionOptions, { staleTime: 10 * 60_000 });
  const features = options.data?.features ?? [];
  const platformList = options.data?.platforms ?? [];

  const [feature, setFeature] = useState('');
  const [scope, setScope] = useState<RestrictionScope>('all');
  const [streamsTo, setStreamsTo] = useState<string[]>(['youtube', 'facebook']);
  const [chosen, setChosen] = useState<AdminUserData[]>([]);
  const [percent, setPercent] = useState(50);
  const [group, setGroup] = useState<'A' | 'B'>('A');
  const [text, setText] = useState('');
  const term = useDebounced(text.trim(), 300);
  const [reason, setReason] = useState('');
  const [understand, setUnderstand] = useState(false);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<RestrictionPreview | null>(null);

  useEffect(() => { if (!feature && features[0]) setFeature(features[0].key); }, [features, feature]);
  const picked = features.find(f => f.key === feature);
  const isBilling = picked?.group === 'billing';

  const users = useQuery(`admin:restr:users:${term}`, () => adminGetUsers({ role: 'broadcaster', status: 'active', search: term, per_page: '6' }), { staleTime: 30_000, keepPrevious: true, enabled: scope === 'selected' });

  const input = () => ({
    feature, scope,
    ...(scope === 'selected' ? { criteria: { user_ids: chosen.map(u => u.id) } } : {}),
    ...(scope === 'sample' ? { criteria: { percent, group } } : {}),
    ...(scope === 'criteria' ? { criteria: { streams_to: streamsTo } } : {}),
  });
  const ready = !!feature && (scope === 'all' || (scope === 'selected' && chosen.length > 0) || (scope === 'sample' && percent >= 1 && percent <= 99) || (scope === 'criteria' && streamsTo.length > 0));

  // Show what this would touch before anything is switched off.
  useEffect(() => {
    setPreview(null);
    if (!ready) return;
    let cancelled = false;
    const t = setTimeout(() => adminPreviewRestriction(input()).then(p => { if (!cancelled) setPreview(p); }).catch(() => {}), 300);
    return () => { cancelled = true; clearTimeout(t); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feature, scope, streamsTo, chosen, percent, group, ready]);

  const blocked = (preview?.without_payment_option ?? 0) > 0;

  const submit = async () => {
    if (!ready) { setError('Choose who this applies to.'); return; }
    if (reason.trim().length < 10) { setError(isBilling ? 'Add a note of at least 10 characters. It is internal.' : 'Give a reason of at least 10 characters. Broadcasters are shown it.'); return; }
    if (scope === 'all' && !understand) { setError('Tick the box to confirm this applies to every broadcaster.'); return; }
    if (blocked) { setError('Some broadcasters would have no way to pay. Keep one billing option on for everyone.'); return; }
    setBusy(true); setError('');
    try { await adminCreateRestriction({ ...input(), reason: reason.trim() }); toast.success(`${picked?.label ?? 'Feature'} switched off`); onDone(); }
    catch (e: any) { setError(e?.message || 'That did not work.'); }
    finally { setBusy(false); }
  };

  const radio = (k: RestrictionScope, label: string) => (
    <label className={`flex items-center gap-2 min-h-11 px-3 rounded-lg border cursor-pointer text-[13px] text-[color:var(--text)] ${scope === k ? 'border-green-500/50 bg-green-500/10' : 'border-[color:var(--border)]'}`}>
      <input type="radio" name="scope" checked={scope === k} onChange={() => { setScope(k); setUnderstand(false); }} /> {label}
    </label>
  );

  return (
    <Modal title="Switch off a feature" onClose={onClose} onSubmit={submit}>
      <Field label="Feature">
        <select className={`${field} h-11`} value={feature} onChange={e => setFeature(e.target.value)}>
          {features.map(f => <option key={f.key} value={f.key}>{f.group === 'billing' ? `Billing pilot: ${f.label}` : f.label}</option>)}
        </select>
        {picked && <p className="m-0 mt-1 text-[12px] text-[color:var(--muted)]">{picked.description}</p>}
      </Field>

      <Field label="Applies to">
        <div className="flex flex-col gap-2">
          {radio('all', 'All broadcasters')}
          {radio('selected', 'Selected broadcasters')}
          {scope === 'selected' && (
            <div className="flex flex-col gap-2 pl-1">
              {chosen.length > 0 && (
                <div className="flex gap-1.5 flex-wrap">
                  {chosen.map(u => (
                    <span key={u.id} className="inline-flex items-center gap-1 rounded-full border border-[color:var(--border)] bg-[color:var(--surface2)] pl-3 pr-1 min-h-9 text-[12px] text-[color:var(--text)]">
                      {u.name}
                      <button type="button" aria-label={`Remove ${u.name}`} onClick={() => setChosen(c => c.filter(x => x.id !== u.id))} className="tap w-7 h-7 grid place-items-center rounded-full border-none bg-transparent cursor-pointer text-[color:var(--muted)]"><Icon name="close" size={12} /></button>
                    </span>
                  ))}
                </div>
              )}
              <input type="search" className={`${field} h-11`} value={text} onChange={e => setText(e.target.value)} placeholder="Search broadcasters by name or email to add" />
              <ul className="m-0 p-0 list-none rounded-lg border border-[color:var(--border)] max-h-40 overflow-y-auto">
                {(users.data?.data ?? []).filter(u => !chosen.some(c => c.id === u.id)).length === 0
                  ? <li className="px-3 py-3 text-[13px] text-[color:var(--muted)]">{users.isLoading ? 'Searching…' : 'No other active broadcaster found.'}</li>
                  : (users.data?.data ?? []).filter(u => !chosen.some(c => c.id === u.id)).map(u => (
                    <li key={u.id}><button type="button" onClick={() => setChosen(c => c.length >= 200 ? c : [...c, u])} className="w-full text-left px-3 min-h-11 bg-transparent border-none cursor-pointer text-[13px] text-[color:var(--text)] hover:bg-[color:var(--surface2)]">{u.name} <span className="text-[color:var(--muted)]">· {u.email}</span></button></li>
                  ))}
              </ul>
              <p className="m-0 text-[11px] text-[color:var(--faint)]">Up to 200 broadcasters. {chosen.length} chosen.</p>
            </div>
          )}
          {radio('sample', 'A share of broadcasters (split test)')}
          {scope === 'sample' && (
            <div className="flex flex-col gap-2 pl-1">
              <div className="flex items-center gap-2 flex-wrap text-[13px] text-[color:var(--text)]">
                <label className="flex items-center gap-2">Split at
                  <input type="number" min={1} max={99} value={percent} onChange={e => setPercent(Math.max(1, Math.min(99, Number(e.target.value) || 1)))} className={`${field} h-11 !w-20`} />%
                </label>
                <label className="flex items-center gap-2">This switch-off is for
                  <select className={`${field} h-11 !w-auto`} value={group} onChange={e => setGroup(e.target.value as 'A' | 'B')}>
                    <option value="A">Group A ({percent}%)</option>
                    <option value="B">Group B ({100 - percent}%)</option>
                  </select>
                </label>
              </div>
              <p className="m-0 text-[12px] text-[color:var(--muted)]">A broadcaster always stays in the same group. To test both ways of paying: switch <b>Monthly plans</b> off for group A and <b>Pay per match</b> off for group B.</p>
            </div>
          )}
          {radio('criteria', 'Broadcasters that stream to…')}
          {scope === 'criteria' && (
            <div className="flex gap-2 flex-wrap pl-1">
              {platformList.map(p => (
                <label key={p.key} className="flex items-center gap-2 min-h-11 px-3 rounded-lg border border-[color:var(--border)] text-[13px] text-[color:var(--text)] cursor-pointer">
                  <input type="checkbox" checked={streamsTo.includes(p.key)} onChange={e => setStreamsTo(s => e.target.checked ? [...s, p.key] : s.filter(x => x !== p.key))} /> {p.label}
                </label>
              ))}
            </div>
          )}
        </div>
      </Field>

      {preview && (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 px-3 py-2 text-[13px] text-[color:var(--text)]">
          This affects <strong>{preview.broadcasters}</strong> broadcaster{preview.broadcasters === 1 ? '' : 's'}
          {preview.matches_with_revenue !== undefined && <> · {preview.matches_with_revenue} match{preview.matches_with_revenue === 1 ? '' : 'es'} with revenue · <strong>{fmtMoney(preview.earnings_withheld ?? 0)}</strong> of earnings would be withheld</>}.
          {isBilling && (preview.with_active_subscription ?? 0) > 0 && <div className="mt-1 text-[12px]">{preview.with_active_subscription} already have a monthly plan. It keeps running until it expires; only new purchases are blocked.</div>}
          {blocked && <div className="mt-1 text-[12px] text-[color:var(--red)]"><strong>{preview.without_payment_option}</strong> would be left with no way to pay. Keep one billing option on for everyone.</div>}
        </div>
      )}

      <Field label={isBilling ? 'Note (internal: broadcasters are not told)' : 'Reason (shown to the broadcasters)'} required>
        <textarea className={`${field} py-2`} rows={3} maxLength={500} value={reason} onChange={e => setReason(e.target.value)}
          placeholder={isBilling ? 'e.g. Pilot 1: monthly plans off for group A to see how many choose pay per match' : 'e.g. Restreaming our matches on YouTube and Facebook earns ad revenue twice'} />
      </Field>

      {scope === 'all' && (
        <label className="flex items-start gap-2 text-[13px] text-[color:var(--text)] cursor-pointer min-h-11">
          <input type="checkbox" className="mt-1" checked={understand} onChange={e => setUnderstand(e.target.checked)} />
          I understand this switches the feature off for every broadcaster.
        </label>
      )}
      <ErrorLine msg={error} />
      <div className="flex justify-end gap-2">
        <Btn variant="ghost" className="!h-11 sm:!h-9" onClick={onClose}>Cancel</Btn>
        <Btn type="submit" variant="danger" className="!h-11 sm:!h-9" loading={busy} disabled={blocked}>Switch off</Btn>
      </div>
    </Modal>
  );
}

function LiftModal({ restriction, platforms, onClose, onDone }: { restriction: AdminRestriction; platforms: Record<string, string>; onClose: () => void; onDone: () => void }) {
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    if (note.trim().length < 5) { setError('Say why it is being switched back on (5 characters or more).'); return; }
    setBusy(true); setError('');
    try { await adminLiftRestriction(restriction.id, note.trim()); toast.success(`${restriction.feature_label} is back on`); onDone(); }
    catch (e: any) { setError(e?.message || 'That did not work.'); }
    finally { setBusy(false); }
  };
  return (
    <Modal title="Lift restriction" onClose={onClose} onSubmit={submit}>
      <p className="m-0 text-[13px] text-[color:var(--text)]">Switch <strong>{restriction.feature_label}</strong> back on for <strong>{appliesTo(restriction, platforms)}</strong>.</p>
      <Field label="Why?" required>
        <textarea className={`${field} py-2`} rows={3} maxLength={500} value={note} onChange={e => setNote(e.target.value)} placeholder="e.g. Stopped restreaming after our warning" />
      </Field>
      <ErrorLine msg={error} />
      <div className="flex justify-end gap-2">
        <Btn variant="ghost" className="!h-11 sm:!h-9" onClick={onClose}>Cancel</Btn>
        <Btn type="submit" className="!h-11 sm:!h-9" loading={busy}>Lift</Btn>
      </div>
    </Modal>
  );
}
