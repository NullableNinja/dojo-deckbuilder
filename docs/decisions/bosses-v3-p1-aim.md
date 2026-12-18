# Decisions: bosses-v3/p1-aim

Folded into docs/owner-decisions.md by the lead. IDs are left for the lead to assign.

| ID | Decision | Why |
| --- | --- | --- |
| — | The equip sheet opens only for a hand card's variants that differ by more than a Boss part (`equipSheetVariants`, app/mat/boss-telegraph-state.ts); a part is aimed on the Boss header and applied by `aimedAction`. | The engine offers one play-attack per intact part (V3 and V2 alike), so every hand Attack against a Boss with a part opened a bogus equip sheet, and a variant picked there carried its part, so the header's aim was ignored (stack review P1). |
| — | The mat's worn title moves into `useWornTitle` (app/mat/worn-title.ts), memoised exactly as before. | match-table.tsx had grown 700 → 703 lines on main (code-health red on main); the hook pays that back and the memo's guard test follows it. |
