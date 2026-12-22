# Decisions: the coaching fan on the shared CardFan (refactor)

Folded into docs/owner-decisions.md by the lead. IDs are left for the lead to assign.

A refactor: nothing a player sees or does changes. The Quarterly Review's coaching fan (#370,
docs/decisions/qr-coaching-fan.md) drew the mat's fan arc with its own `.qr-fan` / `.qr-fan-slot` rules and its own
`fanSlots` call. The Ladder's boon fan (#381, docs/decisions/ladder-ask-on-boons.md) then added the shared `CardFan`
(app/mat/card-fan.tsx, card-fan.css), and that note asked whichever fan landed second to move the other onto it.

| ID | Decision | Why |
| --- | --- | --- |
| — | `CoachCall` (app/today/quarterly-coaching-fan.tsx) lays its plans out with `CardFan`: the fan owns the list, the slots, the arc (`--fan-r`, `--fan-drop`, `--fan-i`), the fan-up animation and its reduced-motion rule. The review draws each plan's button and owns what a pick does. `coachingFanCards` now only lists the plans and marks the current one; the arc is `CardFan`'s. | One way to lay out a fan. A fix to the arc, the stagger or reduced motion now reaches both fans. |
| — | `.qr-fan`, `.qr-fan-slot` and `@keyframes qr-fan-up` are gone from app/today/quarterly-review.css. Two caller rules stay, scoped to `.qr-call`: the fan drops `CardFan`'s own margin (the call's grid gap already spaces it, as `.qr-fan { margin: 0 }` did), and the slot holding the plan in force stays on top (`:has(.is-current)`, as before). | Pixel-identical: the margin and the raised current card were the only ways the two fans differed. Both are about the call's own layout and its own card state, so they belong to the caller, not to `CardFan`. |
| — | `CardFan` is unchanged. Its grid (`grid-auto-flow: column; grid-auto-columns: minmax(0, 1fr)`) gives three equal columns, as `repeat(3, minmax(0, 1fr))` did; its slots add `min-width: 0`, which a `minmax(0, …)` track already implies; the fan-up keyframes, timing (.32s, 60ms stagger) and reduced-motion guard are the same rules under another name. | Nothing needed adding, so the Ladder's fan is untouched. |
| — | `CardFan` also raises a slot while it holds focus (`:focus-within`). The plan fan now has that too. | The cards sit side by side with an 8px gap and never overlap, so the order they stack in draws no different pixel: the before/after shots and the focus probe match exactly. |
| — | Proof: a probe opened the coaching call (#review, Start the review, first break) and a Ladder "Your call: a boon" stop (a run on orders that ask at boons) at all six sizes in light and dark, and shot the call, the stop and the screen: 48 identical, 0 different. The harness's full-page shots of #review and #ladder (veteran and new saves) also compare 0 different. | AGENTS.md, How to prove a UI change: a refactor reports 0 different. |
| — | Tests: tests/today/quarterly-coaching-fan.test.mjs pins that one `CardFan` holds the plans, with each slot on `fanArc(3)`, and that the review's CSS holds no fan layout of its own; tests/today/quarterly-coaching-focus.test.mjs now mounts the real `CardFan`, so the initial focus and restore-focus checks run through it. | The plan fan cannot drift back to a copy of the layout unnoticed. |
