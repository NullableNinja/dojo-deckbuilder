# Combo-hunter against Balanced after the two-deal look-ahead (Dec 23, report only)

Balanced Auto now weighs every option over two blind deals (`BLIND_REDEALS = 2`, `docs/decisions/auto-rewards/auto-lookahead.md`). This report re-checks whether Combo-hunter is still distinct from Balanced. Nothing was changed.

## Measured

`npm run auto:styles -- 40`: Quick Duel on the mat, 40 games per style, printing and opponent, on 6 fixed fighter pairs. 37 of 46 checks pass.

| Opponent | Balanced wins | Combo-hunter wins |
|---|---|---|
| Student | 63% | 60% |
| Certified | 38% | 50% |
| Master | 63% | 55% |
| All three | 55% | 55% |

| Combos learned a game | Balanced | Offensive | Defensive | Initiative | Combo-hunter |
|---|---|---|---|---|---|
| Every printing | 0.95 | 0.83 | 1.03 | 0.96 | **1.10** |

- **Combo-hunter is still the Combo style, but only just.** It learns the most Combos of the five styles, at 1.16× Balanced. The check that it learns 1.5× Balanced's rate fails at 40 games a cell: 1.10 against 0.95. The two-deal PR measured 1.42 against 0.83 on the CI test's smaller sample (12 games, Certified only). Defensive, at 1.03, is now closer to Combo-hunter than Balanced is.
- **On wins the two are level** (55% each over the three opponents). Combo-hunter's 50% against Certified's 38% fails the window [Balanced − 15, Balanced + 5] from above. But at 40 games a cell a win rate's 95% interval is about ±15 points: Balanced beats Master (63%) more often than Certified (38%) in this run. These windows mostly measure noise at this sample size. The other win-rate failures (Offensive against Student; Defensive and Initiative against Master) are the same kind.
- **The other modes.** The Ladder keeps one deal (`ladderHabits`), so the relationship there is the old one: Balanced 0.42 and Combo-hunter 1.33 Combos a game, as the two-deal decision measured. The mat, the Job Board and Quick Duel play two deals. Story's watcher is the Master bot, which peeks, so no style is involved.

## A defect in the report

The report's "first" printing does not play First Printing. Its table names no printing, the game's default is now Second Printing, and every session reports `edition: "second-printing"`. So each "first" row repeats the "second" row exactly, and `tests/mat/auto-styles.test.mjs` checks one printing twice. Either name First Printing's table explicitly, if it is still meant to play, or drop the "first" leg.

## Recommendations

1. **Decide Combo-hunter's signature.** Either keep 1.5× and give Combo-hunter a stronger Combo habit (data in `content/auto-styles.json`, no code), or restate the signature as "the most Combos of every style, at least 1.1× Balanced". That is what holds at 40 games.
2. **Size the win-rate checks for their noise.** Use more games, or #526's clustered-interval form, before reading a window failure as a style problem.
3. **Fix or drop the "first" printing leg** of the styles report and its test.

## Outcome (lead, Dec 23)

- **(a) Combo-hunter keeps a real signature, by data.** Each style must feel distinct when watched. Its habits in `content/auto-styles.json` now:
  - block every window it can (`defendFrom` 1 → 0);
  - keep Defense cards for blocking instead of practising them away (`practice` eager → spare);
  - buy Kata (`marketWeights` attack 2 → 1, kata 4);
  - weigh Momentum higher in the look-ahead (2 → 3).

  The check is now the pair the lead set: the top Combo style, and at least 1.3× Balanced.
- **(b) The win-rate windows take #526's rule.** One fails only when the whole 95% interval of its gap is outside it. The gap is the style's result less Balanced's on the same game. The helper is the shared `scripts/lib/clustered-interval.mjs`. A new check holds Combo-hunter's overall win rate within 5 points of Balanced's.
- **(c) The first-printing leg is dropped** from the report and from `tests/mat/auto-styles.test.mjs`.

At 80 games a cell (`npm run auto:styles -- 80`), all 24 checks pass:

| Combos a game | Balanced | Offensive | Defensive | Initiative | Combo-hunter |
|---|---|---|---|---|---|
| Before | 1.04 | 0.83 | 1.11 | 0.99 | 1.24 (1.19×) |
| **After** | 1.04 | 0.83 | 1.11 | 0.99 | **1.35 (1.30×)** |

| Wins, Combo-hunter / Balanced | Student | Certified | Master | Overall gap |
|---|---|---|---|---|
| After | 64% / 61% | 56% / 46% | 49% / 53% | +3 points (−4 to +9) |

Balanced, and every other style, is unchanged: only Combo-hunter's habits moved.
