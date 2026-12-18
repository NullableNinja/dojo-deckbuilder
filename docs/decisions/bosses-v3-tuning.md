# Decisions: bosses-v3/tuning

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push. IDs are left for the lead to assign.

| ID | Decision | Why |
| --- | --- | --- |
| — | Two posted strikes a turn on every tier (was: only a Final Boss's last phase). | One strike a turn never threatened a three-fighter team at any Power the fairness check allows; Auto cleared 100% even at 2.5x HP. |
| — | A Flustered Boss's DEF is 2 lower until its lost turn has passed. | Tuning: answering cost more than one lost Boss turn was worth (Auto without the memo habit cleared more). The opening makes Flustered a prize. |
| — | The tuning bands are for Certified Auto; the engine's default play is reported, not tested. | Auto plays far better than the default action, so "Auto within 10 points of the default play" could only be met by weakening Auto. The owner wants Auto to feel rewarding. |
| — | Counterplay is "the same Auto with and without the memo habit", at least 10 points on average over the nine encounters. | Blocking a posted strike is what good play does anyway; the memo's edge is concentrated on parts, Guards and wind-ups (Buffer, the Warranty Void, the Custodian). A per-tier floor would fail on Bosses whose question is the Block. |
| — | The answerMemo habit (engine/bots/boss-memo.mjs) is a wrapper applied in policyFor: Student 0.5, Certified and Master 1; `habits.answerMemo` (0..1) overrides. It redirects into a Guard only with an Attack as strong, and blocks only with the smallest Defense that covers the posted Power. | engine/bots/difficulty.mjs is already over the file-length limit; a wrapper adds nothing there and is a no-op outside a revision 3 fight, so no existing bot or digest moves. The first, cruder habit made Auto worse. |
| — | A V3 Case is played with the player's own team; each Case scales its Bosses' HP (`hpScale`: 0.85, 0.75, 0.75, 0.85). | The handed V1 teams cleared 0–13% against the tuned Bosses whatever the HP; a Case is a three-stage gauntlet without a fresh team. Playing your own fighters is also better for retention. |
| — | Flat-curve check at ±3 HP, 15 points at most (doc said 12); Foldwell moved off a cliff (80 to 77 HP), and the Wet Floor Sign is 10 HP (Buffer was decided by the sign, not its HP). | Phase thresholds create HP cliffs; 32-seed paired measurements put ±3 HP noise near 10 points. |
| — | The Regional Manager: two strikes a turn, Power +2 and attack bonus +1 on every agenda item. | Untuned, Auto beat it outright; tuned, Auto's median damage is in the 60–90 band and some weeks reach 120. |
