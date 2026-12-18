# Decisions: bosses-v3/p1-aim

Folded into docs/owner-decisions.md by the lead. IDs are left for the lead to assign.

| ID | Decision | Why |
| --- | --- | --- |
| — | The equip sheet opens only for a hand card's variants that differ by more than a Boss part (`equipSheetVariants`, app/mat/boss-telegraph-state.ts); a part is aimed on the Boss header and applied by `aimedAction`. | The engine offers one play-attack per intact part (V3 and V2 alike), so every hand Attack against a Boss with a part opened a bogus equip sheet, and a variant picked there carried its part, so the header's aim was ignored (stack review P1). |
| — | `primaryAction` (now `app/mat/hand-action.ts`) picks a card's plain action when the engine also lists part variants. | The pressed card must not inherit a part from the engine's list order; the header's Aim decides the part (lead review). |
