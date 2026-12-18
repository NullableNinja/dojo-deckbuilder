# Decisions: mobile/preview-below-header

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| Mobile-41 | The lifted card's preview ("You 23 → 23 HP") shares a row with its "‹ 1 of 7 ›" pager | Standing above the pager it climbed over the turn pill ("Your reaction") at 360×800 and 390×844 (top 41–43px vs the bar's 77). Shrinking the card instead also fixed it but dropped the card to its compact face, losing the rules text; sharing the row saves ~45px with nothing lost. |
| Mobile-42 | "Bloc…" (a clipped guard chip in the design study's mat shots) closed as not reproducible as a defect on current main | Checked at 360/390/412 in both themes with forced guard states: the table mat's chips and the dock's labels read whole. On the phone strip, effect chips shorten by design since W1-01 (Mobile-32), with every effect whole in the Stats sheet one tap away. |
