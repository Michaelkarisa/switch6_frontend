/**
 * One icon per action, on every dashboard. See ACTIONS.md for what each action means.
 * Use ACTION_ICON[...] instead of picking an icon by hand, so the same action never looks different on two pages.
 */
export const ACTION_ICON = {
  edit: 'edit',
  delete: 'delete',          // the bin means Delete and nothing else
  restore: 'restore',
  remove: 'close',           // take out of a group
  transfer: 'transfer',      // opposing arrows: ownership moves (also a player moving club)
  suspend: 'pause',
  revoke: 'revoke',
  flag: 'flag',              // misconduct: the match earns no ad revenue
  view: 'eye',
  replay: 'play',
  pay: 'payment',
  refresh: 'refresh',
  add: 'add-circle',
} as const;

export type ActionName = keyof typeof ACTION_ICON;
