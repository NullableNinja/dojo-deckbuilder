# Combo-hunter on 16 fighter pairs: the bar is 1.2× (December 2026)

The Auto styles report (`npm run auto:styles`, scripts/measure/auto-styles-report.mjs) played six fighter pairs. Combo-hunter's retune for #603 reached 1.30× Balanced's Combos a game on those six. Moving the report to 16 pairs showed that this lead depended on the small sample: on 16 pairs the same habits make 1.22×. The lead asked that each style's signature hold on the wider sample, so the report now plays 16 pairs (decision (b) of Dec 23). It also clusters its win-rate gaps by fighter pair, because the games of one pair share its matchup.

## What was tried

Each row is 80 games a level against Student, Certified and Master, on the report's 16 pairs, with Combo-hunter's habits changed in memory and Balanced unchanged. Balanced makes 1.17 Combos a game and wins 55.8%.

| Combo-hunter's habits | Combos vs Balanced | Win % |
|---|---|---|
| As shipped in #603 | **1.22×** | 57.9 |
| As before #603 | 1.17× | 58.8 |
| Kata market weight 5 (was 4) | 1.18–1.19× | 57 |
| Guard market weight +2 | 1.13× | 52.5 |
| Attack market weight 2 (was 1) | 1.20–1.21× | 56–60 |
| `reactionFrom` 0 | 1.20× | 59.6 |
| Look-ahead HP weights 0.5–0.7, so Momentum (already at the cap of 3) counts for more | 1.19–1.21× | 57 |
| Look-ahead XP weight 0.5 | 1.21× | 57.5 |
| `practice` eager / never (was spare) | 1.19× / 1.18× | about 59 |
| `defendFrom` 1 (was 0) | 1.19× | 57.9 |

Why it plateaus: a Combo costs Momentum, and Momentum fills only when an Attack hits (the attacker's meter) or is wholly blocked (the defender's). Balanced lands hits and blocks at nearly the same rate, so no habit buys Combo-hunter about 15% more Momentum without costing it wins.

`spendFocus: "save-for-combo"` was also tried and changed nothing: nothing in the bots read it, only the validator. It is removed (no dead knobs).

## Decision (lead, Dec 23: option (a))

- The report plays 16 fighter pairs.
- Combo-hunter keeps the habits #603 shipped.
- Its check is restated: at least **1.2×** Balanced's Combos a game (`COMBO_HUNTER_LEAD`), the top Combo style of all five, and its overall win rate within 5 points of Balanced's.
- Its style line ("Learns Combos, sets them up and cashes them in.") promises no particular number of Combos, so it stays.

## Follow-up, not scheduled

**(b) A generic, Momentum-aware habit.** A habit that lets the market or the look-ahead value what fills the Combo meter, scoring hits and whole blocks by the Momentum they give. It would be read from printed card data, never a card or fighter ID, and tuned against the 16 pairs. Do it when the bots get their next pass, not now. Option (c), more look-ahead deals for Combo-hunter alone, was rejected again: it costs mat time on phones (docs/decisions/auto-rewards/auto-lookahead.md).
