# Decisions: mobile/w1-04-mat-utilities

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| Mobile-39 | The table mat's tools live in one More menu (Market, Look up a rule or card, Fight log, Belt ledger, Sound, Back to phone mat, Leave the mat); the bar shows only More and Auto, in two equal cells | Design study W1-04: six pills spilled out of their column on a tablet over the phase word and the action pill, and on desktop the round sound chip floated beside the hand toggle. Market stays on the Ascend dock where it is used; Leave keeps its dialog. Every menu item is a 44px target. |
| Mobile-40 | An exchange's receipt ("Impact/Block certified") clears once its turn ends (a Hide is filed after it); the fight log keeps it | Last turn's receipt sat over the opponent's whole turn. Reading the game's own events (not component state) keeps it right after a reload, for Reversals and for every seat. In a replayed game, 6 of 30 receipt states were stale on main; all 6 clear, the 24 same-turn ones stay. |
