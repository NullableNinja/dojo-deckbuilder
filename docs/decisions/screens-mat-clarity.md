# Decisions: screens/mat-clarity (new-player pass rows 15 and 4: turn labels and one name per phase)

Folded into docs/owner-decisions.md by the lead at the end of the push. Source: docs/qa/new-player-30min.md (#356).

| ID | Decision | Why |
| --- | --- | --- |
| SN-114 | A choice of yours on the opponent's turn (a Defense, a Reaction) is "Your answer" on the phone dock, not "Your move"; your own turn stays "Your move". | Row 15: "Your move" sat under "YOUR REACTION" on the opponent's turn. |
| SN-115 | The phone dock's line drops "· Manual". Auto's state is the AUTO button's own (it is pressed or not), so the dock no longer reads "Manual" under an AUTO button. | Row 15: "OPPONENT'S TURN · AUTO" over "· Manual" read as a contradiction. |
| SN-116 | Orientation's "Incoming!" step lights the dock's "Guard with High Guard" button too (it was dimmed by the spotlight, so it read as disabled), and its brief names that button: "Press Guard with High Guard, or Take the hit". | Row 15: the block button looked greyed out until a card was tapped. |
| SN-117 | On the Orientation result, a receipt row with a term ("+100 Merit") keeps 24px clear below it, so its 44px tap area no longer overlaps the Clearance Level term under it. Not measured in a browser: the result probe (scripts/probes/measure-result.mjs) fails on main ("no seed gave a any"); the Story lane is asked to recheck on Orientation Day. | Row 15: a tap on "Merit" opened Clearance Level, or nothing. |
| SN-118 | One name per phase on the mat: PREP, ATTACK, UPGRADE (the phase tabs' words) on the phone top bar, the desktop status panel and the clash seal. The rules term appears once, in the phase explainer ("Attack (Yell)") and in screen-reader labels; PHASE_HELP is unchanged. The Ascend desk is the Upgrade desk everywhere (button, desk eyebrow "Upgrade (Ascend)", close labels, both Orientation tours), and the Speed glossary reads "At the start of each round (Honor), the higher Speed goes first." Card text is untouched. | Row 4: one phase had three names (PREP/ATTACK/UPGRADE, Initiate/Yell/Ascend/Hide, "ASCEND DESK"). |

Rows 13 (jargon first-time explainers, scene rules in plain words) and 14 (reused names) follow in their own PR.
