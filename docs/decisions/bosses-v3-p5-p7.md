# Bosses V3 review items P5 and P7: content and validators

| ID | Decision | Why |
|---|---|---|
| P5-1 | The validator rejects a turn after a wind-up that posts more than one strike or names the card the wind-up holds. | The landing wind-up is that turn's big hit; a second strike or a double-booked card made the worst case unfair and the plan unreadable. |
| P5-2 | Fairness reads each strike's riders (conditional Power, Piercing, Crumpled, Wet Floor) from the dealt card programs, never from names. | The old check counted the step's Power only, so a Boss Attack's own rider could K.O. a full-HP fighter unseen. |
| P5-3 | Fairness reserves the strongest Attack each strike can still take from the encounter's Arsenal; a strike with nothing to reserve never lands. | That is how the engine plays a turn; counting a card twice overstated, counting the step alone understated. |
| P5-4 | A status step aimed at the player counts toward the turn's later strikes (Crumpled +1 a stack, Wet Floor DEF −1). | Mandatory Fun now Crumples before it strikes; the check has to see the setup. |
| P5-5 | Each wind-up loop gains a third, lighter turn (one strike, or a Guard and one strike). | A two-turn loop made the wind-up land on top of a two-strike turn every cycle. |
| P5-5b | Foldwell pays for its lighter third turn with Power 3 on Reassignment's second strike and on Head of the Table's first. | The lighter loop lifted its Auto clear rate 59% → 66%, out of the Final band; this puts it back at 59% and keeps reading the memo worth +9 there (fair check passes). |
| P5-6 | Mandatory Fun opens with Crumpled 1 then one strike, and Restructuring keeps its two-strike shape. | The two agenda items read and played as the same item. |
| P7-1 | Roster summaries say what the encounter does, with the current numbers (Cinder Composure 4, the sign's 10 HP). | P6's balance knobs may change those numbers; the summary-vs-encounter test makes that PR update the text. |
| P7-2 | V3 Cases carry their own briefing, shown through `caseBriefing`, falling back to the V2 one. | Two V3 Cases face different Bosses than their V2 briefings described. |
| P7-3 | `v3ContentProblems(data)` checks every encounter and every agenda pool item (not one seed's draw) for validation, Arsenal and fairness, and `content:check` runs it. | A pool item only some weeks draw could otherwise ship broken. |
