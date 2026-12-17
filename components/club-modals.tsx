'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { Icon, Btn } from '@/components/ui';
import { ImagePicker } from '@/components/image-picker';
import { PositionSelect } from '@/components/position-select';
import { normalisePosition } from '@/lib/positions';
import type { BroadcasterOption } from '@/lib/api';
import { searchBroadcastersCached } from '@/lib/queries';
import { getDraft, setDraft } from '@/lib/drafts';

// 44px tall on touch screens (Fitts), compact on desktop.
const inputCls =
  'h-11 sm:h-9 w-full px-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[14px] sm:text-[13px] text-[color:var(--text)] outline-none focus:border-green-500/50 focus-visible:ring-2 focus-visible:ring-green-500/25';
const touchBtn = '!h-11 sm:!h-9';

/* ─── Modal shell ────────────────────────────────────────────── */
// Dialog semantics, Escape to close, focus moved in / trapped / restored, scroll lock,
// Enter submits (form), bottom sheet on phones.
export function Modal({ title, onClose, onSubmit, children }: {
  title: string; onClose: () => void; onSubmit?: () => void; children: React.ReactNode;
}) {
  const titleId = useId();
  const dialogRef = useRef<HTMLDivElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    const dialog = dialogRef.current!;
    const opener = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusable = () => [...dialog.querySelectorAll<HTMLElement>(
      'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled])')];
    // First field if there is one; otherwise the safe (first) button of the footer.
    (dialog.querySelector<HTMLElement>('input,select,textarea')
      ?? dialog.querySelector<HTMLElement>('[data-initial-focus] button')
      ?? focusable()[0])?.focus();

    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { e.stopPropagation(); closeRef.current(); return; }
      if (e.key !== 'Tab') return;
      const items = focusable(); if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
      opener?.focus?.();
    };
  }, []);

  return (
    <div className="fixed inset-0 z-[200] flex items-end sm:items-center justify-center bg-black/45 backdrop-blur-sm"
      onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby={titleId}
        className="w-full sm:max-w-md sm:mx-4 rounded-t-2xl sm:rounded-xl broadcast-card overflow-hidden max-h-[92vh] sm:max-h-[85vh] flex flex-col">
        <div className="flex items-center justify-between px-5 py-3 sm:py-4 border-b border-[color:var(--border)] shrink-0">
          <h2 id={titleId} className="text-[15px] font-semibold text-[color:var(--text)] m-0">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close"
            className="w-11 h-11 sm:w-8 sm:h-8 -mr-2 sm:mr-0 rounded-md grid place-items-center text-[color:var(--muted)] hover:text-[color:var(--text)] cursor-pointer border-none bg-transparent">
            <Icon name="close" size={16} />
          </button>
        </div>
        <form noValidate onSubmit={e => { e.preventDefault(); onSubmit?.(); }}
          className="p-5 overflow-y-auto flex flex-col gap-3">
          {children}
        </form>
      </div>
    </div>
  );
}

export function Field({ label, required, hint, children }: { label: string; required?: boolean; hint?: string; children: React.ReactNode }) {
  return (
    <label className="flex flex-col gap-1">
      <span className="text-[12px] font-medium text-[color:var(--text2)]">
        {label}{required && <span aria-hidden="true" className="text-[color:var(--red)]"> *</span>}
        {hint && <span className="font-normal text-[color:var(--muted)]"> · {hint}</span>}
      </span>
      {children}
    </label>
  );
}

export function ErrorLine({ msg }: { msg: string }) {
  return msg ? <div role="alert" className="text-[12px] text-[color:var(--red)]">{msg}</div> : null;
}

function Footer({ children, group }: { children: React.ReactNode; group?: boolean }) {
  return <div {...(group ? { 'data-initial-focus': true } : {})} className="flex justify-end gap-2 pt-1">{children}</div>;
}

/* ─── Edit ───────────────────────────────────────────────────── */
export interface EditField {
  key: string; label: string; placeholder?: string; required?: boolean;
  maxLength?: number; inputMode?: 'numeric' | 'text'; hint?: string;
  validate?: (value: string) => string | undefined;
  /** text (default) · select (needs options) · date · textarea · image (a file upload; `key` is the upload field name). */
  type?: 'text' | 'select' | 'date' | 'textarea' | 'image' | 'color';
  options?: { value: string; label: string }[];
  /** For type 'image': the saved URL column to preview, e.g. 'logo_url'. */
  current?: string;
}

export function EditModal({ title, fields, initial, draftKey, error: initialError, submitLabel = 'Save changes', onSave, onClose }: {
  submitLabel?: string; title: string; fields: EditField[]; initial: Record<string, any>;
  draftKey: string; error?: string;
  /** `files`: images picked in this form (key = upload field), or 'remove' to clear a saved one. */
  onSave: (values: Record<string, string>, files: Record<string, File | 'remove'>) => void; onClose: () => void;
}) {
  const textFields = fields.filter(f => f.type !== 'image');
  const imageFields = fields.filter(f => f.type === 'image');
  const [files, setFiles] = useState<Record<string, File | 'remove'>>({});
  const saved = () => Object.fromEntries(textFields.map(f => [f.key, String(initial[f.key] ?? '')]));
  // Reopening restores what was typed last time (until a save succeeds).
  const [values, setValues] = useState<Record<string, string>>(() => getDraft<Record<string, string>>(draftKey) ?? saved());
  const [error, setError] = useState(initialError ?? '');
  const dirty = textFields.some(f => values[f.key] !== String(initial[f.key] ?? '')) || Object.keys(files).length > 0;

  const change = (key: string, v: string) =>
    setValues(prev => { const next = { ...prev, [key]: v }; setDraft(draftKey, next); return next; });
  const reset = () => { const base = saved(); setValues(base); setDraft(draftKey, base); setFiles({}); setError(''); };

  // Optimistic: validate locally, close immediately; the store applies it and rolls back if the server refuses.
  const submit = () => {
    for (const f of textFields) {
      const v = (values[f.key] ?? '').trim();
      if (f.required && !v) { setError(`${f.label} is required.`); return; }
      const bad = v && f.validate?.(v);
      if (bad) { setError(bad); return; }
    }
    onSave(values, files);
    onClose();
  };

  return (
    <Modal title={title} onClose={onClose} onSubmit={submit}>
      {fields.map(f => {
        if (f.type === 'image') {
          const file = files[f.key];
          return (
            <ImagePicker key={f.key} label={f.label} hint={f.hint}
              current={f.current ? (initial[f.current] as string | null) : null}
              file={file instanceof File ? file : null} removed={file === 'remove'}
              onPick={picked => setFiles(prev => { const { [f.key]: _drop, ...rest } = prev; return picked ? { ...rest, [f.key]: picked } : rest; })}
              onRemove={() => setFiles(prev => ({ ...prev, [f.key]: 'remove' }))} />
          );
        }
        return (
          <Field key={f.key} label={f.label} required={f.required} hint={f.hint}>
            {f.type === 'select' ? (
              <select className={inputCls} value={values[f.key]} aria-required={f.required || undefined} onChange={e => change(f.key, e.target.value)}>
                {!f.required && <option value="">—</option>}
                {f.options?.map(o => <option key={o.value} value={o.value}>{o.label}</option>)}
              </select>
            ) : f.type === 'color' ? (
              <div className="flex items-center gap-3">
                <input type="color" aria-label={f.label} value={values[f.key] || '#000000'} onChange={e => change(f.key, e.target.value)}
                  className="h-11 sm:h-9 w-16 p-1 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] cursor-pointer" />
                <span className="text-[13px] text-[color:var(--muted)]">{values[f.key] ? values[f.key].toUpperCase() : 'Not set'}</span>
                {values[f.key] && !f.required && (
                  <button type="button" onClick={() => change(f.key, '')} className="text-[12px] min-h-[44px] sm:min-h-0 border-none bg-transparent cursor-pointer text-[color:var(--muted)] hover:text-[color:var(--text)] underline">Clear</button>
                )}
              </div>
            ) : f.type === 'textarea' ? (
              <textarea className={`${inputCls} h-auto py-2`} rows={3} value={values[f.key]} placeholder={f.placeholder} maxLength={f.maxLength}
                onChange={e => change(f.key, e.target.value)} />
            ) : (
              <input className={inputCls} type={f.type === 'date' ? 'date' : 'text'} value={values[f.key]} placeholder={f.placeholder}
                maxLength={f.maxLength} inputMode={f.inputMode} aria-required={f.required || undefined}
                onChange={e => change(f.key, e.target.value)} />
            )}
          </Field>
        );
      })}
      <ErrorLine msg={error} />
      <div className="flex items-center justify-between gap-2 pt-1">
        {dirty
          ? <button type="button" onClick={reset} className="text-[12px] min-h-[44px] sm:min-h-0 border-none bg-transparent cursor-pointer text-[color:var(--muted)] hover:text-[color:var(--text)] underline">Reset to saved</button>
          : <span />}
        <div className="flex gap-2">
          <Btn variant="ghost" className={touchBtn} onClick={onClose}>Cancel</Btn>
          <Btn type="submit" className={touchBtn}>{submitLabel}</Btn>
        </div>
      </div>
    </Modal>
  );
}

/* ─── Delete ─────────────────────────────────────────────────── */
export function DeleteModal({ kind, name, blocked, onConfirm, onClose }: {
  kind: 'club' | 'league'; name: string; blocked?: string; onConfirm: () => void; onClose: () => void;
}) {
  return (
    <Modal title={`Delete ${kind}`} onClose={onClose}>
      <p className="text-[13px] text-[color:var(--text)] m-0">
        {blocked ?? <>Delete <strong>{name}</strong>? This can’t be undone and may affect matches that use this {kind}.</>}
      </p>
      {/* Cancel is first + focused by default: the safe choice for a destructive dialog. */}
      <Footer group>
        <Btn variant="ghost" className={touchBtn} onClick={onClose}>{blocked ? 'Close' : 'Cancel'}</Btn>
        {!blocked && <Btn variant="danger" className={touchBtn} onClick={() => { onConfirm(); onClose(); }}>Delete {kind}</Btn>}
      </Footer>
    </Modal>
  );
}

/* ─── Transfer ownership ─────────────────────────────────────── */
// Ownership is `author_id`; the search endpoint returns broadcasters only, and the backend rechecks.
type TransferDraft = { query: string; picked: BroadcasterOption | null };

export function TransferModal({ kind, name, draftKey, error, onTransfer, onClose }: {
  kind: 'club' | 'league'; name: string; draftKey: string; error?: string;
  onTransfer: (newOwner: BroadcasterOption) => void; onClose: () => void;
}) {
  const [draft] = useState(() => getDraft<TransferDraft>(draftKey));
  const [query, setQueryState] = useState(draft?.query ?? '');
  const [picked, setPickedState] = useState<BroadcasterOption | null>(draft?.picked ?? null);
  const [results, setResults] = useState<BroadcasterOption[]>([]);
  const [active, setActive] = useState(-1);
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState('');
  const listId = useId();

  const setQuery = (q: string) => { setQueryState(q); setActive(-1); setDraft(draftKey, { query: q, picked: null }); };
  const pick = (u: BroadcasterOption | null) => { setPickedState(u); setActive(-1); setDraft(draftKey, { query: u ? '' : query, picked: u }); };

  useEffect(() => {
    const q = query.trim();
    if (picked || q.length < 2) { setResults([]); setSearching(false); setSearchError(''); return; }
    let cancelled = false;
    setSearching(true); setSearchError('');
    const t = setTimeout(() => {
      searchBroadcastersCached(q)
        .then(r => { if (!cancelled) setResults(r); })
        .catch(() => { if (!cancelled) { setResults([]); setSearchError('Search failed. Check your connection and try again.'); } })
        .finally(() => { if (!cancelled) setSearching(false); });
    }, 300);
    return () => { cancelled = true; clearTimeout(t); };
  }, [query, picked]);

  const submit = () => { if (picked) { onTransfer(picked); onClose(); } };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!results.length || picked) return;
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(i => (i + 1) % results.length); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActive(i => (i <= 0 ? results.length - 1 : i - 1)); }
    else if (e.key === 'Enter' && active >= 0) { e.preventDefault(); e.stopPropagation(); pick(results[active]); }
  };

  const noMatches = !picked && !searching && !searchError && query.trim().length >= 2 && results.length === 0;

  return (
    <Modal title={`Transfer ${kind} ownership`} onClose={onClose} onSubmit={submit}>
      <p className="text-[13px] text-[color:var(--muted)] m-0">
        <strong className="text-[color:var(--text)]">{name}</strong> will move to another broadcaster
        and disappear from your list. Only they can transfer it back.
      </p>

      <Field label="New owner" hint="search broadcasters by name or email">
        {picked ? (
          <div className="flex items-center justify-between gap-2 h-11 sm:h-9 px-3 rounded-lg border border-green-500/40 bg-green-500/10 text-[13px] text-[color:var(--text)]">
            <span className="truncate">{picked.name} <span className="text-[color:var(--muted)]">· {picked.email}</span></span>
            <button type="button" onClick={() => { pick(null); setQuery(''); }} aria-label="Choose a different broadcaster"
              className="w-8 h-8 grid place-items-center border-none bg-transparent cursor-pointer text-[color:var(--muted)] hover:text-[color:var(--text)]">
              <Icon name="close" size={13} />
            </button>
          </div>
        ) : (
          <input className={inputCls} value={query} placeholder="Type at least 2 characters"
            role="combobox" aria-expanded={results.length > 0} aria-controls={listId} aria-autocomplete="list"
            aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
            autoComplete="off" onKeyDown={onKeyDown} onChange={e => setQuery(e.target.value)} />
        )}
      </Field>

      <div aria-live="polite" className="text-[12px] text-[color:var(--muted)] min-h-[1em]">
        {searching ? 'Searching…' : noMatches ? `No broadcasters match “${query.trim()}”.` : ''}
      </div>
      <ErrorLine msg={searchError || error || ''} />

      {!picked && results.length > 0 && (
        <ul id={listId} role="listbox" className="flex flex-col gap-1 max-h-48 overflow-y-auto m-0 p-0 list-none">
          {results.map((u, i) => (
            <li key={u.id} id={`${listId}-${i}`} role="option" aria-selected={i === active}
              onMouseDown={e => e.preventDefault()} onClick={() => pick(u)}
              className={`px-3 min-h-[44px] sm:min-h-0 py-2 flex items-center rounded-lg border text-[13px] text-[color:var(--text)] cursor-pointer ${i === active ? 'border-green-500/50 bg-green-500/10' : 'border-[color:var(--border)] bg-[color:var(--surface2)] hover:border-green-500/40'}`}>
              <span className="truncate">{u.name} <span className="text-[color:var(--muted)]">· {u.email}</span></span>
            </li>
          ))}
        </ul>
      )}

      <Footer>
        <Btn variant="ghost" className={touchBtn} onClick={onClose}>Cancel</Btn>
        <Btn type="submit" className={touchBtn} disabled={!picked}>
          {picked ? `Transfer to ${picked.name.split(' ')[0]}` : 'Transfer'}
        </Btn>
      </Footer>
      {!picked && <div className="text-[12px] text-[color:var(--muted)] text-right -mt-1">Choose a broadcaster to continue.</div>}
    </Modal>
  );
}

/* ─── Add player / manager ───────────────────────────────────── */
const DEFAULT_POSITION = 'CM';
type MemberDraft = {
  name: string; position: string; jersey: string; age: string; nationality: string; phone: string;
  nick_name: string; role: string; market_value: string;
};

export function AddMemberModal({ clubName, initialRole, draftKey, error: initialError, onAdd, onClose }: {
  clubName: string; initialRole: 'player' | 'manager'; draftKey: string; error?: string;
  onAdd: (role: 'player' | 'manager', payload: Record<string, unknown>, files: { profile_image?: File }) => void; onClose: () => void;
}) {
  const [role, setRole] = useState<'player' | 'manager'>(initialRole);
  const [photo, setPhoto] = useState<File | null>(null);
  const [f, setF] = useState<MemberDraft>(() =>
    getDraft<MemberDraft>(draftKey) ?? { name: '', position: DEFAULT_POSITION, jersey: '', age: '', nationality: '', phone: '', nick_name: '', role: '', market_value: '' });
  const [error, setError] = useState(initialError ?? '');

  const set = (key: keyof MemberDraft, v: string) =>
    setF(prev => { const next = { ...prev, [key]: v }; setDraft(draftKey, next); return next; });

  const submit = () => {
    if (!f.name.trim()) { setError('Enter a name.'); return; }
    if (role === 'player' && f.jersey && !/^\d{1,3}$/.test(f.jersey)) { setError('Jersey number must be 0–999.'); return; }
    setError('');
    const payload: Record<string, unknown> = { name: f.name.trim() };
    if (f.nationality.trim()) payload.nationality = f.nationality.trim();
    if (f.role.trim())        payload.role = f.role.trim();
    if (role === 'player') {
      // Every column of the players table that a person can fill in.
      payload.position = normalisePosition(f.position) || f.position;
      if (f.jersey) payload.jersey_number = Number(f.jersey);
      if (f.age) payload.age = Number(f.age);
      if (f.nick_name.trim()) payload.nick_name = f.nick_name.trim();
      if (f.market_value) payload.market_value = Number(f.market_value);
    } else if (f.phone.trim()) {
      payload.phone = f.phone.trim();
    }
    onAdd(role, payload, photo ? { profile_image: photo } : {});
    onClose();
  };

  return (
    <Modal title={`Add to ${clubName}`} onClose={onClose} onSubmit={submit}>
      <div role="radiogroup" aria-label="Role" className="flex gap-1 p-1 bg-[color:var(--surface2)] rounded-xl">
        {(['player', 'manager'] as const).map(r => (
          <button type="button" key={r} role="radio" aria-checked={role === r} onClick={() => setRole(r)}
            className={`flex-1 h-10 sm:h-8 rounded-lg text-[13px] sm:text-[12px] font-medium cursor-pointer border-none capitalize ${role === r ? 'bg-[color:var(--surface)] text-[color:var(--text)] shadow-sm' : 'bg-transparent text-[color:var(--muted)]'}`}>
            {r}
          </button>
        ))}
      </div>
      <Field label="Full name" required>
        <input className={inputCls} value={f.name} aria-required onChange={e => set('name', e.target.value)} />
      </Field>
      {role === 'player' && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Position">
            <PositionSelect className={inputCls} value={f.position} onChange={v => set('position', v)} />
          </Field>
          <Field label="Jersey no.">
            <input className={inputCls} inputMode="numeric" maxLength={3} value={f.jersey} onChange={e => set('jersey', e.target.value.replace(/\D/g, ''))} />
          </Field>
        </div>
      )}
      <div className="grid grid-cols-2 gap-3">
        {role === 'player'
          ? <Field label="Age"><input className={inputCls} inputMode="numeric" maxLength={2} value={f.age} onChange={e => set('age', e.target.value.replace(/\D/g, ''))} /></Field>
          : <Field label="Phone"><input className={inputCls} inputMode="tel" value={f.phone} onChange={e => set('phone', e.target.value)} /></Field>}
        <Field label="Nationality"><input className={inputCls} value={f.nationality} onChange={e => set('nationality', e.target.value)} /></Field>
      </div>
      {role === 'player' && (
        <div className="grid grid-cols-2 gap-3">
          <Field label="Nickname" hint="max 20"><input className={inputCls} maxLength={20} value={f.nick_name} onChange={e => set('nick_name', e.target.value)} /></Field>
          <Field label="Market value" hint="KES"><input className={inputCls} inputMode="numeric" value={f.market_value} onChange={e => set('market_value', e.target.value.replace(/\D/g, ''))} /></Field>
        </div>
      )}
      <Field label={role === 'player' ? 'Squad role' : 'Role'} hint={role === 'player' ? 'e.g. captain' : 'e.g. head coach'}>
        <input className={inputCls} value={f.role} onChange={e => set('role', e.target.value)} />
      </Field>
      <ImagePicker label="Photo" shape="round" hint="Optional · JPG, PNG, WebP or GIF up to 5 MB" file={photo} onPick={setPhoto} />
      <ErrorLine msg={error} />
      <Footer>
        <Btn variant="ghost" className={touchBtn} onClick={onClose}>Cancel</Btn>
        <Btn type="submit" className={touchBtn}>Add {role}</Btn>
      </Footer>
    </Modal>
  );
}
