'use client';

import { useState } from 'react';
import { Icon } from '@/components/ui';

/**
 * A password field with ONE show/hide button that is always visible.
 * The browser's own reveal button (Edge, Safari) only appears while you are typing and would double up with this one,
 * so it is hidden (see .own-reveal in globals.css).
 */
export function PasswordInput({ value, onChange, className = '', autoComplete = 'current-password', id, placeholder, onKeyDown }: {
  value: string; onChange: (v: string) => void; className?: string; autoComplete?: string; id?: string; placeholder?: string;
  onKeyDown?: React.KeyboardEventHandler<HTMLInputElement>;
}) {
  const [shown, setShown] = useState(false);
  return (
    <div className="relative w-full">
      <input id={id} type={shown ? 'text' : 'password'} value={value} onChange={e => onChange(e.target.value)} onKeyDown={onKeyDown}
        autoComplete={autoComplete} placeholder={placeholder} className={`own-reveal pr-11 ${className}`} />
      <button type="button" onClick={() => setShown(s => !s)} aria-label={shown ? 'Hide password' : 'Show password'} aria-pressed={shown}
        className="tap absolute right-1.5 top-1/2 -translate-y-1/2 w-8 h-8 grid place-items-center rounded-md border-none bg-transparent cursor-pointer text-[color:var(--faint)] hover:text-[color:var(--text)]">
        <Icon name={shown ? 'eye-off' : 'eye'} size={16} />
      </button>
    </div>
  );
}
