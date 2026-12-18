# Mobile W2-01: the sideways phone mat

| ID | Decision | Why |
| --- | --- | --- |
| Mobile-45 | Sideways (landscape, ≤520px tall) the phone mat is two stacks under the top bar: the field (briefing, rings, both strips, arena) and the side (hand, actions). Each sizes on its own. Upright the two wrappers are `display: contents`, so nothing upright moves (all 585 element boxes identical at 360, 390, 412, 820, 1440). | On one shared grid your strip had to be as tall as the action row beside it (up to 177px), squeezing the arena to 34–131px at 740x360. Now the arena gets 146–192px there (Free-for-All 112, behind its target ring). |
| Mobile-46 | Sideways, the hand's cards shrink to the hand's height (`fitCardWidth`, never below 72px, never larger than today). CSS marks the height-bound hand with `--pm-hand-fit: height`, and the fan reads it. | The upright card ran under the action row and over the top bar. A CSS flag keeps the "when" in the stylesheet and avoids measuring an upright hand that grows to fit its cards. |
| Mobile-47 | The sideways action row puts who moves and what on one line, drops the round (it's in the top bar), and drops the active fighter's status from the bench card (it's in their strip). The row has a 100px floor, or 148px with a bench. | The hand needs the height. The floor keeps the cards steady between turns, as W1-01 does upright. |
| Mobile-48 | The strips stay full-width rows sideways rather than corner chips over the arena. | With the split, the arena got its height back without covering the fighters. Corner chips would hide the arena under the HP bars. Lead's call on #242 (Dec 18): keep the rows. |

## Part 2: the sideways hand

| ID | Decision | Why |
| --- | --- | --- |
| Mobile-49 | Sideways, the side is two columns: the hand, standing the full height under the top bar, and an action column (clamp 164–210px) at the right edge. "Who moves and what" sits at the top of the action column, and the answers stack at its foot. The side takes 52% of the width (was 46%). | Under an action row the hand had ~145px, so its upright card was ~89px and the cards behind it ~60px (lead, #242 review). Standing the full height, the upright card is 127px in every mode at 667–915px wide, and the answers are under the right thumb. The arena keeps the heights #242 gave it. |
| Mobile-50 | In the action column each answer is as tall as its words (`flex: none`). This replaces W1-02's equal-width sideways rule, which no longer applies. | Stacked answers have the column's full width, so "Take the hit · 2 damage" and its HP line are never cut. |
| Mobile-51 | Sideways, Auto's bar fills the action column: the tape at the top; Take over, the speeds and Skip at the foot, with Skip on its own row. A lifted card's Read and To hand sit under it, and the card is capped by the screen height (`(100dvh - 200px) / 1.4`). | In a ~170px column the old side-by-side layout squeezed Take over to nothing and pushed Skip off-screen. Beside the card, To hand fell under the action column at 667px, and the pager rode over the top bar at 740×360. W2-14 (Sprites lane) moves Read and To hand into the dock later. |
