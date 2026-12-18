# Decisions: bosses-v3/engine

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push. IDs are left for the lead to assign.

| ID | Decision | Why |
| --- | --- | --- |
| — | A revision 3 fight takes its encounters from the setup (`bossEncounters`, one per planned stage) and records them; the engine draws no Profiles. | The app picks the ladder with the seeded RNG (Boss Blitz roster, Case, the week's agenda), and replays rebuild the exact fight from the setup. |
| — | A Flustered turn ticks no deadline; the phase's turn script still moves on. | The Boss is not acting, so its clock should not run, and skipping a script turn keeps the plan order predictable. |
| — | A card's Composure crack (`crackBossComposure`) is not an answer: it removes pips but does not count in the result's `answers`. | `answers` measures reading the memo; cards that crack directly are a separate, optional boost. |
| — | One wind-up at a time; a second wind-up step while one is pending is planned as a plain strike. | One interrupt meter on the phone header, never two. |
| — | A Block answer needs a played Defense card and zero damage from that strike. | Matches the doc's "a Defense card play that leaves zero actual HP loss"; Armor or DEF alone soaking a strike is not reading the memo. |
| — | `replayGame` now passes `bossRevision` and `bossEncounters` from the setup. | Bug fix: a revision 2 match replayed on the original rules (the new test failed before the fix). |
