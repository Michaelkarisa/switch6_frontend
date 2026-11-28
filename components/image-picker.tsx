'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { ImagePlus, X } from 'lucide-react';

const MAX_MB = 5;
const TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];

/**
 * One way to give the app a picture: pick an image file, see it, remove it. Used for every logo and
 * profile photo, so nobody ever pastes a URL. The picked file is handed to the parent; nothing uploads
 * until the form is saved. Pass `current` to show the picture already saved; `onRemove` clears it.
 */
export function ImagePicker({ label, hint, current, file, onPick, onRemove, removed = false, shape = 'square', disabled }: {
  label: string;
  hint?: string;
  /** URL of the image already saved (if any). */
  current?: string | null;
  file: File | null;
  onPick: (file: File | null) => void;
  /** Called when the user clears a saved image. */
  onRemove?: () => void;
  /** True once the saved image has been marked for removal. */
  removed?: boolean;
  shape?: 'square' | 'round';
  disabled?: boolean;
}) {
  const id = useId();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const url = URL.createObjectURL(file);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const choose = (f: File | undefined) => {
    setError('');
    if (!f) return;
    if (!TYPES.includes(f.type)) return setError('Choose a JPG, PNG, WebP or GIF image.');
    if (f.size > MAX_MB * 1024 * 1024) return setError(`That image is ${(f.size / 1048576).toFixed(1)} MB. The limit is ${MAX_MB} MB.`);
    onPick(f);
  };

  const shown = preview ?? (removed ? null : current ?? null);
  const radius = shape === 'round' ? 'rounded-full' : 'rounded-xl';

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-[12px] font-medium text-[color:var(--text2)]">{label}</label>
      <div className="flex items-center gap-3">
        <div className={`w-16 h-16 shrink-0 ${radius} overflow-hidden border border-[color:var(--border)] bg-[color:var(--surface2)] grid place-items-center text-[color:var(--muted)]`}>
          {shown
            // eslint-disable-next-line @next/next/no-img-element
            ? <img src={shown} alt="" className="w-full h-full object-cover" />
            : <ImagePlus size={20} aria-hidden="true" />}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" disabled={disabled} onClick={() => input.current?.click()}
            className="h-11 sm:h-9 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface)] px-3 text-[13px] font-medium text-[color:var(--text)] cursor-pointer hover:bg-[color:var(--surface2)] disabled:opacity-60 focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--blue)]">
            {shown ? 'Change image' : 'Choose image'}
          </button>
          {(file || (current && !removed)) && (
            <button type="button" disabled={disabled} aria-label={`Remove ${label.toLowerCase()}`}
              onClick={() => { if (file) onPick(null); else onRemove?.(); if (input.current) input.current.value = ''; }}
              className="h-11 sm:h-9 inline-flex items-center gap-1 rounded-lg border-none bg-transparent px-2 text-[13px] text-[color:var(--muted)] cursor-pointer hover:text-[color:var(--red)]">
              <X size={14} aria-hidden="true" />Remove
            </button>
          )}
        </div>
        <input ref={input} id={id} type="file" hidden accept={TYPES.join(',')} disabled={disabled}
          onChange={e => { choose(e.target.files?.[0]); e.target.value = ''; }} />
      </div>
      {error ? <p role="alert" className="text-[12px] text-[color:var(--red)] m-0">{error}</p>
        : <p className="text-[12px] text-[color:var(--muted)] m-0">{hint ?? `JPG, PNG, WebP or GIF · up to ${MAX_MB} MB`}</p>}
    </div>
  );
}
