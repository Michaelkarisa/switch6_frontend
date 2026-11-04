import type { Paginated } from './api';

/** Immutable edits to a cached paginated list, for optimistic updates. */
export const withoutItem = <T extends { id: string }>(p: Paginated<T>, id: string): Paginated<T> => ({
  ...p,
  data: p.data.filter(i => i.id !== id),
  meta: p.meta ? { ...p.meta, total: Math.max(0, (p.meta.total ?? p.data.length) - 1) } : p.meta,
});

export const mapItem = <T extends { id: string }>(p: Paginated<T>, id: string, fn: (item: T) => T): Paginated<T> => ({
  ...p,
  data: p.data.map(i => (i.id === id ? fn(i) : i)),
});

export const paramsOf = (o: Record<string, string | number | undefined | null>) => {
  const out: Record<string, string> = {};
  Object.entries(o).forEach(([k, v]) => { if (v !== undefined && v !== null && v !== '') out[k] = String(v); });
  return out;
};
