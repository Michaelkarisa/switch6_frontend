'use client';
import { POSITION_OPTIONS, POS_GROUPS, POS_GROUP_LABELS, normalisePosition } from '@/lib/positions';

/**
 * The one position picker: club page "Add player", the player's edit form and anywhere else a player's
 * (club) position is chosen. A position saved in the older plain-word form (e.g. "Defender") is shown as
 * its nearest code and is saved as that code the next time the form is saved.
 */
export function PositionSelect({ value, onChange, className }: { value: string; onChange: (code: string) => void; className?: string }) {
  const current = normalisePosition(value) || value;
  const known = POSITION_OPTIONS.some(p => p.code === current);
  return (
    <select className={className} value={current} onChange={e => onChange(e.target.value)}>
      {!known && current && <option value={current}>{current}</option>}
      {POS_GROUPS.map(g => (
        <optgroup key={g} label={POS_GROUP_LABELS[g]}>
          {POSITION_OPTIONS.filter(p => p.group === g).map(p => (
            <option key={p.code} value={p.code}>{p.code} — {p.label}</option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
