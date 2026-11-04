'use client';

import { createStore } from './store';

export interface ToastItem { id: number; kind: 'success' | 'error'; message: string }

export const toastStore = createStore<{ items: ToastItem[] }>({ items: [] });

let nextId = 1;
function push(kind: ToastItem['kind'], message: string) {
  const id = nextId++;
  toastStore.set(s => ({ items: [...s.items, { id, kind, message }] }));
  setTimeout(() => dismiss(id), kind === 'error' ? 6000 : 3500);
}
export const dismiss = (id: number) => toastStore.set(s => ({ items: s.items.filter(t => t.id !== id) }));

export const toast = {
  success: (m: string) => push('success', m),
  error:   (m: string) => push('error', m),
};
