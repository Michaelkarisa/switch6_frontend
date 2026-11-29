'use client';

import { useEffect, useState } from 'react';
import { PageShell, EmptyState, SectionCard, Btn, Icon } from '@/components/ui';
import { PasswordInput } from '@/components/password-input';
import { Modal, Field, ErrorLine } from '@/components/club-modals';
import {
  ROLES, UserPrefs, adminGetAdmins, adminGetAdminRoles, adminCreateAdmin, adminUpdateAdmin, adminSuspendAdmin,
  adminActivateAdmin, adminResetAdminPassword, adminDeleteAdmin, type AdminAccount, type AdminRoleOption,
} from '@/lib/api';
import { useQuery } from '@/lib/query';
import { useRoleGuard } from '@/lib/auth';
import { useDebounced } from '@/lib/use-debounced';
import { toast } from '@/lib/toast';

const inputCls = 'h-11 w-full px-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[14px] text-[color:var(--text)] outline-none focus:border-green-500/50 focus-visible:ring-2 focus-visible:ring-green-500/25';
const roleTone: Record<string, string> = {
  superadmin: 'bg-purple-500/15 text-purple-500', admin_finance: 'bg-amber-500/15 text-amber-600', admin_content: 'bg-blue-500/15 text-blue-500',
};

type Dialog =
  | { kind: 'create' }
  | { kind: 'edit'; admin: AdminAccount }
  | { kind: 'password'; name: string; password: string }
  | { kind: 'confirm'; admin: AdminAccount; action: 'suspend' | 'delete' | 'reset' }
  | null;

/** Super admin: create and manage the other admins. Several admins may share a role. */
export default function AdminsPage() {
  useRoleGuard([ROLES.SUPERADMIN]);
  const me = UserPrefs.get()?.id;
  const [roleFilter, setRoleFilter] = useState('');
  const [text, setText] = useState('');
  const q = useDebounced(text, 300);
  const [dialog, setDialog] = useState<Dialog>(null);

  const rolesQ  = useQuery('admin:admin-roles', adminGetAdminRoles, { staleTime: 10 * 60_000 });
  const adminsQ = useQuery(`admin:admins:${roleFilter}:${q}`, () => adminGetAdmins({ ...(roleFilter ? { role: roleFilter } : {}), ...(q.trim() ? { q: q.trim() } : {}), per_page: '50' }), { staleTime: 10_000, keepPrevious: true });
  const roles: AdminRoleOption[] = rolesQ.data ?? [];
  const admins = adminsQ.data?.data ?? [];
  const reload = () => adminsQ.refetch();

  useEffect(() => { if (adminsQ.error) toast.error(adminsQ.error.message); }, [adminsQ.error]);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    try { await fn(); toast.success(ok); reload(); return true; }
    catch (e: any) { toast.error(e?.message || 'That did not work.'); return false; }
  };

  return (
    <PageShell title="Admins">
      <div className="fluid-pad flex flex-col gap-4 pb-10">
        <div className="flex items-start justify-between flex-wrap gap-3">
          <div>
            <p className="text-[13px] text-[color:var(--muted)] mt-0.5 mb-0 max-w-xl">Give people the access they need and nothing more. Finance admins handle subscriptions, ads and payments. Content admins handle matches, clubs, leagues and players.</p>
          </div>
          <Btn className="!h-11 sm:!h-9" icon={<Icon name="add-circle" size={14} />} onClick={() => setDialog({ kind: 'create' })}>Add admin</Btn>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row">
          <input type="search" value={text} onChange={e => setText(e.target.value)} placeholder="Search by name or email" aria-label="Search admins" className={`${inputCls} sm:w-72`} />
          <select value={roleFilter} onChange={e => setRoleFilter(e.target.value)} aria-label="Filter by role" className={`${inputCls} sm:w-56`}>
            <option value="">All roles</option>
            {roles.map(r => <option key={r.value} value={r.value}>{r.label}</option>)}
          </select>
        </div>

        {adminsQ.isLoading ? (
          <div className="flex flex-col gap-2" aria-busy="true">{[0, 1, 2].map(i => <div key={i} className="h-16 rounded-xl bg-[color:var(--surface2)] animate-pulse" />)}</div>
        ) : admins.length === 0 ? (
          <EmptyState icon="person" title="No admins found" subtitle={q || roleFilter ? 'Try a different search or role.' : 'Add your first admin.'} />
        ) : (
          <SectionCard title={`${admins.length} admin${admins.length === 1 ? '' : 's'}`} noPad>
            <ul className="m-0 p-0 list-none">
              {admins.map(a => (
                <li key={a.id} className="flex flex-col gap-2 px-4 py-3 border-b last:border-b-0 border-[color:var(--border)] sm:flex-row sm:items-center">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[14px] font-medium text-[color:var(--text)] truncate">{a.name}{a.id === me ? ' (you)' : ''}</span>
                      <span className={`text-[11px] font-semibold rounded-md px-1.5 py-0.5 ${roleTone[a.role] ?? 'bg-[color:var(--surface3)]'}`}>{a.role_label}</span>
                      {a.status !== 'active' && <span className="text-[11px] font-semibold rounded-md px-1.5 py-0.5 bg-red-500/15 text-[color:var(--red)]">Suspended</span>}
                    </div>
                    <div className="text-[12px] text-[color:var(--muted)] truncate">{a.email}{a.phone ? ` · ${a.phone}` : ''}</div>
                  </div>
                  <div className="flex gap-1.5 flex-wrap">
                    <Btn variant="outline" size="sm" className="!h-11 sm:!h-8" onClick={() => setDialog({ kind: 'edit', admin: a })}>Edit</Btn>
                    <Btn variant="outline" size="sm" className="!h-11 sm:!h-8" onClick={() => setDialog({ kind: 'confirm', admin: a, action: 'reset' })}>Reset password</Btn>
                    {a.id !== me && (a.status === 'active'
                      ? <Btn variant="outline" size="sm" className="!h-11 sm:!h-8" onClick={() => setDialog({ kind: 'confirm', admin: a, action: 'suspend' })}>Suspend</Btn>
                      : <Btn variant="outline" size="sm" className="!h-11 sm:!h-8" onClick={() => run(() => adminActivateAdmin(a.id), 'Admin activated')}>Activate</Btn>)}
                    {a.id !== me && <Btn variant="danger" size="sm" className="!h-11 sm:!h-8" onClick={() => setDialog({ kind: 'confirm', admin: a, action: 'delete' })}>Delete</Btn>}
                  </div>
                </li>
              ))}
            </ul>
          </SectionCard>
        )}
      </div>

      {dialog?.kind === 'create' && (
        <AdminForm title="Add an admin" roles={roles} onClose={() => setDialog(null)}
          onSubmit={async v => {
            try {
              const r = await adminCreateAdmin({ name: v.name, email: v.email, phone: v.phone, role: v.role as AdminAccount['role'], password: v.password || undefined });
              reload();
              setDialog(r.temporaryPassword ? { kind: 'password', name: r.admin.name, password: r.temporaryPassword } : null);
              if (!r.temporaryPassword) toast.success('Admin created');
              return '';
            } catch (e: any) { return e?.message || 'Could not create the admin.'; }
          }} />
      )}
      {dialog?.kind === 'edit' && (
        <AdminForm title={`Edit ${dialog.admin.name}`} roles={roles} initial={dialog.admin} onClose={() => setDialog(null)}
          onSubmit={async v => {
            try { await adminUpdateAdmin(dialog.admin.id, { name: v.name, email: v.email, phone: v.phone, role: v.role as AdminAccount['role'] }); reload(); toast.success('Admin updated'); setDialog(null); return ''; }
            catch (e: any) { return e?.message || 'Could not update the admin.'; }
          }} />
      )}
      {dialog?.kind === 'password' && (
        <Modal title="Temporary password" onClose={() => setDialog(null)}>
          <p className="text-[13px] text-[color:var(--text)] m-0">Share this with {dialog.name} securely. It is shown only once, and they should change it after signing in.</p>
          <code className="block select-all rounded-lg bg-[color:var(--surface2)] px-3 py-3 text-[16px] font-mono text-[color:var(--text)]">{dialog.password}</code>
          <div className="flex justify-end gap-2">
            <Btn variant="outline" className="!h-11 sm:!h-9" onClick={() => navigator.clipboard?.writeText(dialog.password).then(() => toast.success('Copied'))}>Copy</Btn>
            <Btn className="!h-11 sm:!h-9" onClick={() => setDialog(null)}>Done</Btn>
          </div>
        </Modal>
      )}
      {dialog?.kind === 'confirm' && (
        <Modal title={dialog.action === 'delete' ? 'Delete admin' : dialog.action === 'suspend' ? 'Suspend admin' : 'Reset password'} onClose={() => setDialog(null)}>
          <p className="text-[13px] text-[color:var(--text)] m-0">
            {dialog.action === 'delete' && <>Delete <strong>{dialog.admin.name}</strong>? They lose all admin access.</>}
            {dialog.action === 'suspend' && <>Suspend <strong>{dialog.admin.name}</strong>? They are signed out and can’t sign in until you activate them.</>}
            {dialog.action === 'reset' && <>Reset the password for <strong>{dialog.admin.name}</strong>? They are signed out everywhere and you get a new temporary password.</>}
          </p>
          <div data-initial-focus className="flex justify-end gap-2">
            <Btn variant="ghost" className="!h-11 sm:!h-9" onClick={() => setDialog(null)}>Cancel</Btn>
            <Btn variant={dialog.action === 'reset' ? 'primary' : 'danger'} className="!h-11 sm:!h-9" onClick={async () => {
              const a = dialog.admin;
              if (dialog.action === 'reset') {
                try { const pw = await adminResetAdminPassword(a.id); setDialog({ kind: 'password', name: a.name, password: pw }); } catch (e: any) { toast.error(e?.message || 'Could not reset.'); setDialog(null); }
                return;
              }
              await run(() => (dialog.action === 'delete' ? adminDeleteAdmin(a.id) : adminSuspendAdmin(a.id)), dialog.action === 'delete' ? 'Admin deleted' : 'Admin suspended');
              setDialog(null);
            }}>{dialog.action === 'delete' ? 'Delete' : dialog.action === 'suspend' ? 'Suspend' : 'Reset password'}</Btn>
          </div>
        </Modal>
      )}
    </PageShell>
  );
}

function AdminForm({ title, roles, initial, onSubmit, onClose }: {
  title: string; roles: AdminRoleOption[]; initial?: AdminAccount;
  onSubmit: (v: { name: string; email: string; phone: string; role: string; password: string }) => Promise<string>; onClose: () => void;
}) {
  const [v, setV] = useState({ name: initial?.name ?? '', email: initial?.email ?? '', phone: initial?.phone ?? '', role: initial?.role ?? 'admin_content', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof v, val: string) => setV(p => ({ ...p, [k]: val }));

  const submit = async () => {
    if (!v.name.trim() || !/^\S+@\S+\.\S+$/.test(v.email) || v.phone.trim().length < 7) { setError('Enter a name, a valid email and a phone number.'); return; }
    if (v.password && v.password.length < 8) { setError('A password needs at least 8 characters, or leave it blank to generate one.'); return; }
    setBusy(true); setError('');
    const msg = await onSubmit(v);
    setBusy(false);
    if (msg) setError(msg);
  };

  return (
    <Modal title={title} onClose={onClose} onSubmit={submit}>
      <Field label="Full name" required><input className={inputCls} value={v.name} onChange={e => set('name', e.target.value)} /></Field>
      <Field label="Email" required><input type="email" className={inputCls} value={v.email} onChange={e => set('email', e.target.value)} /></Field>
      <Field label="Phone" required><input type="tel" className={inputCls} value={v.phone} onChange={e => set('phone', e.target.value)} /></Field>
      <fieldset className="border-0 p-0 m-0 flex flex-col gap-2">
        <legend className="text-[12px] font-medium text-[color:var(--text2)] mb-1">Role</legend>
        {roles.map(r => (
          <label key={r.value} className={`flex items-start gap-3 rounded-xl border-2 p-3 cursor-pointer ${v.role === r.value ? 'border-[color:var(--green)] bg-green-500/[0.07]' : 'border-[color:var(--border)]'}`}>
            <input type="radio" name="admin-role" className="mt-1 accent-[color:var(--green)]" checked={v.role === r.value} onChange={() => set('role', r.value)} />
            <span><span className="block text-[14px] font-semibold text-[color:var(--text)]">{r.label}</span><span className="block text-[12px] text-[color:var(--muted)]">{r.description}</span></span>
          </label>
        ))}
      </fieldset>
      {!initial && <Field label="Password" hint="leave blank to generate one"><PasswordInput autoComplete="new-password" className={inputCls} value={v.password} onChange={val => set('password', val)} /></Field>}
      <ErrorLine msg={error} />
      <div className="flex justify-end gap-2 pt-1">
        <Btn variant="ghost" className="!h-11 sm:!h-9" onClick={onClose}>Cancel</Btn>
        <Btn type="submit" className="!h-11 sm:!h-9" loading={busy}>{initial ? 'Save changes' : 'Create admin'}</Btn>
      </div>
    </Modal>
  );
}
