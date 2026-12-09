# Action vocabulary

One word, one meaning, on every dashboard. Before adding a button, find its word here.

| Word | Means | Example |
|---|---|---|
| **Edit** | Change a record's details | Edit match, Edit plan |
| **Delete** | Delete a record. Restorable from the *Deleted* tab unless stated otherwise | Delete ad, Delete user, Delete admin |
| **Delete permanently** | Gone for good (only from the *Deleted* tab) | |
| **Restore** | Bring a deleted record back | |
| **Remove** | Take something out of a group without deleting it. Uses the ✕ icon, never the bin | Remove bid from basket, Remove from lineup |
| **Transfer** | Give ownership of a club, league or match to another broadcaster (**Transfer ownership**). For a player, *Transfer player* moves them to another club | |
| **Suspend** | Block an account for now; it can be lifted | Suspend admin, Suspend advertiser |
| **Flag** | Content admin marks a match for misconduct. It earns its broadcaster no ad revenue until the flag is cleared | Flag match, Clear flag |
| **Revoke** | Withdraw a permission or a subscription | Revoke leagues |
| **Cancel** | Close a dialog without doing anything, or stop something in progress (a subscription) | |
| **Pay** | Pay for something you are about to use. A match card's "Pay for this match" opens pay-per-match with that match chosen | Pay for this match |
| **Review & decide** | Open the full record before approving or rejecting | Advertisers |
| **Change** | Pick a different value in a picker | Change club |

Icons (same on every dashboard, see `ACTION_ICON` in `lib/actions.ts`)

| Action | Icon |
|---|---|
| Edit | pencil |
| Delete | bin |
| Restore | counter-clockwise arrow |
| Remove | ✕ |
| Transfer | opposing arrows |
| Suspend | pause |
| Revoke | ban |
| Flag | shield with an alert |
| View | eye |
| Replay | play |
| Pay | card |
| Add | plus in a circle |

Rules
- Do not add a second button that does what another one already does. Use the existing word.
- The bin icon means **Delete** only.
- Titles are sentence case: "Edit match", not "Edit Match".
