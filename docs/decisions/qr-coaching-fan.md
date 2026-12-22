# Decisions: Quarterly Review coaching fan (lane L15, x-factor proposal 12)

Folded into docs/owner-decisions.md by the lead. IDs are left for the lead to assign.

Presentation only. The rules, engine, rewards and randomness are unchanged: a pick is still one `coach(review, planId)`
control entry (app/today/quarterly-coaching.ts), and the pauses still come from `content/quarterly-review.json`
`coaching` (opening "by-the-book", first at round 3, every 2 rounds, at most 4 calls).

| ID | Decision | Why |
| --- | --- | --- |
| — | The break shows **3** cards, not 4. | Content has 3 plans (By the book, All-out offense, Cover up). The brief's "4 calls" is `coaching.calls`: the number of breaks (rounds 3, 5, 7 and 9), not the number of plans. A fourth plan would be a rules change (a new `coachedPolicy` habit set), so it is an owner decision, not presentation. |
| — | The cards keep content order, and the plan in force carries a "Current plan" tag, a brass edge and focus. The old "Keep current plan" first button is gone. | One card per plan reads as a hand of choices; moving the current plan to the front changed the cards' order at every call. Picking the current card keeps the plan, as "Keep" did. |
| — | The fan reuses the mat's classic fan arc (`fanSlots` in app/mat/hand-layouts.ts) for each card's tilt and drop; the cards sit side by side, not overlapped. | No new primitive. Overlap would hide each card's call; three cards fit side by side at 360px. |
| — | On a portrait phone the three cards stay in one row at the foot of the reel, and the fight picture gives up its height while the call is open (the existing short-phone rule, now also for any portrait phone up to 720px). | Thumb reach: at 360x800 the meter, all three cards and Take over are on screen without scrolling inside the pop-up. |
| — | Keyboard and screen reader: the cards are plain buttons in a labelled list ("Pick a plan for the next 2 rounds"), each named by its plan, its tag and its call. Focus goes to the current plan's card when the break opens and, when it closes, back to where it was, else to Skip, else the reel's first control. Escape is unchanged (it pauses and saves the review). | Buttons, not a radiogroup: a pick acts at once, it does not select-then-confirm. |
| — | Reduced motion: no fan-up animation (system setting or the in-app motion setting); the cards are simply there, still tilted. | AGENTS.md: honour reduced motion. |
| — | The damage meter runs from 0 to the table's top milestone with a notch per milestone, drawn ahead of time: reached ones in ink, the next one in ember and taller, the rest muted, numbers under each. The words above say "Next milestone: 60 damage" (or "All weekly milestones reached"); the bar's name says "…: 45 of 120 damage". The notches are hidden from screen readers; the page's "All damage milestones" list still names each. | Proposal 12: each notch on the bar ahead of time. |
| — | The notches always come from the table the attempt is paid on: `attemptMilestones(edition, record.active)` (app/today/quarterly-raid.ts, the #304 rule), so today's 20/40/60/90/120 or V3's 52/65/95/100/130. On the page, a notch counts as reached when the week's best passed it or its milestone was paid; at a break, when this attempt's damage passed it. | Never hard-coded; the same rule "Next milestone" already uses. |
| — | The meter appears twice: on the page (the week's best) and at each break (this attempt). | The brief: you pick, and the meter moves toward the next notch. |
| — | `QuarterlyVerdict` and the review's filing (`fileResult`, `savedReport`, `RewardGap`) move to app/today/quarterly-verdict.tsx, with their rules in quarterly-verdict.css. | The mat's result imported the whole review page for its verdict, so every new rule on the page landed in the mat's CSS (the build refused +0.2 KB). Now the mat loads only the verdict: Mat after Start drops from 294.6 to 277.7 KB JS and 82.0 to 76.3 KB CSS (gzip). The baseline is not re-recorded here. |

| — | The `.qr-verdict` box rules move from quarterly-review.css to quarterly-verdict.css, imported by every component that draws the box: the review report (through quarterly-verdict.tsx), the Fundamentals exam verdict and the Classic Story chapter verdict. The rules stay unlayered. | Lead review: cutting the mat's import of the review page dropped the box from the exam and chapter verdicts. Unlayered, the rule wins over the result sheet's layered `.mr-verdict > section` (quiet lines), exactly as on main. Note for the lead: on main the box only showed because the review page's unlayered sheet rode into the mat, and the result sheet's own rule asks for quiet lines there. If quiet lines are the intent, drop the import instead. That's a design call, so main's look is kept here. |
| — | The current plan takes focus a frame after the break opens, after the reel's modal has opened. After a pick, focus goes back to where it was only if that is inside the reel; otherwise it goes to Skip, then the reel's first control. | Lead review: on a resumed break the call mounts with the reel, whose modal then took focus (the ✕); after a pick focus fell to the inert page behind it, then `<body>`. |
| — | A notch number closer than 10% of the bar to the previous number on the top row hangs on a second row, its notch drawn down to it as a leader. Every notch keeps its mark. | Lead review: on the V3 table 95 and 100 printed as "95100" at 360. 10% is a 3-digit number (about 20px) plus 4px on the narrowest bar (240px). Today's table stays on one row. |
| — | On a portrait phone up to 420px wide, the break's fight picture is smaller (56–88px), the call is tighter and Take over sits beside its words. | Lead review nit: at 360x800 Take over was cut off at the pop-up's bottom. It now fits without scrolling. |

## Not decided here

- A fourth plan, or a call at each new V3 agenda item: rules changes, for the owner.
- Locking in the smaller mat budget (`check-bundle-budget.mjs --update-mat`): left to the lead, so lanes merging at the
  same time don't fight over the record.
