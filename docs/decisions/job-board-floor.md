# The Job Board's Auto floor (December 2026)

The lead adopted these floors on Dec 22, after the Daily lane's audit, so that a tier's label means something. On the board as it stood, Auto at Balanced won Routine contracts 64% of the time, Standard 58% and Hazardous 24%. Even the Master bot won only about 72% of Routine. Seven contracts were at 0–10%.

| # | Rule | Where |
|---|---|---|
| JBF-1 | **The floors are board data.** Auto at Balanced, on a base fighter at the board's table, must win at least **85%** of Routine contracts, **70%** of Standard and **40%** of Hazardous. Hazardous is hard by design, but never a coin-flip trap. The floors sit beside the tiers, not inside them, so Home's posting slice (`app/data/job-board-postings.json`) stays as it was. | `autoFloors` in `content/job-board.json` |
| JBF-2 | **The measure is the board's own bout.** Every contract players receive (the board file's plus the drop-ins in `content/additions/job-board/`, merged as `app/today/job-board.ts` merges them) is set up by `app/today/job-bout.ts contractSetup`: its opponent, the tier's difficulty, its twist and its house rules. It is played on the board's table (tempo, no Locations, a balanced Market, the policy's printing) by the mat's own Auto at Balanced (`controllerPolicies`) against the tier's bot. Four base fighters spread over the roster (a fifth stands in when one is the contract's opponent) each play it on **64 fixed days**, 256 bouts, with no upgrades, no Forge Five and no card pool. Days, not fighters: a day deals every fighter the contract's same seed, so the first measure's 8 fighters on 4 days were really 4 samples (see *The measure, revised*). | `scripts/today/job-floor.mjs`, `job-floor-bout.mjs` |
| JBF-3 | **A ratchet, on a 95% rule.** A contract fails only when its whole 95% interval, clustered by day (the spread of its 64 day means), is under its floor. One whose rate is under the floor but whose interval still reaches it is printed as *near the floor* and passes: 64 days can't tell it from noise. That notice is for later drift only: at this change every contract's measured rate is at or above its floor (the lead, Dec 22: the floor is a promise about the real rate). A contract that played no bouts fails, since nothing shows it meets its floor. Contracts allowed to fail are listed in `content/job-board-floor-known.json`, and that list may only shrink. The check fails on a contract under its floor that isn't on the list, which means a new contract or one that got harder. It also fails on a listed contract that now passes, and `--shrink` removes it. Nothing is ever added to the list: retune the contract instead. | `npm run jobs:floor`; `tests/today/job-board-floor.test.mjs`; `tests/today/job-board-floor-rules.test.mjs` |
| JBF-4 | **The cost.** 15,616 bouts (61 contracts) take **17.6 minutes** on 3 worker threads, so CI plays the board in two halves side by side: the `job-floor (1 of 2)` and `job-floor (2 of 2)` checks, each every second contract (`JOB_FLOOR_SHARD=1/2`, or `npm run jobs:floor -- --shard 1/2`). A shard clears only the listed contracts it played. The job has the same path filter as `auto-floors` (which now runs the Story floor alone) and shares its workers (`scripts/lib/worker-jobs.mjs`). | `.github/workflows/deploy-pages.yml` `job-floor` |
| JBF-5 | **The retune is each contract's own twist,** as data. Opponents, briefs, fees and clauses are unchanged. The least change that reaches floor + 5 points was found contract by contract, in this order: the opponent's HP lowered in steps (the card says "Opponent has N HP"); then the opponent's equipment dropped; then your HP penalty removed; then 1–3 starting Focus. 51 contracts changed (45 on the board and 6 of the 7 drop-ins in `content/additions/job-board/`), and 10 already met their floor. | `contracts[].twist` in `content/job-board.json` |

## The measure, revised (Dec 22, with two-deal Auto)

`contractSetup` seeds a bout from the day and the contract alone, so every fighter on a day plays the same deal. The first measure's 32 bouts were 4 samples, not 32: a contract's rate swung by a median of 18 points (up to 28) from one set of 4 days to the next. The lead's call: four fighters on 64 days, the day-clustered 95% rule (JBF-3), and the board in two CI shards (JBF-4).

At 64 days, on the blind look-ahead that weighs two deals (`docs/decisions/auto-rewards/auto-lookahead.md`), seven contracts truly failed: their whole interval sat under the floor. Each was retuned the JBF-5 way, the opponent's HP lowered 2 at a time until its rate was at least the floor + 5 points at 64 days. That is a number change only, with nothing else in the contract touched. The other six on the old known list pass, so the list is now empty.

| Contract | Tier | Floor | Before (95%) | Twist before | Twist after | After (95%) |
|---|---|---|---|---|---|---|
| job-06 | routine | 85% | 73% (68–79) | – | opp 16 HP | 92% (88–96) |
| job-17 | standard | 70% | 57% (50–65) | opp 18 HP | opp 12 HP | 75% (69–81) |
| job-23 | routine | 85% | 80% (75–85) | opp 16 HP | opp 10 HP | 94% (91–97) |
| job-29 | standard | 70% | 60% (54–65) | opp 20 HP | opp 14 HP | 81% (76–86) |
| job-30 | hazardous | 40% | 34% (29–39) | opp 14 HP, opp gear, you 20 HP | opp 10 HP, opp gear, you 20 HP | 52% (46–59) |
| job-34 | routine | 85% | 68% (61–75) | opp 22 HP | opp 12 HP | 94% (90–97) |
| job-46 | routine | 85% | 73% (68–78) | – | opp 18 HP | 93% (90–96) |

**Near the floor, retuned too.** Eleven more contracts had a measured rate under their floor but an interval that reached it. The rule would pass them, but the floor is a promise about the real rate (the lead, Dec 22), so each was retuned the same way until its 64-day rate is at or above its floor. No +5 points were added: they were never clearly under it.

| Contract | Tier | Floor | Before | Twist before → after | After |
|---|---|---|---|---|---|
| job-14 | standard | 70% | 64% | opp 20 → 18 HP (+2 Focus kept) | 72% |
| job-21 | routine | 85% | 80% | opp 12 → 10 HP | 87% |
| job-22 | standard | 70% | 66% | opp 18 → 16 HP | 72% |
| job-24 | standard | 70% | 70% (69.5) | – → opp 24 HP | 71% |
| job-38 | hazardous | 40% | 36% | opp 30 → 26 HP (gear kept) | 41% |
| job-47 | hazardous | 40% | 35% | opp 28 → 26 HP (your 21 HP kept) | 40% |
| job-53 | standard | 70% | 68% | – → opp 24 HP | 70% |
| job-54 | hazardous | 40% | 38% | – → opp 22 HP | 43% |
| job-v03-belt-return (drop-in) | standard | 70% | 66% | opp 18 → 14 HP | 75% |
| job-v03-crew-record (drop-in) | standard | 70% | 67% | opp 14 → 12 HP | 72% |
| job-v03-roof-repaired (drop-in) | standard | 70% | 68% | – → opp 22 HP | 76% |

The per-contract table below is the first retune's, at 32 bouts.

**Before and after** (the first retune), as average win rate by tier:

| Tier | Before | After | Lowest after |
|---|---|---|---|
| Routine | 64% | 93% | 88% |
| Standard | 58% | 80% | 75% |
| Hazardous | 24% | 51% | 47% |

**What the size of the cuts says.** Most Routine contracts needed the opponent at 12–16 HP, against the default of 25, to reach 85% on Auto. The Student bot outplays Balanced Auto at even HP. A fix at the level of the bots or the Auto styles would lift every contract at once and could let these twists relax. That is a design call for the lead, not part of this change. Hand play now finds these contracts easier too. The fees and clauses are as they were.

**Per contract:**

| Contract | Tier | Before | After | Twist before | Twist after |
|---|---|---|---|---|---|
| job-01 | routine | 56% | 91% | – | opp 16 HP |
| job-02 | routine | 66% | 94% | opp gear | opp 12 HP |
| job-03 | standard | 25% | 78% | – | opp 12 HP |
| job-04 | routine | 84% | 94% | your gear | opp 20 HP, your gear |
| job-05 | standard | 59% | 75% | opp 28 HP | opp 14 HP |
| job-06 | routine | 91% | 91% | – | – |
| job-07 | routine | 56% | 94% | – | opp 16 HP |
| job-08 | standard | 50% | 75% | – | opp 16 HP |
| job-09 | standard | 100% | 100% | your gear | your gear |
| job-10 | hazardous | 7% | 57% | opp 32 HP, opp gear | opp 12 HP |
| job-11 | routine | 34% | 94% | – | opp 10 HP, +2 Focus |
| job-12 | routine | 59% | 91% | – | opp 12 HP, +2 Focus |
| job-13 | standard | 31% | 75% | – | opp 12 HP |
| job-14 | standard | 59% | 75% | +2 Focus | opp 20 HP, +2 Focus |
| job-15 | hazardous | 19% | 53% | opp 30 HP, opp gear | opp 18 HP, opp gear |
| job-16 | routine | 59% | 97% | – | opp 16 HP |
| job-17 | standard | 53% | 75% | – | opp 18 HP |
| job-18 | standard | 94% | 94% | your gear | your gear |
| job-19 | hazardous | 34% | 47% | opp 30 HP | opp 22 HP |
| job-20 | routine | 41% | 88% | – | opp 10 HP, +3 Focus |
| job-21 | routine | 66% | 91% | – | opp 12 HP |
| job-22 | standard | 59% | 75% | – | opp 18 HP |
| job-23 | routine | 66% | 91% | – | opp 16 HP |
| job-24 | standard | 88% | 88% | – | – |
| job-25 | hazardous | 0% | 54% | opp 30 HP, opp gear | opp 12 HP, +1 Focus |
| job-26 | routine | 47% | 91% | – | opp 12 HP, +1 Focus |
| job-27 | standard | 62% | 78% | – | opp 16 HP |
| job-28 | routine | 69% | 91% | – | opp 16 HP |
| job-29 | standard | 61% | 75% | – | opp 20 HP |
| job-30 | hazardous | 9% | 47% | opp gear, you 20 HP | opp 14 HP, opp gear, you 20 HP |
| job-31 | routine | 41% | 97% | – | opp 16 HP |
| job-32 | standard | 59% | 81% | – | opp 18 HP |
| job-33 | hazardous | 3% | 47% | opp 30 HP, opp gear | opp 12 HP, +1 Focus |
| job-34 | routine | 78% | 91% | – | opp 22 HP |
| job-35 | routine | 86% | 93% | – | opp 20 HP |
| job-36 | standard | 71% | 75% | – | opp 24 HP |
| job-37 | standard | 62% | 75% | – | opp 20 HP |
| job-38 | hazardous | 47% | 47% | opp 30 HP, opp gear | opp 30 HP, opp gear |
| job-39 | standard | 28% | 81% | – | opp 12 HP, +2 Focus |
| job-40 | routine | 81% | 97% | – | opp 18 HP |
| job-41 | routine | 54% | 89% | – | opp 10 HP, +2 Focus |
| job-42 | standard | 43% | 79% | – | opp 12 HP |
| job-43 | hazardous | 31% | 47% | opp 30 HP | opp 20 HP |
| job-44 | routine | 59% | 94% | – | opp 12 HP |
| job-45 | standard | 44% | 88% | – | opp 14 HP |
| job-46 | routine | 94% | 94% | – | – |
| job-47 | hazardous | 53% | 53% | opp 28 HP, you 21 HP | opp 28 HP, you 21 HP |
| job-48 | standard | 28% | 75% | – | opp 12 HP |
| job-49 | hazardous | 16% | 47% | opp 32 HP | opp 20 HP |
| job-50 | hazardous | 6% | 56% | opp 30 HP, opp gear | opp 12 HP, opp gear |
| job-world-wx19-refund | routine | 69% | 100% | – | opp 12 HP |
| job-52 | routine | 53% | 91% | – | opp 14 HP |
| job-53 | standard | 84% | 84% | – | – |
| job-54 | hazardous | 56% | 56% | – | – |
| job-v03-belt-return (drop-in) | standard | 53% | 78% | – | opp 18 HP |
| job-v03-crew-record (drop-in) | standard | 47% | 75% | – | opp 14 HP |
| job-v03-falling-class-audit (drop-in) | standard | 31% | 88% | – | opp 14 HP |
| job-v03-original-inspection (drop-in) | standard | 41% | 75% | – | opp 12 HP, +1 Focus |
| job-v03-proper-close (drop-in) | standard | 38% | 75% | – | opp 12 HP, +1 Focus |
| job-v03-roof-repaired (drop-in) | standard | 79% | 79% | – | – |
| job-v03-salvage-witness (drop-in) | standard | 29% | 79% | – | opp 8 HP, +2 Focus |
