# Decisions: Second Printing cards play as printed (CARDS lane)

Every Second Printing card plays exactly as its text says. The lead's rule for the cases the audit found where the text and the
encoding disagree: **printed text wins.** Encode exactly what is printed; add no unprinted exemptions or limits. Card copy is
not edited (cards are rewritten one at a time later); only the effect encoding and the generic engine resolvers change.

## Rulings (the lead, 2026-12-22)

| ID | Card(s) | Ruling | Wave |
| --- | --- | --- | --- |
| CARDS-R1 | DDB-KAT-CORE-009 Night-Shift Listening Form, DDB-KAT-CORE-056 Swan Lake in the Supply Closet | Scope "Once per turn" exactly as printed: on ability 2's line, only ability 2; heading the card, all of it. | W4 |
| CARDS-R2 | DDB-CMB-CORE-043, -051, -052 (composed) vs -016, -035 (native) | Exhausting an item as a Combo cost wears it only if the text says so; composed and native Combos follow the printed text alike. | W4 |
| CARDS-R3 | DDB-CMB-CORE-008, -047 | The Attack that takes the Combo's "next Attack" rider gets Focus and Momentum as normal unless the text says otherwise. | W4 |
| CARDS-R4 | DDB-LOC-CORE-050 After-Hours Disciplinary Pit | Remove the unprinted Boss exemption. | W4 |
| CARDS-R5 | DDB-BPR-CORE-013 Deputy Return Address | "Until their next Hide" means their next Hide, as printed. | W3 (Boss host) |
| CARDS-R6 | DDB-LOC-CORE-041 Mail-Canal Sorting Dock | It waits for a Push Attack; a content decision for later, not built here. | — |

## Fixes

| ID | Decision | Why | Wave |
| --- | --- | --- | --- |
| CARDS-W1 | "Your next Attack this turn gets +N", granted as an Attack is declared, is held as a rider for the next Attack's declaration (riders end at the Hide), not added to the Attack being declared | `engine/effects/host/strike.mjs` added the bonus straight to `nextAttackPower` while the declared Attack's Power was still being worked out, so that Attack took its own "next Attack" bonus and the next one got nothing. Only DDB-ATK-CORE-021 Emergency Exit Elbow and DDB-ATK-PPR-006 Slip Sweep grant it at declaration; every other card grants it at play, on Hit or after the Attack resolves, which is unchanged. tests/engine/next-attack-riders.test.mjs covers both cards. | W1 |
| CARDS-W2 | An inspect whose rest go to the bottom "in your choice of order" (`remainder.order` "chosen" or "controller") asks the controller for that order, one card at a time, the first named deepest; the card it takes with `choose.reveal` is revealed (`cards-revealed`); and an inspect with `upTo` asks how many to look at first (largest first; none declines). The validator now refuses an order it would not read, and `anySplit` / `orderEach`, which nothing read and no card used | `engine/effects/ops/cards.mjs` passed only the remainder's destination to `settleLook`, which bottom-decked the rest in the order seen, and never acted on `reveal`; the validator accepted both. 21 cards (23 inspects) print the order: DDB-KAT-CORE-001, -020, -025, -029, -053, -061, DDB-KAT-PPR-004, DDB-CON-CORE-012, -051, DDB-ATK-CORE-032, -054, DDB-DEF-CORE-046, DDB-DEQ-CORE-020, -042, DDB-GEA-CORE-007, DDB-WPN-CORE-027, -058, DDB-CMB-CORE-014, -025, -037, -053. DDB-LOC-PPR-003 Archive Basement prints "each player may inspect up to 2"; its composition (`keepUpToOneOnTop`, location-compositions.mjs) always inspected 2, and now reads the "up to". A bot ordering the bottom (the request says `deepestFirst`) keeps the order the cards were seen in, which is the order every bot got before the question was asked. Left to its usual card rule it took the card it would have kept and buried its best card: the watched Ladder chain fell below its pacing floor (tests/career/owner-path-audit.test.mjs) and seeded measures moved. Choosing the order by worth is a bot change to measure on its own. tests/engine/inspect-order-reveal.test.mjs covers every one of them and the bot's answer. | W2 |
