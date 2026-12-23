# Decisions: Second Printing cards play as printed (CARDS lane)

Every Second Printing card plays exactly as its text says. The lead's rule for the cases the audit found where the text and the
encoding disagree: **printed text wins.** Encode exactly what is printed; add no unprinted exemptions or limits. Card copy is
not edited (cards are rewritten one at a time later); only the effect encoding and the generic engine resolvers change.

## Rulings (the lead, 2026-12-22)

| ID | Card(s) | Ruling | Wave |
| --- | --- | --- | --- |
| CARDS-R1 | DDB-KAT-CORE-009 Night-Shift Listening Form, DDB-KAT-CORE-056 Swan Lake in the Supply Closet | Scope "Once per turn" exactly as printed: on ability 2's line, only ability 2; heading the card, all of it. | W4 |
| CARDS-R2 | DDB-CMB-CORE-043, -051, -052 (composed) vs -016, -035 (native) | Exhausting an item as a Combo cost wears it only if the text says so; composed and native Combos follow the printed text alike. | W4 |
| CARDS-R3 | DDB-CMB-CORE-008, -047 | The Attack that takes the Combo's "next Attack" rider gets Focus and Momentum as normal unless the text says otherwise. | W4c, its own PR: it moves the Quarterly milestone Merit, two Bosses V3 cells and a fighter's win rate, which the owning lanes re-tune |
| CARDS-R4 | DDB-LOC-CORE-050 After-Hours Disciplinary Pit | Remove the unprinted Boss exemption. | W4b, held to land right after the Bosses V3 flip, so it is measured with the new Bosses |
| CARDS-R5 | DDB-BPR-CORE-013 Deputy Return Address | "Until their next Hide" means their next Hide, as printed. | W3 (Boss host) |
| CARDS-R6 | DDB-LOC-CORE-041 Mail-Canal Sorting Dock | It waits for a Push Attack; a content decision for later, not built here. | — |

## Fixes

| ID | Decision | Why | Wave |
| --- | --- | --- | --- |
| CARDS-W1 | "Your next Attack this turn gets +N", granted as an Attack is declared, is held as a rider for the next Attack's declaration (riders end at the Hide), not added to the Attack being declared | `engine/effects/host/strike.mjs` added the bonus straight to `nextAttackPower` while the declared Attack's Power was still being worked out, so that Attack took its own "next Attack" bonus and the next one got nothing. Only DDB-ATK-CORE-021 Emergency Exit Elbow and DDB-ATK-PPR-006 Slip Sweep grant it at declaration; every other card grants it at play, on Hit or after the Attack resolves, which is unchanged. tests/engine/next-attack-riders.test.mjs covers both cards. | W1 |
| CARDS-W4 | The rulings applied, and three small encodings, each to what is printed | **R1** DDB-KAT-CORE-009, -056: "Once per turn" is printed on the draw's line (their limit label reads NO LIMIT · ONCE / TURN), and the program already limits only the draw; unchanged, now tested. **R2** DDB-CMB-CORE-043, -051, -052 print "Exhaust 1 ready equipped Weapon" and nothing about wear, like -016 and -035: their canonical `wearAfterWholeAction` / `wearEachBoundItemOnce` is false, and the Combo compositions take the flag instead of always wearing. `ultimate.v3.prepareNextAttack` now takes `comboRoot` only when present (for R3, in its own PR). **DDB-CMB-PPR-004** Paper Trail prints "one opposing active fighter": it now selects the target first (the select Flexible Schedule uses), so at a table of three the player chooses. **DDB-CMB-CORE-051** prints "return **up to** 2 Defenses": the return is optional, so an empty discard no longer blocks the Combo. **DDB-LOC-CORE-038** prints "their then-active fighter has +1 Speed": the scene's Speed is kept per fighter, so a Tag leaves it with the fighter it was given to. tests/engine/cards-printed-text-w4.test.mjs covers each card. | W4 |
| CARDS-W4c | R3 applied: DDB-CMB-CORE-008 and -047 print no "no Focus or Momentum" (-018 does), so their canonical `comboRoot` is gone and the Attack that takes their rider is the player's own | Bisected (CARDS-W4): R3 alone moves the Quarterly milestone Merit (V3 33.3 against today 37.3), two Bosses V3 cells and Auntie Parry's win rate (59% → 61%). The rule stays; the owning lanes re-tune the numbers: the Daily lane the Quarterly milestones, the Bosses lane the two cells, and a number-only fighter tweak for Auntie Parry here. Bands are never loosened. | W4c |
