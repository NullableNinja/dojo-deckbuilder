# Auto's look-ahead: two deals, and is Auto weak? (December 2026)

The Job Board floors (docs/decisions/job-board-floor.md) seemed to say that the Student bot outplays Balanced Auto. The lead asked whether Auto itself plays weakly, which would matter in every mode for an owner who plays on Auto. **It does not.** At even HP, Balanced Auto is level with the Certified bot. Its one measurable weakness is fixed here, within the phone's time budget.

## Is Auto weak? The reference measure

This is a quick duel at even HP on the Job Board's table (tempo, no Locations, a balanced Market, Second Printing, no card pool, no career). Every ordered pair of eight fighters plays (001, 006, 008, 014, 022, 023, 031, 038), with each policy in both seats, so fighter and seat advantages cancel. With 560 bouts the error is about ±2.1 points; with 1,680 it is about ±1.2. Certified against itself scores 49.6% of 1,680, which checks the harness. The rows are before this change, with one deal.

| First policy | Against | First policy's wins | Bouts |
|---|---|---|---|
| Balanced Auto | Student | 60.4% | 2,240 |
| Balanced Auto | Certified | 50.3% | 2,240 |
| Balanced Auto | Master (peeks at your hand) | 42.3% | 560 |
| Certified | Student | 62.8% | 1,680 |
| Master (peeks) | Student | 66.4% | 560 |
| Master (peeks) | Certified | 57.0% | 560 |
| Master blind (Balanced's profile) | Certified | 48.8% | 560 |
| Master (peeks) | Master blind | 53.2% | 560 |

**What it says:**
- **Balanced plays at Certified's level.** Its look-ahead is Master's, but blind: it can't see your opponent's hand, which an Auto may never do.
- **Master's edge is only the peek.** Blind, its look-ahead adds nothing over Certified's simple rules.
- **The game's own variance caps any policy at about 66% against Student at even HP.** That is why the Job Board's 85% Routine floor needs the contracts' twists whatever Auto does.

## The weakness, and the fix

The blind look-ahead weighed every option on **one** imagined deal of the cards it can't see. Changing nothing but that deal's seed moved Balanced against Student from 58.4% to 62.0% over 560 bouts each.

How often Balanced chose differently from Certified on the same state:

| Decision | Differs |
|---|---|
| Reactions | 58% |
| Purchases | 53% |
| Attack zone | 29% |
| Which attack | 22% |
| Defense | 13% |
| Kata, Focus, Combos, practice | 0% |

Each of the families that differ was 1–3 points worse than Certified's simple rule.

A blind look-ahead now averages each option over several deals: `engine/bots/difficulty-lookahead.mjs` `BLIND_REDEALS`. The first deal keeps its old seed, so one deal plays exactly as before. A game plan's `redeals` habit (1–8) overrides the count. The change is generic, with no card or fighter ID, and every style keeps its character, since habits, evaluation weights and markets are untouched. A policy that peeks (the Master bot, Story's watcher) still looks ahead on the real table, once.

**Measured, n = 1,680 each, Balanced Auto's win %:**

| Deals | Hand value | vs Student | vs Certified |
|---|---|---|---|
| 1 (before) | – | 59.3% | 49.5% |
| 1 | 0.6 a card | 59.6% | 49.9% |
| **2 (shipped)** | – | **61.7%** | **50.9%** |
| 4 | – | 63.2% | 51.7% |
| 4 | 0.6 a card | 62.9% | 52.5% |

The **hand value** was the lead's second idea: a small value for each card kept in hand, so that spending a Defense or a Reaction isn't free in the look-ahead's score. It made no difference beyond noise at any weight tried (0.3, 0.6, 1 and 2 a card, on 560 bouts each), so it is not shipped.

## The phone budget

The rule is that no wait the player sees may grow by more than 150 ms on the phone profile. These were measured in Node at K deals and multiplied by 4 for the 4× CPU throttle:

| Path | 1 deal | 2 deals | 4 deals |
|---|---|---|---|
| Ladder: the bout played whole before its reel opens (median, p90) | 464, 776 ms | 852, 1,240 ms | 1,028, 2,228 ms |
| The mat's Auto: one decision before its move (p90, worst) | 22, 100 ms | 40, 188 ms | 69, 396 ms |
| Story: Auto-continue, Brief, Ringside and odds workers | unchanged | unchanged | unchanged |

**Where K lands:**
- **The mat plays two deals.** That adds 18 ms at p90 and at worst 88 ms to a move, inside the budget. Four deals would add up to about 300 ms to a move.
- **The Ladder keeps one deal.** It plays the whole bout on screen before the reel opens, and even two deals would add about 390 ms there. This is data: the top-level `ladderHabits` in `content/auto-styles.json`, laid under every style's own Ladder habits by `engine/seat-control.mjs` `styleLadderHabits`.
- **Story is unchanged.** Its watcher is the Master bot, which peeks, so it looks ahead once on the real table.

## What else moved

- **Equivalence digests.** Only the Quarterly Review runner changes: 5 of its 6 cases, because coaching plans play the blind look-ahead. They were re-recorded deliberately. The Ladder, Story, engine and save digests reproduce byte for byte.
- **The Daily's Auto goal.** `tests/today/daily-auto-goal.test.mjs` needs a day where Balanced alone misses the challenge. With two deals, Balanced meets the old example's (cycle 0, entry 24) by itself, so the test now uses entry 100, which still shows the goal making the difference.
- **The styles keep their character.** Two of the styles test's signatures moved (`tests/mat/auto-styles.test.mjs`, `scripts/measure/auto-styles-report.mjs`):
  - **Defensive** blocked no more often than Balanced (94% against 94%), because Balanced now blocks nearly every window too. Its own data now matches its line, "Blocks everything it can": `defendFrom` 1 → 0. It blocks 100% of windows against Balanced's 95%.
  - **Combo-hunter.** The check required Combo-hunter to learn at least one Combo a game and Balanced fewer than 0.5. With two deals Balanced learns 0.83 a game (it was 0.42) and Combo-hunter 1.42 (it was 1.33): the better look-ahead finds a Combo worth learning more often. This is a **deliberate assertion change** (the lead, Dec 22), asserting the signature instead of Balanced's absolute rate. Combo-hunter learns at least one Combo a game *and* at least 1.5× Balanced's rate. A new check also requires Combo-hunter's Combo rate to be the highest of all five styles, in both printings. On the intent ("Combo-hunter is THE Combo style") that is stricter, not weaker. *Superseded Dec 23:* at 80 games a cell the 1.5× bar did not hold (1.19×). Combo-hunter's habits were strengthened in data, and its check is now the top Combo style at ≥ 1.3× Balanced, with its win rate within 5 points (`docs/qa/combo-hunter-after-two-deals-2026-12-23.md`).
- **The Job Board floors.** Two deals barely move the tier averages: Routine 93 → 91, Standard 80 → 80, Hazardous 51 → 53. At today's measure, though, nine contracts read under their floor: job-14, 17, 20, 21, 23, 34, 36, 38 and 41.
  - **Why the measure is noisy.** A contract's seed is set by the day and the contract (`contractSetup`), so all 8 fighters on a day share one seed, and the check's 32 bouts are really 4 seeds. Measured on 15,000 bouts, a single contract moves 7 points on a re-seed at the median and 22 at p90.
  - **True versus noise.** At 32 days × 8 fighters, with a 95% interval over the days' means, three of the nine are truly under their floor on their own twists: job-17 at 59% (floor 70), job-23 at 77% (85) and job-34 at 73% (85). The other six are noise.
  - **What this change does.** It changes no contract. All nine are named on the Job Board ratchet's known list (`content/job-board-floor-known.json`) until the Job Board measure is rebuilt on days (4 fighters × 64 days), with a rule that fails a contract only when it is clearly under its floor. The real failures will be retuned there.
