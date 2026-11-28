'use client';

import { useViewState, useOnChange } from './view-state';

/**
 * Client-side paging for lists the API returns whole. The page number is remembered across navigation
 * (so Back lands on the same page) and goes back to 1 only when `resetOn` changes (a filter, a search).
 */
export function usePaged<T>(items: T[], key: string, size = 10, resetOn: unknown[] = []) {
  const [page, setPage] = useViewState(`${key}:page`, 1);
  useOnChange(() => setPage(1), resetOn);
  const pages = Math.max(1, Math.ceil(items.length / size));
  const current = Math.min(page, pages);
  return {
    rows: items.slice((current - 1) * size, current * size),
    page: current, pages, total: items.length,
    prev: () => setPage(Math.max(1, current - 1)),
    next: () => setPage(Math.min(pages, current + 1)),
  };
}
export type Paged<T> = ReturnType<typeof usePaged<T>>;
