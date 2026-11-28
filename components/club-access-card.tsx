'use client';

import { useState } from 'react';
import { Btn, SectionCard } from '@/components/ui';
import { setClubEditPolicy, type BroadcasterOption } from '@/lib/api';
import { searchBroadcastersCached } from '@/lib/queries';

type Policy = 'owner' | 'selected' | 'any';
const OPTIONS: { value: Policy; title: string; hint: string }[] = [
  { value: 'owner',    title: 'Only me',                  hint: 'Nobody else can change this club or its players.' },
  { value: 'selected', title: 'Me and chosen broadcasters', hint: 'Pick the broadcasters who may edit missing or wrong data.' },
  { value: 'any',      title: 'Any broadcaster',          hint: 'Any broadcaster who uses this club in a match can fix its data.' },
];

/** Owner-only control: who may modify this club's details, squad and player data. */
export function ClubAccessCard({ clubId, policy, editors, onSaved }: {
  clubId: string; policy: Policy; editors: { id: string; name: string; email: string }[]; onSaved: () => void;
}) {
  const [value, setValue] = useState<Policy>(policy);
  const [chosen, setChosen] = useState(editors);
  const [q, setQ] = useState('');
  const [results, setResults] = useState<BroadcasterOption[]>([]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const search = async (text: string) => {
    setQ(text);
    if (text.trim().length < 2) { setResults([]); return; }
    try { setResults((await searchBroadcastersCached(text)).filter(r => !chosen.some(c => c.id === r.id))); } catch { setResults([]); }
  };

  const save = async () => {
    setSaving(true); setMsg(null);
    try {
      await setClubEditPolicy(clubId, value, value === 'selected' ? chosen.map(c => c.id) : []);
      setMsg({ ok: true, text: 'Saved.' });
      onSaved();
    } catch (e: any) { setMsg({ ok: false, text: e?.message || 'Could not save.' }); }
    finally { setSaving(false); }
  };

  const dirty = value !== policy || (value === 'selected' && chosen.map(c => c.id).sort().join() !== editors.map(c => c.id).sort().join());

  return (
    <SectionCard title="Who can edit this club?" subtitle="You own this club, so you decide.">
      <div className="p-4 flex flex-col gap-3">
        <div role="radiogroup" aria-label="Edit permission" className="flex flex-col gap-2">
          {OPTIONS.map(o => (
            <label key={o.value} className={`flex items-start gap-3 rounded-xl border-2 p-3 cursor-pointer ${value === o.value ? 'border-[color:var(--green)] bg-green-500/[0.07]' : 'border-[color:var(--border)]'}`}>
              <input type="radio" name="edit-policy" className="mt-1 accent-[color:var(--green)]" checked={value === o.value} onChange={() => setValue(o.value)} />
              <span><span className="block text-[14px] font-semibold text-[color:var(--text)]">{o.title}</span><span className="block text-[12px] text-[color:var(--muted)]">{o.hint}</span></span>
            </label>
          ))}
        </div>

        {value === 'selected' && (
          <div className="flex flex-col gap-2">
            <input value={q} onChange={e => search(e.target.value)} placeholder="Search broadcasters by name or email" aria-label="Search broadcasters"
              className="h-11 w-full px-3 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface2)] text-[14px] text-[color:var(--text)] outline-none focus:border-green-500/50" />
            {results.length > 0 && (
              <ul className="m-0 p-0 list-none rounded-lg border border-[color:var(--border)] divide-y divide-[color:var(--border)]">
                {results.map(r => (
                  <li key={r.id}><button type="button" onClick={() => { setChosen(c => [...c, r]); setResults([]); setQ(''); }}
                    className="w-full text-left px-3 py-2.5 min-h-11 bg-transparent border-none cursor-pointer text-[13px] text-[color:var(--text)] hover:bg-[color:var(--surface2)]">{r.name} <span className="text-[color:var(--muted)]">· {r.email}</span></button></li>
                ))}
              </ul>
            )}
            <ul className="m-0 p-0 list-none flex flex-wrap gap-2">
              {chosen.length === 0 && <li className="text-[12px] text-[color:var(--muted)]">No one chosen yet.</li>}
              {chosen.map(c => (
                <li key={c.id} className="inline-flex items-center gap-1 rounded-full border border-[color:var(--border)] bg-[color:var(--surface2)] pl-3 text-[12px] text-[color:var(--text)]">
                  {c.name}
                  <button type="button" aria-label={`Remove ${c.name}`} onClick={() => setChosen(list => list.filter(x => x.id !== c.id))} className="w-8 h-8 grid place-items-center border-none bg-transparent cursor-pointer text-[color:var(--muted)] hover:text-[color:var(--red)]">×</button>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex items-center gap-3">
          <Btn className="!h-11 sm:!h-9" loading={saving} disabled={!dirty} onClick={save}>Save permission</Btn>
          {msg && <span role="status" className={`text-[13px] ${msg.ok ? 'text-[color:var(--green)]' : 'text-[color:var(--red)]'}`}>{msg.text}</span>}
        </div>
      </div>
    </SectionCard>
  );
}
