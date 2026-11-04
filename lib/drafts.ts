// Unsaved modal form values, kept at module level so they survive closing a modal
// and navigating between pages. A draft is cleared only when its save succeeds.
const drafts = new Map<string, unknown>();

export const getDraft = <T,>(key: string) => drafts.get(key) as T | undefined;
export const setDraft = (key: string, value: unknown) => { drafts.set(key, value); };
export const clearDraft = (key: string) => { drafts.delete(key); };
export const clearAllDrafts = () => { drafts.clear(); };

export const draftKeys = {
  edit:     (type: 'club' | 'league', id: string) => `edit:${type}:${id}`,
  transfer: (type: 'club' | 'league', id: string) => `transfer:${type}:${id}`,
  member:   (clubId: string) => `member:${clubId}`,
};
