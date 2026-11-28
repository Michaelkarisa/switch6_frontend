'use client';

import { useState } from 'react';
import { Btn } from '@/components/ui';
import { Modal, Field, ErrorLine } from '@/components/club-modals';
import { adminGetUsers, adminTransferOwnership, type OwnableKind, type AdminUserData } from '@/lib/api';
import { useQuery } from '@/lib/query';
import { useDebounced } from '@/lib/use-debounced';
import { toast } from '@/lib/toast';

const inputCls = 'h-11 w-full px-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[14px] text-[color:var(--text)] outline-none focus:border-green-500/50 focus-visible:ring-2 focus-visible:ring-green-500/25';

/** Pick a broadcaster and give a reason; the old and new owner are both notified and the move is audited. */
export function TransferOwnershipModal({ kind, id, name, currentOwnerId, onClose, onDone }: {
  kind: OwnableKind; id: string; name: string; currentOwnerId?: string | null; onClose: () => void; onDone: () => void;
}) {
  const [text, setText] = useState('');
  const search = useDebounced(text, 300);
  const [picked, setPicked] = useState<AdminUserData | null>(null);
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const users = useQuery(`admin:users:broadcasters:${search}`, () => adminGetUsers({ role: 'broadcaster', status: 'active', search: search.trim(), per_page: '8' }), { staleTime: 30_000, keepPrevious: true });
  const options: AdminUserData[] = (users.data?.data ?? []).filter(u => u.id !== currentOwnerId);

  const submit = async () => {
    if (!picked) { setError('Choose the new owner.'); return; }
    if (reason.trim().length < 5) { setError('Give a reason of at least 5 characters. It is recorded in the audit log and sent to the previous owner.'); return; }
    setBusy(true); setError('');
    try { await adminTransferOwnership(kind, id, picked.id, reason.trim()); toast.success(`${name} now belongs to ${picked.name}`); onDone(); }
    catch (e: any) { setError(e?.message || 'That did not work.'); }
    finally { setBusy(false); }
  };

  return (
    <Modal title={`Transfer ${kind} ownership`} onClose={onClose} onSubmit={submit}>
      <p className="text-[13px] text-[color:var(--text)] m-0">Move <strong>{name}</strong> to another broadcaster. The previous owner loses control of it.</p>
      <Field label="New owner">
        {picked ? (
          <div className="flex items-center justify-between gap-2 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] px-3 min-h-11">
            <span className="text-[14px] text-[color:var(--text)] truncate">{picked.name} · {picked.email}</span>
            <button type="button" onClick={() => setPicked(null)} className="text-[12px] text-[color:var(--green)] bg-transparent border-none cursor-pointer min-h-11">Change</button>
          </div>
        ) : (
          <>
            <input type="search" className={inputCls} value={text} onChange={e => setText(e.target.value)} placeholder="Search broadcasters by name or email" autoFocus />
            <ul className="m-0 mt-1 p-0 list-none rounded-lg border border-[color:var(--border)] max-h-48 overflow-y-auto">
              {users.isLoading ? <li className="px-3 py-3 text-[13px] text-[color:var(--muted)]">Searching…</li>
                : options.length === 0 ? <li className="px-3 py-3 text-[13px] text-[color:var(--muted)]">No active broadcaster found.</li>
                : options.map(u => (
                  <li key={u.id}>
                    <button type="button" onClick={() => setPicked(u)} className="w-full text-left px-3 min-h-11 bg-transparent border-none cursor-pointer text-[13px] text-[color:var(--text)] hover:bg-[color:var(--surface2)]">
                      {u.name} <span className="text-[color:var(--muted)]">· {u.email}</span>
                    </button>
                  </li>
                ))}
            </ul>
          </>
        )}
      </Field>
      <Field label="Reason" required>
        <textarea className={`${inputCls} h-auto py-2`} rows={3} maxLength={500} value={reason} onChange={e => setReason(e.target.value)} placeholder="e.g. Dispute resolved in favour of the club’s registered manager" />
      </Field>
      <ErrorLine msg={error} />
      <div className="flex justify-end gap-2">
        <Btn variant="ghost" className="!h-11 sm:!h-9" onClick={onClose}>Cancel</Btn>
        <Btn type="submit" className="!h-11 sm:!h-9" loading={busy}>Transfer</Btn>
      </div>
    </Modal>
  );
}
