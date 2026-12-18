# Decisions: mobile/kata-mat-budget

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| Mobile-24 | On the phone mat the Kata goal is one row: title and stars as a toggle, then Hint · Restart · Problems with whole labels at 12px; the objective opens under the toggle | Measured vertical budget: the always-open goal took 81–97px and left the arena 21px at 360×800 (a Quick Duel gets 111). Reference text the player reads once is what gives way first in portrait. The objective stays in the panel's accessible name and behind the toggle, so it is never lost (lead's guard). Desktop keeps the full panel. |
| Mobile-25 | "Assisted" moves from the Hint button to the opened goal ("A hint counts as an assisted solve.") on phones | A two-line button label cost the row its height; the warning still sits next to the goal and in the Hint button's accessible name. |
| Mobile-26 | On the Kata mat the quiet commentary starts in the left column beside the "goes first" note | The note (right column) covered the centred commentary on the short arena; side by side, both read. No new motion. |
| Mobile-27 | Sideways (740×360) Kata is left at arena 33px (was 4) for now | The right column (hand 199 + dock 119) already fills its 312px, so the goal cannot move there without covering the hand; the next step is compacting the fighter HUDs sideways, a mat-wide change for its own PR. |
