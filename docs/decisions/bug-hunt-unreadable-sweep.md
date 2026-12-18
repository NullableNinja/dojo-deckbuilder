# Decisions: fix/silent-unreadable-saves (bug hunt, lane L13)

Folded into docs/owner-decisions.md by the lead at the end of the push. Details: docs/qa/bug-hunt-2026-12.md. Part a+b;
part c (Story, Kata, save files) is its own PR. This is robustness, not migration: nothing reads a kept copy back.

| ID | Decision | Why |
| --- | --- | --- |
| BH-US-1 | A stored text this build can't read is kept aside before any write replaces it: one stash per record (`paper-fu-unreadable-v1.<record>`, internal, a prefix family), holding the latest unreadable text only | The lead's rule: one stash per key, overwritten, never accumulated. The manifest lists families by prefix, so the stash is named after its record under one prefix rather than with a suffix. |
| BH-US-2 | The stash is local only: never synced, never in the cloud save, a save file or a code. A text larger than the save path allows one record (`RECORD_MAX_CHARS`, shared with profile-bundle.ts) is not kept, and the notice says so | A damaged blob can't fill storage, and the kept copy never travels to another device. |
| BH-US-3 | The guard sits in `defineRecord`'s write, so every record built on it is covered. The stores with their own writers call the same `guardUnreadable`: the Saga, the Ladder, the duel slot, postcard duels, redos, finished bouts and the career's `writeRecord` | One rule. The career was not already safe: an unreadable career with no readable backup was replaced by a new one unseen. |
| BH-US-4 | One "Kept aside" toast per record, once per visit: "A saved X couldn't be read; it's been kept aside". The words live in `keptAsideWords`, and the labels are plain nouns with no ids | The lead's copy rule, and one place to change it. |
| BH-US-5 | Empty texts (`null`, `""`, `{}`, `[]`) are not kept | They hold no progress, and keeping them would raise false notices. |
| BH-US-6 | A slot holding anything counts as occupied (`duelSlotOccupied`), so starting a match or an event over it asks first | The lead's call for finding 3: an unreadable slot is never replaced unasked. |
| BH-US-7 | The mat says "can't be read" (MatchNotice) instead of deleting or bouncing: a save from other rules (kept, with Back and Remove), a result that can't be shown, and a dropped launch on Play (Back) | Nothing is deleted without the player asking. |
| BH-US-8 | Findings 7, 11 and 18 are left as they are | 7 retires an old-plan run by design and keeps the bests. 11 can't be reached from a save since #296. 18 is already told by the replay view. |
| BH-US-9 | Part c: a Story hand-back whose mat save no longer replays keeps it aside before rewatching. Fight or Take over on a run that can't be built closes it with the existing "Case reassigned" receipt. A chapter log that no longer replays keeps the Saga aside before restarting (`keepStoredAside`) | The Story board did nothing, or lost the hand-played part or the log, without a word. The existing receipt and the shared keep-aside say so. |
| BH-US-10 | Part c: a save file whose career can't be read is refused whole, with nothing written | Loading the rest without the career looked like a load that worked. |
| BH-US-11 | Finding 15 (an unknown Kata link opens the first problem) is deferred | The toast lane holds notes while a bout is on the mat, so a toast would show only after the puzzle. It needs an inline line on the Kata mat, which is a design touch for the mat lane. |
