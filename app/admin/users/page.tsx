'use client';

import { useState } from 'react';
import { PageShell, Icon } from '@/components/ui';
import { Pagination } from '@/components/pagination';
import { useRoleGuard, getRoleLabel, getRoleColor } from '@/lib/auth';
import { useRouter } from 'next/navigation';
import { useQuery, patchQuery, optimistic } from '@/lib/query';
import { useViewState } from '@/lib/view-state';
import { useDebounced } from '@/lib/use-debounced';
import { withoutItem, mapItem } from '@/lib/paged';

import {
  adminGetUsers,
  adminSuspendUser,
  adminActivateUser,
  adminDeleteUser,
  adminImpersonate,
  adminGetTrashedUsers,
  adminRestoreUser,
  adminForceDeleteUser,
  setAuthToken,
  roleDashboard,
  type AdminUserData,
  type Paginated,
  ROLES,
} from '@/lib/api';

type Tab = 'active' | 'trash';
type Filter = { search: string; status: string; role: string; page: number };

function StatusDot({ status }: { status?: string }) {
  const color = status === 'active' ? 'var(--green)' : status === 'suspended' ? 'var(--red)' : 'var(--muted)';
  return <span className="w-2 h-2 rounded-full shrink-0 inline-block" style={{ background: color }} />;
}

export default function AdminUsersPage() {
  useRoleGuard([ROLES.ADMIN, ROLES.SUPERADMIN]);
  const router = useRouter();

  // Tab + filters are remembered; each page of results is cached, so Back / paging back is instant.
  const [tab,    setTab]    = useViewState<Tab>('admin:users:tab', 'active');
  const [filter, setFilter] = useViewState<Filter>('admin:users:filter', { search: '', status: '', role: '', page: 1 });
  const [actionError, setError] = useState('');
  const [acting,  setActing]  = useState<string | null>(null);
  const [confirm, setConfirm] = useState<{
    userId: string; name: string;
    action: 'delete' | 'suspend' | 'restore' | 'force';
  } | null>(null);

  const search = useDebounced(filter.search, 300);
  const params: Record<string, string> = { page: String(filter.page), per_page: '20' };
  if (search)        params.search = search;
  if (filter.status) params.status = filter.status;
  if (filter.role)   params.role   = filter.role;
  const key = `admin:users:${tab}:${new URLSearchParams(params).toString()}`;
  const q = useQuery(key, () => (tab === 'trash' ? adminGetTrashedUsers(params) : adminGetUsers(params)), { staleTime: 30_000, keepPrevious: true });
  const result: Paginated<AdminUserData> | null = q.data ?? null;
  const loading = q.isLoading;
  const error = actionError || (q.error ? q.error.message : '');

  /** Optimistic row change: apply now, call the server, undo + show the error if it refuses. */
  const act = async (userId: string, apply: () => () => void, call: () => Promise<unknown>) => {
    setActing(userId); setError('');
    const r = await optimistic({ apply, run: call, invalidate: ['admin:users'], quiet: true });
    if (!r.ok) setError(r.message);
    setActing(null); setConfirm(null);
  };
  const onPage = (fn: (p: Paginated<AdminUserData>) => Paginated<AdminUserData>) => patchQuery<Paginated<AdminUserData>>(key, fn);

  const handleSuspend     = (id: string) => act(id, () => onPage(p => mapItem(p, id, u => ({ ...u, status: 'suspended' } as AdminUserData))), () => adminSuspendUser(id));
  const handleActivate    = (id: string) => act(id, () => onPage(p => mapItem(p, id, u => ({ ...u, status: 'active' } as AdminUserData))), () => adminActivateUser(id));
  const handleDelete      = (id: string) => act(id, () => onPage(p => withoutItem(p, id)), () => adminDeleteUser(id));
  const handleRestore     = (id: string) => act(id, () => onPage(p => withoutItem(p, id)), () => adminRestoreUser(id));
  const handleForceDelete = (id: string) => act(id, () => onPage(p => withoutItem(p, id)), () => adminForceDeleteUser(id));

  const handleImpersonate = async (userId: string) => {
    setActing(userId);
    try {
      const { token } = await adminImpersonate(userId);
      localStorage.setItem('switch6-admin-token', localStorage.getItem('switch6-token') ?? '');
      setAuthToken(token);
      router.push('/dashboard');
      //not perfect still needs some work. 
     // to use the userId youre impersonating and get the token. and navigate to his dashboard or advertisement deepding if advertiser or broadcaster.
    } catch (e: any) { setError(e.message); }
    finally { setActing(null); }
  };

  const users = result?.data ?? [];
  const meta  = result?.meta;

  return (
    <PageShell title="Users">
      <div className="fluid-pad flex flex-col gap-4 pb-10">

        {/* Header */}
        <div className="flex items-center justify-between flex-wrap gap-3">
          <div>
            <h1 className="text-[22px] font-semibold tracking-[-0.03em] text-[color:var(--text)]">Users</h1>
            {meta && <p className="text-[13px] text-[color:var(--muted)] mt-0.5">{meta.total} total</p>}
          </div>
        </div>

        {/* Tabs */}
        <div className="flex gap-1 p-1 bg-[color:var(--surface2)] rounded-xl w-fit">
          {(['active', 'trash'] as Tab[]).map(t => (
            <button key={t} onClick={() => { setTab(t); setFilter(f => ({ ...f, page: 1 })); }}
              className={`flex items-center gap-1.5 px-4 h-8 rounded-lg text-[13px] font-medium cursor-pointer border-none transition-all capitalize ${tab === t ? 'bg-[color:var(--surface)] text-[color:var(--text)] shadow-sm' : 'bg-transparent text-[color:var(--muted)]'}`}>
              {t === 'trash' && <Icon name="delete" size={12} />}
              {t === 'trash' ? 'Trash' : 'Active'}
            </button>
          ))}
        </div>

        {/* Filters */}
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap">
          <div className="relative flex items-center">
            <span className="absolute left-3 text-[color:var(--faint)]"><Icon name="search" size={14} /></span>
            <input
              value={filter.search}
              onChange={e => setFilter(f => ({ ...f, search: e.target.value, page: 1 }))}
              placeholder="Search name / email…"
              className="h-9 pl-9 pr-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[13px] text-[color:var(--text)] outline-none w-60"
            />
          </div>

          {tab === 'active' && [
            { key: 'status' as const, options: [['', 'All status'], ['active', 'Active'], ['suspended', 'Suspended']] },
            { key: 'role' as const,   options: [['', 'All roles'], ['broadcaster', 'Broadcaster'], ['advertiser', 'Advertiser'], ['admin', 'Admin']] },
          ].map(({ key, options }) => (
            <select key={key}
              /* ✅ FIX 1: Replaced unsafe cast with typed index lookup */
              value={filter[key]}
              onChange={e => setFilter(f => ({ ...f, [key]: e.target.value, page: 1 } as Filter))}
              className="h-9 px-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[13px] text-[color:var(--text)] outline-none cursor-pointer"
            >
              {options.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
            </select>
          ))}
        </div>

        {/* Trash banner */}
        {tab === 'trash' && (
          <div className="flex items-center gap-2 px-4 py-2.5 rounded-xl border border-orange-500/30 bg-orange-500/[.07] text-orange-400 text-[13px]">
            <Icon name="delete" size={14} />
            Showing soft-deleted users — restore to recover, or permanently delete to remove forever.
          </div>
        )}

        {error && (
          <div className="px-4 py-3 rounded-xl border border-red-500/30 bg-red-500/[.08] text-[color:var(--red)] text-[13px]">{error}</div>
        )}

        {/* Table */}
        <div className="broadcast-card rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead>
                <tr className="border-b border-[color:var(--border)]">
                  {['User', 'Role', 'Status', 'Matches', 'Subscriptions', 'Joined', 'Actions'].map(h => (
                    <th key={h} className="text-left px-4 py-3 text-[11px] font-semibold uppercase tracking-[.05em] text-[color:var(--muted)]">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  Array.from({ length: 8 }).map((_, i) => (
                    <tr key={i}>
                      {Array.from({ length: 7 }).map((_, j) => (
                        <td key={j} className="px-4 py-3"><div className="h-4 rounded bg-[color:var(--surface3)] animate-pulse" /></td>
                      ))}
                    </tr>
                  ))
                ) : users.length === 0 ? (
                  <tr><td colSpan={7} className="px-4 py-10 text-center text-[color:var(--muted)]">
                    {tab === 'trash' ? 'Trash is empty' : 'No users found'}
                  </td></tr>
                ) : (
                  users.map(u => (
                    <tr key={u.id} className={`border-b border-[color:var(--border)] last:border-0 hover:bg-[color:var(--surface2)] transition-colors ${tab === 'trash' ? 'opacity-70' : ''}`}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          <div className="w-7 h-7 rounded-lg bg-gradient-to-br from-orange-400 to-pink-500 flex items-center justify-center font-semibold text-white text-[11px] shrink-0">
                            {u.name?.[0]?.toUpperCase() ?? '?'}
                          </div>
                          <div>
                            <div className="font-medium text-[color:var(--text)]">{u.name}</div>
                            <div className="text-[11px] text-[color:var(--muted)]">{u.email}</div>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-flex items-center px-2 py-px rounded-full text-[10px] font-bold uppercase tracking-[.05em] border"
                          style={{ color: getRoleColor(u.role), borderColor: getRoleColor(u.role) + '44', background: getRoleColor(u.role) + '14' }}>
                          {getRoleLabel(u.role)}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        {tab === 'trash' ? (
                          <span className="inline-flex items-center px-2 py-px rounded-full text-[10px] font-bold uppercase border border-orange-500/30 bg-orange-500/10 text-orange-400">
                            Deleted
                          </span>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <StatusDot status={u.status} />
                            <span className="capitalize text-[color:var(--text2)]">{u.status ?? 'active'}</span>
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-3 text-[color:var(--text2)]">{u.matches_count ?? '—'}</td>
                      <td className="px-4 py-3 text-[color:var(--text2)]">{u.subscriptions_count ?? '—'}</td>
                      <td className="px-4 py-3 text-[color:var(--muted)]">
                        {u.created_at ? new Date(u.created_at).toLocaleDateString() : '—'}
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-1">
                          {tab === 'trash' ? (
                            <>
                              <button onClick={() => setConfirm({ userId: u.id, name: u.name, action: 'restore' })} disabled={acting === u.id}
                                title="Restore" aria-label="Restore"
                                className="w-8 h-8 grid place-items-center rounded-lg border-none bg-green-500/10 text-[color:var(--green)] cursor-pointer hover:bg-green-500/20 transition-colors disabled:opacity-50">
                                <Icon name="check" size={13} />
                              </button>
                              <button onClick={() => setConfirm({ userId: u.id, name: u.name, action: 'force' })} disabled={acting === u.id}
                                title="Permanently delete" aria-label="Permanently delete"
                                className="w-8 h-8 grid place-items-center rounded-lg border-none bg-red-500/10 text-[color:var(--red)] cursor-pointer hover:bg-red-500/20 transition-colors disabled:opacity-50">
                                {acting === u.id ? <span className="spinner" /> : <Icon name="delete" size={13} />}
                              </button>
                            </>
                          ) : (
                            <>
                              {u.status === 'suspended' ? (
                                <button onClick={() => handleActivate(u.id)} disabled={acting === u.id}
                                  title="Activate" aria-label="Activate"
                                className="w-8 h-8 grid place-items-center rounded-lg border-none bg-green-500/10 text-[color:var(--green)] cursor-pointer hover:bg-green-500/20 transition-colors disabled:opacity-50">
                                  {acting === u.id ? <span className="spinner" /> : <Icon name="check" size={13} />}
                                </button>
                              ) : (
                                <button onClick={() => setConfirm({ userId: u.id, name: u.name, action: 'suspend' })} disabled={acting === u.id}
                                  title="Suspend" aria-label="Suspend"
                                className="w-8 h-8 grid place-items-center rounded-lg border-none bg-yellow-500/10 text-yellow-400 cursor-pointer hover:bg-yellow-500/20 transition-colors disabled:opacity-50">
                                  <Icon name="pause" size={13} />
                                </button>
                              )}
                              <button onClick={() => handleImpersonate(u.id)} disabled={acting === u.id}
                                title="Impersonate" aria-label="Impersonate"
                                className="w-8 h-8 grid place-items-center rounded-lg border-none bg-blue-500/10 text-[color:var(--blue)] cursor-pointer hover:bg-blue-500/20 transition-colors disabled:opacity-50">
                                <Icon name="person" size={13} />
                              </button>
                              <button onClick={() => setConfirm({ userId: u.id, name: u.name, action: 'delete' })} disabled={acting === u.id}
                                title="Move to trash" aria-label="Move to trash"
                                className="w-8 h-8 grid place-items-center rounded-lg border-none bg-red-500/10 text-[color:var(--red)] cursor-pointer hover:bg-red-500/20 transition-colors disabled:opacity-50">
                                <Icon name="delete" size={13} />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>

          {/* Pagination */}
          {meta && meta.last_page > 1 && (
            <Pagination onPrev={() => setFilter(f => ({ ...f, page: f.page - 1 }))} onNext={() => setFilter(f => ({ ...f, page: f.page + 1 }))} prevDisabled={meta.current_page <= 1} nextDisabled={meta.current_page >= meta.last_page} busy={q.isFetching}>
                Page {meta.current_page} of {meta.last_page} · {meta.total} users
              </Pagination>
          )}
        </div>

        {/* Confirm modal */}
        {confirm && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm">
            <div className="bg-[color:var(--surface)] rounded-2xl border border-[color:var(--border)] p-4 sm:p-6 w-full max-w-sm mx-4 shadow-2xl">
              <h3 className="text-[16px] font-semibold text-[color:var(--text)] mb-2">
                {confirm.action === 'delete'  ? 'Move to trash?'        :
                 confirm.action === 'suspend' ? 'Suspend user?'         :
                 confirm.action === 'restore' ? 'Restore user?'         :
                                               'Permanently delete user?'}
              </h3>
              <p className="text-[13px] text-[color:var(--muted)] mb-5">
                {confirm.action === 'delete'  ? `"${confirm.name}" will be moved to trash. You can restore them later.` :
                 confirm.action === 'suspend' ? `This will suspend "${confirm.name}" and immediately revoke all active sessions.` :
                 confirm.action === 'restore' ? `"${confirm.name}" will be restored and can log in again.` :
                                               `This will permanently erase "${confirm.name}" and all their data. This cannot be undone.`}
              </p>
              <div className="flex gap-2">
                <button onClick={() => setConfirm(null)}
                  className="flex-1 h-9 rounded-lg border border-[color:var(--border)] bg-transparent text-[13px] text-[color:var(--text)] cursor-pointer">
                  Cancel
                </button>
                <button
                  onClick={() => {
                    if (confirm.action === 'delete')  handleDelete(confirm.userId);
                    if (confirm.action === 'suspend') handleSuspend(confirm.userId);
                    if (confirm.action === 'restore') handleRestore(confirm.userId);
                    if (confirm.action === 'force')   handleForceDelete(confirm.userId);
                  }}
                  disabled={acting === confirm.userId}
                  className="flex-1 h-9 rounded-lg border-none text-white text-[13px] font-semibold cursor-pointer disabled:opacity-50"
                  style={{
                    background:
                      confirm.action === 'restore' ? 'var(--green)' :
                      confirm.action === 'suspend' ? 'var(--gold)'  :
                                                     'var(--red)',
                  }}
                >
                  {acting === confirm.userId ? <span className="spinner" /> :
                    confirm.action === 'delete'  ? 'Move to Trash'  :
                    confirm.action === 'suspend' ? 'Suspend'        :
                    confirm.action === 'restore' ? 'Restore'        :
                                                   'Delete Forever'}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </PageShell>
  );
}