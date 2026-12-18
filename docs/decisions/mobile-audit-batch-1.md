# Decisions: mobile/audit-batch-1

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| Mobile-18 | Today's lone "Night Shift schedule and saved runs" link is a 44px inline-flex target | Measured 252×19 (ChatGPT audit). It is the only thing in its note, so the inline-text exception does not apply. |
| Mobile-19 | Learn's Training preferences span the panel; Learn's link lists are one row of equal cells from 700px | The shortcuts were three left-aligned slabs of different widths on phones, and both lists split 2 + 1 at 740–820px. |
| Mobile-20 | The friendly's start button reads "Start duel", as Quick Duel's does | "Start the friendly →" needs 262px at 24px display type; the button has 237px at 320 and 277px at 360, so it broke onto two lines. Same words as the Play page's primary; no smaller type. |
| Mobile-21 | On phones the Field Manual's Terms fold by topic, the first open | 3.12 screens at 360px against reference's 2.5 budget (Bugs lane); now 2.04. Tablet and desktop keep every topic open. |
| Mobile-22 | Inline glossary words (term-word, gloss-term) keep their pseudo-element hit areas; no change | Hit-tested at 1280: 46–53px tall with the ::after extension, so ChatGPT's 39×18 measurements were the visible box only. |
| Mobile-23 | Kata mat fixes deferred to a mat-layout pass | Both Kata issues ("Problems" clipped, "You go first" over the commentary) come from the arena being ~60–105px tall on the Kata mat; moving the goal actions or the commentary either clipped the arena to nothing or hid the line. Needs a vertical-budget redesign, not a patch. |
