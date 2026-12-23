# Seed clustering in the Story Auto floor and the Daily rates (Dec 23, report only)

The Job Board floor check treated every bout as independent, though the bouts of one day share their deal. #526 fixed that with a day-clustered 95% rule: a contract fails only when the whole interval is under its floor, and a "near floor" result is a notice. This report asks whether the same flaw sits in two other measures. Nothing was changed.

## Story's Auto floor (`npm run story:auto-floor`)

**How it samples.** Each live chapter is played by 14 Auto runs (`FLOOR_RUN_SEEDS`). Each first-attempt bout's win odds come from the same 8 odds seeds (`ODDS_SEEDS`, `engine/story/odds.mjs`). A chapter's kind fails its `mean` floor when the average odds fall under it, a point comparison with no interval. Its `min` floor fails on any single bout under it.

**What was measured.** The same 140 runs and 527 bouts as the check, each bout's 8 seed results kept. The standard error of each cell's mean was computed three ways: naive, clustered by run, and clustered by odds seed.

| | Value |
|---|---|
| Cells with a `mean` floor | 40 |
| Cells under it today | 0 (the known list is empty) |
| Design effect, clustered against naive | median 3.3, 90th percentile 7.9, max 15.6 |
| Share of the clustered variance from the odds seeds, not the runs | median 84% |
| Passing cells whose clustered 95% interval reaches under the floor | 13 |
| Bouts under a per-bout `min` today | 0 of 240 |

**One shared seed dominates.** Over every bout, the 8 odds seeds win 95.8, **78.2**, 97.0, 92.2, 96.2, 96.6, 91.1 and 99.2%. Seed 2003 alone is 41% of all bout losses (115 of 280), because every bout in every chapter plays it.

**Verdict: clustered, by the shared odds seeds.** No verdict changes today, since everything passes. But 13 passes are within the noise, and a future failure may come from the fixed seed set rather than the bout.

**Recommendation.**
1. Give the `mean` rule #526's form. A cell fails only when the whole 95% interval, clustered by odds seed and run, is under its floor; otherwise it is a "near floor" notice.
2. For the `min` rule, report whether a failing bout's losses include the dominant seed.
3. Optionally, widen `ODDS_SEEDS` from 8 to 16 so that no one seed carries an eighth of every bout's odds. That doubles the check's time (about 444 s today), which matters for CI congestion. It also changes the odds the game shows, which are drawn from the same seeds.

## Daily's goal measure (`npm run daily:rates`)

**How it samples.** For each challenge type, up to 40 fitting cards are tried, 4 seeds (attempts) each: 160 tries per type, quoted in decision DB-8. No test gates it.

| Type | Clear rate | Naive 95% | Clustered by card 95% | Design effect | Lower bound |
|---|---|---|---|---|---|
| Field Test | 65.0% | ±7.4 | ±9.3 | 1.6 | 55.7% |
| Double Shift | 58.8% | ±7.6 | ±10.3 | 1.8 | 48.4% |
| The Closer | 40.0% | ±7.6 | ±7.4 | 1.0 | **32.6%** |
| Hostile Takeover | 51.9% | ±7.7 | ±9.8 | 1.6 | 42.0% |
| Hold the Line | 83.1% | ±5.8 | ±8.3 | 2.0 | 74.8% |
| One-Trick | 61.9% | ±7.5 | ±10.1 | 1.8 | 51.8% |
| Kata Drill | 66.3% | ±7.3 | ±9.4 | 1.6 | 56.9% |
| Hit Your Numbers | 65.0% | ±7.4 | ±9.3 | 1.6 | 55.7% |

The rates reproduce DB-8's figures exactly. Clustering by attempt (seed) is weak: every interval is narrower than the naive one.

**Verdict: mildly clustered, by card** (design effect 1.0 to 2.0). DB-8 keeps The Closer "above 35%". At 40% with a card-clustered lower bound of 32.6%, that bar is not clearly met: the measure cannot tell 40% from 33%.

**Recommendation.** If the 35% bar is to be relied on, state it as a card-clustered interval (#526's form) and sample more cards for The Closer. It fits Attacks only, so its 40 cards are close to all it has. Otherwise, quote DB-8's rates with their intervals. There is no gate to change.

## Method

Both measures were rerun as scratch copies that kept every try: the Story runs exactly as `scripts/story/auto-floor.mjs` plays them, and the Daily tries exactly as `build-daily-rotation.mjs --rates` picks them. Each cluster-robust standard error was corrected for its number of clusters. For Story, the run and odds-seed parts were added in quadrature. Seeded and deterministic: the same build gives the same numbers.

## Outcome (lead, Dec 23)

- **Story:** recommendations 1 and 2 are adopted (SAF-7 in `docs/decisions/story-auto-floor.md`); 3 is not, for now. The mean rule fails only when the clustered interval is wholly under the floor, with a "near floor" notice otherwise, and min failures name the most-lost seed. The interval helper is shared: `scripts/lib/clustered-interval.mjs`, also used by the Job Board floor and the Auto styles report.
- **Daily:** the Daily lane samples more of The Closer's cards and states DB-8's bar as a card-clustered interval.
