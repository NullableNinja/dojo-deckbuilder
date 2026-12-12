# Corporate Ladder v2: difficulty measure

`npm run ladder:measure` (`scripts/measure/ladder-measure.mjs`) plays whole Ladder runs on the **real app model**, not a
separate simulator: `app/mat/auto-continue.ts` `chainStep` asks `app/ladder/ladder-orders.ts` `decide` for every step and makes it
with `applyStep`, and every bout (grudge matches included) is played on the engine by `app/ladder/ladder-bout.ts`
`autoBattle`, the function auto-continue uses in the browser. Runs are spread over worker threads.

> **Superseded numbers (Dec 12, branch `ladder-balance`).** After the Second Printing cut-over (decisions 324-325) this
> measure fell to balanced 42.0% (lost 13/28/22/15/4/2/3 of 150), outside its band. The balance pass in
> `docs/ladder-balance.md` re-tunes the floors on the Second Printing with a wider simulator (`npm run ladder:balance`:
> hand-like and Auto players, every route, counterfactual choices) and re-measures here; the tables below are history.

## Settings

- Standing Orders: every row's default (`content/field-test.json` `autoContinue.orders`), the Auto style under test
  (`content/auto-styles.json`), every stop toggle off (nothing asks), `handFloor` = 7 (no new-ground stops), Timesheet
  never full.
- Table: the Field Test table on the Second Printing (the run's printing; the First Printing is retired) (`tempo`, no locations, balanced Market), no Forge Five, no upgrades
  (a fresh player). No career facts (every event deals at its plain weight).
- Run `i` (0-based) uses seed `seedFor(1, i)`, fighter `FIGHTERS[(i + 1) % 41]` (every fighter in turn) and the date
  2026-12-01 + `i mod 31` days (so the Building Notice rotates). The three styles meet the same seeds and fighters.
- Band: balanced pass 52-64% or exit 1 (`BANDS` in the script). `--no-bands` reports only.

Reproduce: `npm run ladder:measure -- --runs=90` (about 5.5 min on 4 cores; `--styles=balanced` for one style,
`--json=out.json` for every run's record).

## Balance pass 2 (branch `lt-balance`): a fair Floor 3, pressure up the building, Defensive fixed

90 runs per style on base seeds 1 and 2 (`npm run ladder:measure -- --runs=90 [--seed=2]`). Before is the tip
`eea60481` (Ladder v2 merged with main; main's merge did not move the seed-1 table below by a single run).

| Style | Seed | Before: pass | Before: lost F1/F2/F3/F4/F5/F6/F7 | After: pass | After: lost F1/F2/F3/F4/F5/F6/F7 |
|---|---|---|---|---|---|
| balanced | 1 | 61.1% | 2 / 9 / 19 / 2 / 2 / 1 / 0 | **63.3%** | 2 / 9 / 9 / 8 / 3 / 2 / 0 |
| balanced | 2 | 56.7% | 2 / 8 / 24 / 3 / 1 / 1 / 0 | **55.6%** | 2 / 8 / 15 / 10 / 3 / 2 / 0 |
| defensive | 1 | 43.3% | 6 / 17 / 19 / 9 / 0 / 0 / 0 | **61.1%** | 1 / 9 / 9 / 14 / 1 / 1 / 0 |
| defensive | 2 | 45.6% | 5 / 16 / 18 / 9 / 1 / 0 / 0 | **54.4%** | 3 / 10 / 9 / 15 / 2 / 1 / 1 |
| offensive | 1 | 72.2% | 0 / 6 / 13 / 3 / 2 / 1 / 0 | **65.6%** | 0 / 5 / 6 / 10 / 4 / 4 / 2 |
| offensive | 2 | 65.6% | 2 / 5 / 13 / 6 / 3 / 1 / 1 | **47.8%** | 2 / 5 / 4 / 19 / 7 / 7 / 3 |

Both seeds pooled (180 runs a style):

| Style | Before | After | Balanced losses: Floor 3 share | Balanced losses: Floors 4-6 share |
|---|---|---|---|---|
| balanced | 58.9% | **59.4%** | 58% -> **33%** (24 of 73) | 14% -> **38%** (28 of 73) |
| defensive | 44.4% | **57.8%** | | |
| offensive | 68.9% | **56.7%** | | |

The defensive/offensive spread went from 24 points to 1 pooled (seed 1: 4.5, seed 2: 6.6 the other way round). Seed 1
puts balanced at 63.3% (inside the script's 52-64 band, above the 55-61 aim) and seed 2 at 55.6%; the two seeds differ
by 8 points on the same data, which is about the noise of 90 runs, so the pooled 59.4% is the number to trust. Other
columns after (seed 1): Max HP at end 57.7 / 55.5 / 58.1, buys 6.8 / 6.4 / 7.3, paid bouts per passed run 27.3-27.6
(Merit unchanged), grudge matches won 90-93%.

### Why Defensive lost early, and the fix

Defensive used the same Market weights (`guard` 3, `equipment` 3) in two places on the Ladder: its bouts' in-match
Market (`engine/bots/difficulty.mjs` weighted Market) and Standing Orders' card values for finds, the Supply Closet, vending
and the merchant (`app/ladder/ladder-orders.ts` `styleCardScore`). Measured on defensive, 90 runs, seed 1, old floors:

| Defensive variant | Pass |
|---|---|
| as shipped | 43.3% |
| Ladder choices valued as Balanced, bouts as Defensive | 52.2% |
| Ladder choices as Defensive, bouts as Balanced | 56.7% |
| `defendFrom` 3, or `reactionFrom` 4, or `evaluation.ownHp` 1 (first 60 runs; as shipped 40%) | no better (35-40%) |
| Market weights guard 1 only / equipment 2 only / guard 1 + equipment 3 (first 60 runs; as shipped 40%) | 50% / 60% / 57% |

Every point of `guard` weight cost runs: a Ladder deck that keeps buying Guard cards stops dealing damage, bouts run
long and the chip damage carries from bout to bout. Blocking (`defendFrom` 1) is not the problem. The fix is data:
`content/auto-styles.json` styles may carry `ladderHabits`, laid over their habits on the Corporate Ladder only
(`app/mat/auto-styles.ts` `ladderHabitsOf`, read by `app/ladder/ladder-bout.ts` for your seat and by `app/ladder/ladder-orders.ts`
`styleCardScore`; validated with the habits in `engine/seat-control.mjs`). Defensive's are
`{ "marketWeights": { "guard": 1, "equipment": 3 } }`: armour first, guard light. Off the Ladder nothing changes, so
`npm run auto:styles` reads the same as before (it fails 7 of 44 checks on combo-hunter and offensive both before and
after this change; none is Defensive on the Ladder). No code names a style.

### Knobs changed (`content/field-test.json` unless named)

| Knob | Before | After |
|---|---|---|
| `floors[].opponentHp` F1..F7 | 12, 16, 21, 28, 30, 31, 33 | 12, **15, 18**, 28, 30, 31, 33 |
| `floors[].bossHpBonus` F3 | 8 | **9** |
| `floors[].difficulty` F5 (Human Resources) | certified | **master** |
| `bossCasesFrom` | 2 (Floor 3) | **3 (Floor 4)**: Floor 3's boss carries no Case |
| boss Cases | Middle Manager 3, others 2 Equipment | each **+1 Equipment** (Middle Manager 4, others 3); `text` restated |
| elite twist pools `floors[].eliteTwists` | F1-2 early, F3-5 mid (+1 Equipment), F6-7 late (+2) | F1-2 early, F3 mid (+1), **F4-5 `upper` (+2, the old late pool)**, F6-7 late (**+3**; Reply-All 4); `text` restated |
| `auto-styles.json` defensive `ladderHabits` | none | **`marketWeights` guard 1, equipment 3** |

`tests/fixtures/ladder-offers.json`: only the recorded bout setups' `opponentHp` and `difficulty` were regenerated
(Floors 2, 3 and 5); offers, incidents, opponents and elite rewards are unchanged.

How the knobs behaved this pass:
- **Floor 3's elite is the wall**: it is the first Master bout (Certified plus the elite's step). Its HP (`opponentHp`)
  is the lever that moves it; 18 / 19 / 20 measured 33% / 38% / 40% of pooled balanced losses on Floor 3.
- **The Floor 3 boss Case** (+2-3 Equipment on top of the boss HP) was the second Floor 3 killer; moving Cases to Floor
  4 up puts that pressure where it lands on Floor 4.
- **Equipment above Floor 4 still barely moves a run**: Floor 5 elites on +3 instead of +2 changed 0 of 90 runs, and
  Floor 5 at Master added 1 loss. Floor 4 (the first Case, the first +2 elite) now takes the pressure: offensive, which
  blocks least, loses most there (seed 2: 19 of 47 losses).

## Previous pass: final table (90 runs per style, base seed 1, 4 workers, 331 s wall)

| Style | Pass | Lost F1/F2/F3/F4/F5/F6/F7 | Median floor (mean) | Events/run (passed) | Grudge fought / won | Petty Cash earned / spent (buys) | Paid bouts, passed run | Spares used | Max HP at end | Fork trade repeats | s/run (1 core) |
|---|---|---|---|---|---|---|---|---|---|---|---|
| balanced | **61.1%** | 2 / 9 / 19 / 2 / 2 / 1 / 0 | 7 (5.4) | 24.1 (32.8) | 2.14 / 1.91 (89%) | 38.2 / 31.1 (6.5) | 27.5 | 0.67 | 57.2 | 0 | 6.4 |
| defensive | 43.3% | 6 / 17 / 19 / 9 / 0 / 0 / 0 | 4 (4.5) | 19.3 (32.9) | 1.76 / 1.56 (89%) | 29.6 / 23.3 (4.7) | 27.5 | 0.83 | 48.3 | 0 | 5.0 |
| offensive | 72.2% | 0 / 6 / 13 / 3 / 2 / 1 / 0 | 7 (5.9) | 27.0 (32.7) | 2.42 / 2.26 (93%) | 42.7 / 35.6 (7.3) | 27.5 | 0.63 | 58.7 | 0 | 3.3 |

Losses by stop: balanced elite 16 / boss 12 / bout 7; defensive elite 23 / boss 18 / bout 10; offensive elite 15 /
boss 8 / bout 2. Paid bouts per passed run is the Merit proxy: 27.5 against plan-2's 27 (grudge matches pay 0 Merit
and are counted apart), so Merit per passed run is unchanged within a bout.

Before tuning (the data as landed at `33614817`, 60 runs per style): balanced 75.0% (lost 2/5/6/1/1/0/0), defensive
61.7% (4/12/5/1/1/0/0), offensive 91.7% (0/3/2/0/0/0/0), Max HP at end 63, 10.8 buys a run.

## Previous pass: what was tuned (`content/field-test.json`)

| Knob | Before | After |
|---|---|---|
| `floors[].opponentHp` F1..F7 | 12, 16, 18, 19, 20, 22, 24 | 12, 16, **21, 28, 30, 31, 33** |
| `floors[].bossHpBonus` F1..F7 | 4, 4, 6, 6, 6, 8, 10 | 4, 4, **8, 10, 11, 12, 14** |
| `eliteHpBonus` | 5 | **6** |
| early twist The Union Rep | +6 HP | **+4 HP** (the Floor 1-2 wall gets no taller) |
| mid elite twists | as written | each **+1 Equipment** (Reply-All 1 -> 2) |
| late elite twists | as written | each **+2 Equipment** (Reply-All 1 -> 3) |
| boss Cases (Floor 3 up) | as written | each **+2 Equipment** (Middle Manager 1 -> 3) |
| shop prices (Window; Cart) | 3,5,4,2,4,3,9,8; 3,4,3,3,2 | **5,8,5,3,6,4,12,10; 5,6,4,4,4** |

Twist and Case `text` was rewritten to state the new numbers. Floor 1 keeps its -2 HP, Stretch stays +1 Max HP,
Reputation stays off, grudge matches keep `lossHpShare` 0.25.

How the knobs behaved:
- **Opponent HP does almost nothing from Floor 4 up.** By then a run has 40-60 Max HP, 5-9 Equipment and 15+ added
  cards and wins most bouts in two rounds; +14 HP on every Floor 4-7 opponent moved balanced by 0 runs in 60.
  It still bites on Floors 2-3.
- **Opponent Equipment is the lever that reaches up the building.** +2 Equipment on every mid/late elite and Case
  dropped balanced 15 points; spread as above (mid +1, late +2, Cases +2) it moves the wall from Floor 2 to Floor 3
  and puts losses on Floors 4-6.
- Shop prices cut buys from 10.8 to 6.5 a run but moved the pass rate within noise.
- Floor 2's elite was the biggest killer after `eliteHpBonus` 8 (11 of 20 losses on Floor 2); it went back to 6 and
  the Union Rep lost 2 HP.

## Open

- **Seeds disagree by about 8 points** on balanced (63.3% / 55.6%); pooled 59.4%. A third seed, or 180 runs on one,
  would tighten the band check; `BANDS` stays 52-64%.
- **Floors 6-7 stay light** (4 of 73 pooled balanced losses): the run's snowball (Max HP 55-58, 6-7 buys, finds,
  `newFloorFullHeal`) outgrows opponent numbers; Floor 4 now carries the mid-building pressure. Cutting the snowball is
  a design question for the owner.
- **Offensive now meets its wall on Floor 4** (the first Case and the first +2 elite). Its pooled pass rate sits
  with the others; if playtests say the Floor 4 boss is a spike, take the Cases back to +2 Equipment (Middle Manager 3).
- Grudge matches are won 90-93% of the time: low risk for their Equipment and Petty Cash.
- The earlier pass's notes (90 runs a style has a standard error near 5 points) still hold.

## Re-measured on main's Speed/Tempo rule (ladder-tune after merging origin/main dda16314)

90 runs per style, `node --experimental-strip-types scripts/measure/ladder-measure.mjs --runs=90 --seed=N`.

| Style | Seed 1 pass (lost F1-F7) | Seed 2 pass (lost F1-F7) | Pooled 180 |
|---|---|---|---|
| balanced | 63.3% (2/9/13/8/1/0/0) | 53.3% (3/9/12/15/2/1/0) | **58.3%** |
| defensive | 65.6% (3/9/7/9/0/2/1) | 56.7% (3/10/10/10/2/3/1) | 61.1% |
| offensive | 66.7% (3/5/5/8/1/3/5) | 50.0% (0/8/11/16/4/5/1) | 58.3% |

Pooled balanced losses: Floor 3 holds 25 of 75 (33%), Floors 4-6 hold 27 of 75 (36%). The defensive/offensive spread is 2.8 points pooled. The Speed/Tempo rule did not move the tuning outside its targets.
