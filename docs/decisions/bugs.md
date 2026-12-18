# Decisions: bug hunt, economy (lane L13)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push. Details:
docs/qa/bug-hunt-2026-12.md, "Economy: nothing may mint".

| ID | Decision | Why |
| --- | --- | --- |
| BUG-1 | A move to a new level track keeps lifetime Merit (Merit + Merit only) exactly; the level is held by the floor; no back pay | Raising Merit to keep the share of the way minted Petty Cash (+9,400 at Level 14), and back pay re-paid levels already held. |
| BUG-2 | A career record with no track revision reads as the current track | Reading it as revision 1 re-levelled current careers on the first track's table (6,250 Merit at Level 10 became 25,870 at Level 18). Saves may break during the push, so pre-revision saves are not kept. |
| BUG-3 | Each milestone (level, quarter, series, bonus) books its rewards to its own ledger source; Level 1 stays the starter grant | A merge takes the larger total of each source, so a milestone two copies both claimed counts once, matching the union of the claimed lists. Cost: about 85 small ledger entries at Level 30 (record 1.4 KB to 6.9 KB, transfer code 659 to 1,050 characters). |
| BUG-4 | A merge takes Merit and Merit only together from the copy with the larger lifetime total | Separate maximums could exceed either copy; the level floor still keeps the higher level. |
| BUG-5 | The per-milestone ledger is career schema 4; a schema-3 career moves its milestone rewards once, as a move, never an addition | A pre-change build and a post-change build syncing one save would book a milestone twice; the schema guard stops the old build, and the move dedupes what it already booked (Codex review, the lead's ruling). |
| BUG-6 | The owner's live save is left as it is | The lead's ruling: saves can break, but the owner's progress is not destroyed unasked; he can start fresh from Settings. |
| BUG-7 | A record with no track revision stays without one into the engine, which marks every milestone it already holds as claimed, unpaid | The lead's review of #123: read as the current track, a revision 1 era save (no quarters) was paid every quarter its Merit passed. The same marking now serves the revision move (claimHeldMilestones). Ticket Stubs exchanged twice by a two-way merge is a logged follow-up, older than #123. |
