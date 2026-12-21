# Decisions: screens/m2-dock-words (M2 of the phone re-score, W1-28: the mat dock speaks the phase tabs' words)

Folded into docs/owner-decisions.md by the lead at the end of the push.

| ID | Decision | Why |
| --- | --- | --- |
| SN-95 | The mat's turn buttons say what the player is about to do, in the phase tabs' words (Prep · Attack · Upgrade): "Start attacking →" leaves Initiate, "Done · Upgrade →" leaves Yell, "End turn" finishes Ascend. The same words appear on the tablet/desktop dock (`dockButtons()`), the phone dock, the phone Ascend desk ("End turn", or "End turn without promoting") and the table Ascend desk. The coach line names the button it points at ("Nothing to equip · Start attacking →"). Nothing auto-advances: an empty phase still waits for a press. | W1-28: a new player read "To Yell →" as a rules term they had to look up. The phase tabs already say Prep, Attack and Upgrade, so the button now uses those words. |
| SN-96 | The rules terms stay where rules are taught: the phase help (`PHASE_HELP` in app/mat/phone-mat.tsx), the Rules page and the Field Manual still name Initiate, Yell, Ascend and Hide. The phone "End turn" button's accessible name says where it goes ("End turn. Move to Hide and end your turn."). | One word per action on the button; the rules vocabulary is not lost to players who read it. |
| SN-97 | Both Orientation tours (content/tours/first-match.json, first-match-second-printing.json), the first-turn drill and the Story Mode measure (`matPhaseButton`) say the new words. tests/mat/dock-words-w1-28.test.mjs holds the three labels, the absence of the old ones in the dock, the kept phase help, the tours and the drill. | A tour that says "press To Yell" over a button that reads "Start attacking" breaks the first match. The Story lane was told about the tour change. |

## Questions for the owner

None. The words come from the re-score plan (M2).
