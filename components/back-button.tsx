'use client';

import { useRouter } from 'next/navigation';
import { ArrowLeft } from 'lucide-react';

/**
 * The one "go back" control used on every page that is NOT reachable from the sidebar
 * (match details, create/edit match, lineup, ad wizard, club / player / league pages ...).
 * Same icon, same label, same position, same size everywhere, so nobody has to guess what it does.
 * On a phone it is the main way out of a deep page, so the tap target is at least 40px tall.
 *
 * It returns to the page the user actually came from; `fallback` is used when the page was opened
 * directly (a shared link, a refresh) and there is no history to return to.
 */
export function BackButton({ fallback = '/dashboard', label = 'Back', className = '' }: {
  fallback?: string;
  label?: string;
  className?: string;
}) {
  const router = useRouter();

  const goBack = () => {
    if (typeof window !== 'undefined' && window.history.length > 1) router.back();
    else router.push(fallback);
  };

  return (
    <button
      type="button"
      onClick={goBack}
      aria-label={`${label} to the previous page`}
      className={`inline-flex h-10 w-fit items-center gap-1.5 rounded-lg border border-[color:var(--border)] bg-[color:var(--surface)] px-3 text-[13px] font-medium text-[color:var(--text)] transition-colors hover:bg-[color:var(--surface2)] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--blue)] ${className}`}
    >
      <ArrowLeft size={16} strokeWidth={2} aria-hidden="true" />
      {label}
    </button>
  );
}
