# Decisions: fix/silent-unreadable-saves (bug hunt, lane L13)

Folded into docs/owner-decisions.md by the lead at the end of the push. Details: docs/qa/bug-hunt-2026-12.md.

| ID | Decision | Why |
| --- | --- | --- |
| BH-US-1 | A stored text this build can't read is kept aside before any write replaces it: one internal record (`paper-fu-unreadable-v1`, never synced or exported, the player's), the newest copy per record | A save written by a newer build, or cut short, used to vanish on the next write. Kept on the device, a later build or support can still recover it, at no cost to the record in use. |
| BH-US-2 | The guard lives in `defineRecord`'s write, so every record built on it is covered. The stores with their own writers (the Saga, the Ladder, the duel slot, postcard duels, redos, finished bouts) call the same `guardUnreadable` | One rule, one place for the shared door; the hand-written stores get the same call rather than their own copy. |
| BH-US-3 | One "Kept aside" toast lists what couldn't be read, then stays quiet until the next time | The player is told without a modal; it sits in the same lane as "Not saved". |
| BH-US-4 | Empty texts (`null`, `""`, `{}`, `[]`) are not kept | They hold no progress, and keeping them would raise false notices. |
| BH-US-5 | A save from other rules opens the mat's can't-be-read notice (kept, with Remove) instead of being deleted | The owner's rule after #296: nothing is deleted without the player asking. |
| BH-US-6 | A save file whose career can't be read is refused whole | Loading the rest without the career looked like a load that worked. |
| BH-US-7 | Findings 7, 11 and 18 are left as they are | 7 retires an old-plan run by design and keeps the bests. 11 can't be reached from a save since #296. 18 is already told by the replay view. |
