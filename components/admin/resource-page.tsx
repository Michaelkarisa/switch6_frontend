'use client';

import { useState } from 'react';
import { useViewState, useOnChange } from '@/lib/view-state';
import { PageShell, EmptyState, SectionCard, Btn, Icon } from '@/components/ui';
import { Modal } from '@/components/club-modals';
import { EditModal, type EditField } from '@/components/club-modals';
import { TransferOwnershipModal } from '@/components/admin/transfer-ownership-modal';
import { Pagination } from '@/components/pagination';
import { adminListResource, adminDeleteResource, adminRestoreResource, adminUpdateResource, type AdminResource, type OwnableKind } from '@/lib/api';
import { useQuery } from '@/lib/query';
import { useDebounced } from '@/lib/use-debounced';
import { toast } from '@/lib/toast';

export interface Column { header: string; cell: (row: any) => React.ReactNode; className?: string }

const inputCls = 'h-11 px-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[14px] text-[color:var(--text)] outline-none focus:border-green-500/50';

/** One searchable, paginated list with delete / restore, shared by the content admin's clubs, leagues, players and referees. */
export function AdminResourcePage({ resource, title, intro, searchPlaceholder, columns, nameOf, transferKind, editor }: {
  /** When set, each live row gets an Edit button that changes every detail in `fields`. */
  editor?: { fields: EditField[]; initial: (row: any) => Record<string, any>; body: (values: Record<string, string>) => Record<string, unknown> };
  /** When set, each live row gets a Transfer button that moves ownership to another broadcaster. */
  transferKind?: OwnableKind;
  resource: AdminResource; title: string; intro: string; searchPlaceholder: string; columns: Column[]; nameOf: (row: any) => string;
}) {
  const [text, setText] = useViewState(`admin:${resource}:text`, '');
  const search = useDebounced(text, 350);
  const [deleted, setDeleted] = useViewState(`admin:${resource}:deleted`, false);
  const [page, setPage] = useViewState(`admin:${resource}:page`, 1);
  const [confirm, setConfirm] = useState<{ id: string; name: string } | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [editRow, setEditRow] = useState<any | null>(null);
  const [transfer, setTransfer] = useState<{ id: string; name: string; owner?: string | null } | null>(null);

  useOnChange(() => setPage(1), [search, deleted]);

  const list = useQuery(`admin:${resource}:${search}:${deleted}:${page}`, () => adminListResource(resource, { search: search.trim(), deleted, page, per_page: 20 }), { staleTime: 10_000, keepPrevious: true });
  const rows = list.data?.data ?? [];
  const meta = list.data?.meta;

  const run = async (id: string, fn: () => Promise<void>, ok: string) => {
    setBusy(id);
    try { await fn(); toast.success(ok); list.refetch(); }
    catch (e: any) { toast.error(e?.message || 'That did not work.'); }
    finally { setBusy(null); setConfirm(null); }
  };

  return (
    <PageShell title={title}>
      <div className="fluid-pad flex flex-col gap-4 pb-10">
        <div>
          <p className="text-[13px] text-[color:var(--muted)] mt-0.5 mb-0 max-w-2xl">{intro}</p>
        </div>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <input type="search" value={text} onChange={e => setText(e.target.value)} aria-label={`Search ${title.toLowerCase()}`} placeholder={searchPlaceholder} className={`${inputCls} sm:w-96`} />
          <label className="inline-flex items-center gap-2 min-h-11 text-[13px] text-[color:var(--text)] cursor-pointer">
            <input type="checkbox" checked={deleted} onChange={e => setDeleted(e.target.checked)} className="w-5 h-5 accent-[color:var(--green)]" />Show deleted
          </label>
        </div>

        {list.isLoading ? <div className="h-32 rounded-xl bg-[color:var(--surface2)] animate-pulse" aria-busy="true" />
          : list.error ? <EmptyState icon="error" title={`We couldn’t load ${title.toLowerCase()}`} subtitle={list.error.message} />
          : rows.length === 0 ? <EmptyState icon="search" title="Nothing found" subtitle={search ? 'Try a different search.' : deleted ? 'Nothing has been deleted.' : 'Nothing here yet.'} />
          : (
          <SectionCard title={`${(meta?.total ?? rows.length).toLocaleString()} ${title.toLowerCase()}`} noPad>
            <div className="overflow-x-auto">
              <table className="w-full text-[13px] min-w-[640px]">
                <caption className="sr-only">{title}</caption>
                <thead><tr className="text-left text-[12px] text-[color:var(--muted)]">
                  {columns.map(c => <th key={c.header} className={`px-4 py-2 font-medium ${c.className ?? ''}`}>{c.header}</th>)}
                  <th className="px-4 py-2 font-medium text-right"><span className="sr-only">Actions</span></th>
                </tr></thead>
                <tbody>
                  {rows.map((r: any) => (
                    <tr key={r.id} className="border-t border-[color:var(--border)]">
                      {columns.map(c => <td key={c.header} className={`px-4 py-2.5 ${c.className ?? ''}`}>{c.cell(r)}</td>)}
                      <td className="px-4 py-2.5 text-right">
                        {deleted
                          ? <Btn size="sm" variant="outline" className="!h-11 sm:!h-8" loading={busy === r.id} icon={<Icon name="restore" size={13} />} onClick={() => run(r.id, () => adminRestoreResource(resource, r.id), 'Restored')}>Restore</Btn>
                          : <span className="inline-flex gap-1.5">
                              {editor && <Btn size="sm" variant="outline" className="!h-11 sm:!h-8" icon={<Icon name="edit" size={13} />} onClick={() => setEditRow(r)}>Edit</Btn>}
                              {transferKind && <Btn size="sm" variant="outline" className="!h-11 sm:!h-8" icon={<Icon name="transfer" size={13} />} onClick={() => setTransfer({ id: r.id, name: nameOf(r), owner: r.author_id })}>Transfer</Btn>}
                              <Btn size="sm" variant="danger" className="!h-11 sm:!h-8" icon={<Icon name="delete" size={13} />} onClick={() => setConfirm({ id: r.id, name: nameOf(r) })}>Delete</Btn>
                            </span>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <Pagination busy={list.isFetching} prevDisabled={page <= 1} nextDisabled={page >= (meta?.last_page ?? 1)} onPrev={() => setPage(p => Math.max(1, p - 1))} onNext={() => setPage(p => p + 1)}>
              Page {meta?.current_page ?? page} of {meta?.last_page ?? 1}
            </Pagination>
          </SectionCard>
        )}
      </div>

      {editRow && editor && (
        <EditModal
          title={`Edit ${nameOf(editRow)}`}
          fields={editor.fields}
          initial={editor.initial(editRow)}
          draftKey={`admin:edit:${resource}:${editRow.id}`}
          onClose={() => setEditRow(null)}
          onSave={values => {
            const id = editRow.id;
            adminUpdateResource(resource, id, editor.body(values)).then(() => list.refetch()).catch((e: any) => toast.error(e?.message || 'Could not save the changes.'));
          }} />
      )}

      {transfer && transferKind && <TransferOwnershipModal kind={transferKind} id={transfer.id} name={transfer.name} currentOwnerId={transfer.owner} onClose={() => setTransfer(null)} onDone={() => { setTransfer(null); list.refetch(); }} />}

      {confirm && (
        <Modal title="Delete" onClose={() => setConfirm(null)}>
          <p className="text-[13px] text-[color:var(--text)] m-0">Delete <strong>{confirm.name}</strong>? You can restore it later from “Show deleted”.</p>
          <div className="flex justify-end gap-2">
            <Btn variant="ghost" className="!h-11 sm:!h-9" onClick={() => setConfirm(null)}>Cancel</Btn>
            <Btn variant="danger" className="!h-11 sm:!h-9" loading={busy === confirm.id} onClick={() => run(confirm.id, () => adminDeleteResource(resource, confirm.id), 'Deleted')}>Delete</Btn>
          </div>
        </Modal>
      )}
    </PageShell>
  );
}
