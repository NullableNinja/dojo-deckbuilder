# Corporate Ladder balance pass (Dec 12)

Owner (Dec 12): "For corporate ladder please use your best judgement for the 5 questions and proceed" and "Can you run
some simulations and figure out the best way to tweak the corporate ladder to make it better balanced?" Earlier: "Go
easier like a Capybara Go run feels."

Branch `ladder-balance`. Data only (`content/field-test.json`) plus one presentation line; no rule, engine or Standing
Orders code changed, and nothing branches on an id or a name.

## 0. In plain English

- **Before:** after the Second Printing cut-over, the Ladder had drifted much harder than its own band. Only about 37 in
  100 runs passed, a quarter of all runs died on Floors 1-2, and Floor 3's elite alone ended 14 in 100 runs. Once a
  run got going it snowballed: by Floors 6-7 a fighter had about 65 Max HP and 8 pieces of Equipment against 31-33 HP
  opponents, regular bouts cost 3-4% of HP and the bosses were won 95% of the time.
- **After:** about 59 in 100 runs pass (60 for a first-time hand player, 55-62 on Auto). Only 9 in 100 die on Floors
  1-2. No floor ends more than 11% of the runs that reach it, and the danger is spread up the building instead of
  piled at the bottom. Floors 6-7 bite back: their bosses are won 81-88% of the time and they end 12.5 in 100 runs, so
  a strong build still has to play well at the top.
- **What changed:** you start with 28 HP instead of 25; Floors 1-5 have lighter opponents; Floor 3's elites use the
  fair twists and Floor 4's carry one piece of Equipment, not two; the mid-building boss Cases carry two pieces of
  Equipment and the heavy Cases are saved for Floors 6-7, whose opponents also get more HP. The stop counter now reads
  "Stop 3 of 7 on this floor".

## 1. The five open questions, decided

The plan's own five (`docs/ladder-v2/plan.md` §11: difficulty, grudge Merit, forks, Building Notice, release) were
answered on Dec 12 (`docs/ladder-v2/OWNER-ANSWERS.md`; decisions 303 and 308) and are not reopened. The five still open
are the ones the studies and the passes after them left for the owner:

| # | Question (where it was left open) | Decision | Why, in one line |
|---|---|---|---|
| 1 | Add Floor ½ (Reception) now to fix Floor 1 deaths, or later? (half-floors proposal §10 Q4; plan P2) | **Not now.** Floor 1 is fixed with numbers; Reception stays a Phase 2 idea. | The simulator shows Floor 1 deaths were a numbers problem (a 25 HP fighter lost a third of their HP to each 12 HP opponent); 28 HP against 9 HP opponents cut Floor 1 from 10.1% to 3.0% of runs without making every run longer. |
| 2 | The fork's default for players: the quiet lane or the back stairs? (half-floors §10 Q2) | **Keep the default "the grudge-match route while above my line, else the quiet one"** for everyone. | On the retuned floors the default is best or tied for every player (novice 52%, hand 68%, Auto balanced 60.5%, against 47-60% always on the grudge route and 49-66% always quiet), and no route is a trap (every route passes 47-68%), so the fork stays a real choice and needs no new default. |
| 3 | Cut the late snowball? (`docs/ladder-v2/measure.md` "Open") | **Keep the power growth; make Floors 6-7 answer it.** | Growing strong is the Capybara Go feeling; taking toys away would make every floor feel the same. Instead the top two floors get more opponent HP and the four-Equipment Cases, so their bosses are won 81-88% (was 95-96%) and the top still ends 12.5% of runs. |
| 4 | Is the Floor 4 boss Case a spike; take Cases back to +2 Equipment? (measure.md "Open") | **Yes on Floors 4-5, no on Floors 6-7.** Mid-building Cases carry two pieces of Equipment; the heavy Cases (Middle Manager, four; Founder's Portrait, four) are late-only. | Floor 4 ended 21.5% of the runs that reached it, the worst step on the climb (opponent HP jumped 18 to 28 and the first Case brought 3-4 Equipment). Now 7.9%, level with Floor 5, and the weight sits on the floors that needed it. |
| 5 | "Stop 8 of 99" reads daunting; count per floor? (`docs/ladder-v2/qa.md` "Still open") | **Yes: "Stop 3 of 7 on this floor"** (or "on this half floor"), counting only the lane taken. | The whole-walk total is true but tells a player nothing they can act on; a floor is the unit a sitting is planned in. Presentation only (`app/ladder/ladder-page.tsx` `walkPlace`). |

## 2. Targets

Set before tuning and checked by the simulator (`TARGETS` in `scripts/measure/ladder-balance.mjs`; exit 1 when one misses):

| Target | Band | Why |
|---|---|---|
| First-time clear (novice and hand players, pooled, default route) | 50-70% | "Go easier like a Capybara Go run feels": most first runs should get to the top, but not all. |
| Each Auto style on the default route | 50-75% | Auto-continue should feel like the same game, and no style should be a trap. |
| No floor ends more than this share of the runs that reach it | 22% | No single wall that ends most runs. |
| Floors 6-7 end at least this share of all runs | 4% | The top still threatens a strong build. |
| Dead runs (lost on Floors 1-2) | at most 12% | A run should get going before it can end. |

`ladder:measure` keeps its own band (balanced 52-64%) and is re-measured below.

## 3. The simulator (`npm run ladder:balance`)

`scripts/measure/ladder-balance.mjs` plays whole runs on the **real app model**, like `ladder:measure`: Standing Orders
(`app/ladder/ladder-orders.ts` `decide`, through `app/mat/auto-continue.ts` `chainStep`) make every non-bout step, and every bout
is a real engine bout on the Second Printing, set up by `app/ladder/ladder-run.ts` `boutSetup` (twists, Cases, the Building
Notice, Spare Uniform retries and all). Seeded: the same seed, player and route always play the same run. On top of
`ladder:measure` it adds:

- **Players.** `novice` (your seat plays at Certified: a first-time player fighting by hand), `hand` (your seat at
  Master: a careful hand player), and `auto-balanced`, `auto-defensive`, `auto-offensive` (your seat on that Auto
  style's Ladder habits, as auto-continue fights). Every player makes its other choices on Standing Orders in its style
  (balanced for the hand players).
- **Routes at a fork:** `orders` (the default order), `quiet`, `fight` (the lane tagged fight or risk) and `random`.
- **Floor by floor:** runs reaching and ending on each floor; win rate and HP lost (as a share of Max HP) for bouts,
  elites and bosses; and the build at each floor's door (Max HP, cards added, Equipment, Focus) against the floor's
  opponent HP. That last table is the snowball.
- **Merit and time,** from `content/packs.json` `earnRules`: a hand bout pays 100 for a win or 40 for a loss, times the
  difficulty multiplier and the field-test effort bonus (1.5); an Auto bout pays the same result times 0.6 with no
  bonus; grudge matches pay nothing; the run commendation pays 50 a floor cleared and 200 for a pass. A hand bout takes
  9 minutes times its rounds over 5.8 (the progression model's phone figure, as in `docs/design/ladder/audit.md`), a
  grudge reel one minute and any other stop 20 seconds. Bonuses (first win of the day, streaks) and the Timesheet cap
  are left out.
- **Whether choices matter:** `--cf=N` replays N runs per player once for every fork and every incident with the other
  choice taken, from that moment on, and counts how often that changes whether the run passes.

Usage: `npm run ladder:balance -- --runs=200 --cf=10` (every player on the default route; about 40 minutes on 4
cores), `--players=novice,hand --routes=quiet,fight,random`, `--seed=2`, `--json=out.json`, `--no-targets`.

Limits: the hand players are engine policies, not people (a real first-timer may misplay more than Certified does);
fighters rotate through every fighter, so a player who sticks to a favourite sees a different rate; no Forge Five, no
upgrades and no Department References (a fresh career).

## 4. Before and after

Same seeds and fighters (`--runs=200 --cf=10`, base seed 1). Before is `main` at `82be3f5f`; after is this branch
(the merged tree replays the same runs bit for bit as the tuned commit `eb0a91f2`; checked on 12 runs).

### 4.1 Pass rate and where runs end

| Player | Before: pass | Before: lost F1/F2/F3/F4/F5/F6/F7 | After: pass | After: lost F1/F2/F3/F4/F5/F6/F7 |
|---|---|---|---|---|
| novice (hand, Certified) | 29.0% | 24 / 33 / 47 / 26 / 8 / 2 / 2 | **52.0%** | 5 / 15 / 13 / 19 / 16 / 22 / 6 |
| hand (Master) | 45.5% | 13 / 26 / 35 / 20 / 11 / 1 / 3 | **68.0%** | 3 / 11 / 12 / 10 / 8 / 10 / 10 |
| auto-balanced | 40.5% | 16 / 37 / 30 / 23 / 7 / 3 / 3 | **60.5%** | 6 / 17 / 13 / 13 / 10 / 10 / 10 |
| auto-defensive | 38.0% | 17 / 25 / 33 / 24 / 14 / 6 / 5 | **62.0%** | 6 / 8 / 10 / 11 / 13 / 18 / 10 |
| auto-offensive | 32.5% | 31 / 33 / 28 / 30 / 9 / 3 / 1 | **54.5%** | 10 / 10 / 13 / 14 / 15 / 20 / 9 |
| **pooled (1,000 runs)** | **37.1%** | | **59.4%** | |

| Measure | Before | After | Target |
|---|---|---|---|
| First-time clear (novice + hand) | 37.3% | **60.0%** | 50-70% |
| Dead runs (lost on Floors 1-2) | 25.5% | **9.1%** | at most 12% |
| Worst floor (share of runs reaching it that end there) | 23.2% (Floor 3) | **11.1% (Floor 6)** | at most 22% |
| Runs ended on Floors 6-7 | 2.9% | **12.5%** | at least 4% |
| Top run-enders | F3 elite 141, F2 elite 84, F4 elite 72, F1 bout 65 | F6 boss 45, F5 elite 37, F4 elite 35, F6 elite 33 | |

### 4.2 Floor by floor (pooled)

"Ends here": the share of runs reaching the floor that end on it. Win / HP lost: win rate and the HP a fight costs as a
share of Max HP (regular bouts, elites, bosses). "At the door": the build entering the floor.

| Floor | Ends here (before → after) | Bout win / HP lost | Elite win / HP lost | Boss win / HP lost | Opponent HP | Max HP at the door | Equipment at the door |
|---|---|---|---|---|---|---|---|
| 1 | 10.1% → **3.0%** | 89% / 34% → 96% / 23% | - | 88% / 40% → 95% / 30% | 11.4 → 8.7 | 25.0 → 28.0 | 0 |
| 2 | 17.1% → **6.3%** | 93% / 23% → 97% / 15% | 78% / 41% → 90% / 31% | 97% / 22% → 98% / 16% | 14.5 → 10.7 | 31.1 → 34.3 | 0.3 |
| 3 | 23.2% → **6.7%** | 96% / 21% → 97% / 18% | 68% / 41% → 91% / 23% | 98% / 17% → 97% / 18% | 17.8 → 15.9 | 37.9 → 41.1 | 1.3 → 1.4 |
| 4 | 21.5% → **7.9%** | 98% / 13% → 99% / 12% | 77% / 39% → 91% / 26% | 85% / 40% → 94% / 29% | 27.7 → 21.8 | 44.8 → 48.8 | 2.9 → 2.4 |
| 5 | 10.9% → **7.9%** | 100% / 6% → 100% / 8% | 92% / 30% → 90% / 32% | 86% / 36% → 93% / 27% | 29.6 → 26.5 | 51.2 → 55.0 | 4.7 → 4.1 |
| 6 | 3.8% → **11.1%** | 100% / 4% → 100% / 8% | 94% / 24% → 88% / 32% | 95% / 25% → 81% / 37% | 30.4 → 35.3 | 57.3 → 61.6 | 6.5 → 5.8 |
| 7 | 3.6% → **7.0%** | 100% / 3% → 100% / 4% | 95% / 20% → 95% / 25% | 96% / 19% → 88% / 31% | 33.0 → 40.0 | 64.6 → 68.5 | 8.2 → 7.5 |

**The snowball.** A run still grows about 2.5 times (Max HP 28 to 68, 12 cards added, 7-8 pieces of Equipment by
Floor 7), and regular bouts still fade to a few HP on the top floors: that is the Capybara Go curve, where the crowd
melts and the boss is the test. What changed is the test at the top. Before, the Floor 6-7 bosses cost 19-25% of Max
HP and were won 95-96% of the time, so a run that reached Floor 6 was all but passed (93%); now they cost 31-37% and
are won 81-88%, and a run that reaches Floor 6 passes 83% of the time.

### 4.3 Run length and Merit

| Player | Before: hours a run (a passed run) | After | Before: Merit a run | After | Before: Merit an hour | After |
|---|---|---|---|---|---|---|
| novice (by hand) | 1.71 (2.75) | 2.45 (2.85) | 1,721 | 2,618 | 1,008 | **1,070** |
| hand (by hand) | 2.03 (2.77) | 2.60 (2.87) | 2,155 | 2,859 | 1,064 | **1,100** |
| auto-balanced | 0.29 (0.48) | 0.39 (0.48) | 869 | 1,170 | - | - |
| auto-defensive | 0.30 (0.48) | 0.40 (0.48) | 905 | 1,247 | - | - |
| auto-offensive | 0.25 (0.48) | 0.38 (0.48) | 697 | 1,009 | - | - |

A passed run is the same length as before (about 30 bouts, 2.9 hours by hand); the average run is longer because fewer
end early. Merit an hour by hand rises 3-6%, because more of the bouts are wins and more runs collect floor
commendations; a passed run pays what it did. Auto hours count bout time only; the Timesheet still caps what Auto pays
a day.

### 4.4 Do choices matter?

Counterfactual: 10 runs per player, every fork and incident replayed with the other choice (763 flips before, 1,350
after; more after because runs go further).

| | Before | After |
|---|---|---|
| The other choice changes pass or fail | 8.0% | 8.7% |
| at a fork | 15.7% | 12.5% |
| at an incident | 6.6% | 8.1% |
| changes the floor reached | 14.9% | 12.5% |

About one fork in eight decides the run either way, and one incident in twelve: choices matter without any single one
being a trap. Fewer forks decide a run now because fewer runs are on a knife edge early.

### 4.5 Routes at the fork

After: each forced route is 100 runs per player (seeds 0-99); the default route's column is the 200-run figure from
4.1 (seeds 0-199). At 100 runs a pass rate has a standard error of about 5 points.

| Player | Default (fight above the line, else quiet) | Always quiet | Always the grudge route | Random |
|---|---|---|---|---|
| novice | 52.0% | 49.0% | 47.0% | 53.0% |
| hand | 68.0% | 66.0% | 60.0% | 57.0% |
| auto-balanced | 60.5% | 56.0% | 53.0% | 48.0% |

Before, the same way (main at `82be3f5f`):

| Player | Default | Always quiet | Always the grudge route | Random |
|---|---|---|---|---|
| novice | 29.0% | 36.0% | 35.0% | 27.0% |
| hand | 45.5% | 48.0% | 45.0% | 41.0% |
| auto-balanced | 40.5% | 36.0% | 36.0% | 38.0% |

Before, every route ended a quarter to a third of runs on Floors 1-2 (dead runs 17-31% by route), so the fork hardly
mattered next to the early walls.

No route dominates and none is a trap: the fork trades a grudge match's Equipment and Petty Cash against a safer stop,
and the default's "fight while healthy" reads the HP line the way a careful player would. Merit an hour by hand is a
little higher on the quiet route (no grudge reels, which pay nothing), within noise of the default.

### 4.6 A second seed, and `ladder:measure`

A second base seed (100 runs per player, seed 2) agrees: pooled pass 59.6% (novice 54%, hand 65%, Auto balanced 61%,
defensive 57%, offensive 61%), dead runs 9.4%, worst floor Floor 6 at 12.5%, Floors 6-7 end 12.4% of runs; every target
holds.

After merging main's decisions 333-338 (which touch run-effect merging and the engine's choice queue), a confirmation
sweep on the final tree (100 runs per player, seed 1, seeds 0-99) holds every target: pooled pass 56.2%, dead runs
11.0%, Floors 6-7 end 12.4% of runs; novice 45%, hand 66%, Auto balanced 58%, defensive 60%, offensive 52%. Novice reads lower than the
200-run 52%; at 100 runs a pass rate carries about 5 points of noise, and the first-time pair still lands at 55.5%.

`npm run ladder:measure -- --runs=90` (its own settings: Auto styles on default orders; band balanced 52-64%):

| Style | Before (main, 150 runs, seed 1) | After, seed 1 (90 runs) | After, seed 2 (90 runs) |
|---|---|---|---|
| balanced | 42.0% (lost 13/28/22/15/4/2/3) | **60.0%** (2/8/6/8/7/3/2) | **60.0%** (4/7/8/7/3/5/2) |
| defensive | 40.7% (15/20/23/14/9/5/3) | 58.9% (3/6/4/3/6/9/6) | 57.8% (4/6/8/4/5/9/2) |
| offensive | 36.0% (24/24/18/22/5/3/0) | 50.0% (5/5/9/7/10/6/3) | 62.2% (2/7/9/1/1/10/4) |

Balanced lands at 60.0% on both seeds, inside the band (it was outside it on main). Paid bouts per passed run stay
27.3-27.6 (plan 2: 27), and grudge matches are won 91-92%.

### 4.7 The agent at the player's default Auto style instead of Master

The lead's cleanup plan will make "your agent" play the player's own Auto style everywhere (no more Master peeking at
the opponent's hand). The default style is balanced, so `hand` (Master) against `auto-balanced` on the same seeds
and fighters is the size of that change:

| Same seeds | Master (`hand`) | Default style (`auto-balanced`) | Change |
|---|---|---|---|
| After, seed 1, 200 runs: pass | 68.0% | 60.5% | -7.5 points |
| After, seed 1: dead runs (Floors 1-2) | 7% | 12% | +5 points |
| After, seed 1: lost F1/F2/F3/F4/F5/F6/F7 | 3/11/12/10/8/10/10 | 6/17/13/13/10/10/10 | most of the gap is Floors 1-2 |
| After, seed 2, 100 runs: pass | 65.0% | 61.0% | -4 points |
| Before (main), seed 1, 200 runs: pass | 45.5% | 40.5% | -5 points |

So the switch costs about 4-8 points of pass rate, mostly on Floors 1-2, and the tuned numbers stay inside every target
with the agent on the default style (Auto balanced 60.5% / 61.0%, dead runs 12%, at the edge of the 12% limit). If that
change lands, the first lever is Floor 2 (its elite and bouts), not the top floors.

Room for Pay Grades (later wave): the base difficulty sits mid-band (first-time clear 60% of a 50-70% band, Auto
55-62%), so harder per-fighter layers can be stacked on top without retuning the base floors.

## 5. What changed (`content/field-test.json`)

| Knob | Before | After |
|---|---|---|
| `startingHp` | 25 | **28** |
| `eliteHpBonus` (every elite) | 6 | **4** |
| Floor 1 `opponentHp` / `bossHpBonus` | 12 / 4 | **9 / 3** |
| Floor 2 `opponentHp` | 15 | **11** |
| Floor 3 `opponentHp` / `eliteTwists` | 18 / mid | **16 / early** |
| Floor 4 `opponentHp` / `bossHpBonus` / `eliteTwists` | 28 / 10 / upper | **22 / 6 / mid** |
| Floor 5 `opponentHp` / `bossHpBonus` | 30 / 11 | **27 / 9** |
| Floor 6 `opponentHp` / `bossHpBonus` | 31 / 12 | **36 / 14** |
| Floor 7 `opponentHp` / `bossHpBonus` | 33 / 14 | **40 / 20** |
| Case The Auditor | mid and late, 3 Equipment | **mid only, 2 Equipment** |
| Case The Regional Rep | mid and late, 5 HP and 3 Equipment | **mid only, 5 HP and 2 Equipment** |
| Case Performance Bonus | mid and late, 3 HP and 3 Equipment | **mid only, 3 HP and 2 Equipment** |
| Case Middle Manager | mid and late, 1 Focus and 4 Equipment | **late only**, unchanged |
| Case The Founder's Portrait | every band, 1 Focus and 3 Equipment | **late only, 1 Focus and 4 Equipment** |

Each changed Case's `text` restates its new numbers, and the elite twists' `summary` names the floors each pool now
serves (early: Floors 1-3, mid: 4, upper: 5, late: 6-7). Difficulty levels, twists' own numbers, the Spare Uniform,
win heals, the Infirmary, Petty Cash, merchants, grudge matches, Reputation (still off) and every event are unchanged.

Tests: `tests/fixtures/ladder-offers.json` is re-recorded for the bout setups' HP and difficulty only (a check confirmed
every seed, opponent, offer and draw is unchanged); `tests/ladder/ladder-run.test.mjs` reads the new 28 HP start;
`tests/ladder/ladder-data.test.mjs` the new Floor 1 HP. New: `tests/ladder/ladder-balance.test.mjs` (a hand-like and an Auto run
finish, a forced route is taken, the counterfactual replays, the run is seeded).

Copy note, not changed here: the Performance Bonus Case says "win for a Desk Item" but its prize is +1 Max HP (there
are no Desk Items on the Ladder yet). Card and event copy is the owner's one-at-a-time pass.

## 6. Overlap with Story Mode (facts only)

The owner worries the two modes overlap; a separate study is running. What this pass ran into:

- **Same engine pieces.** `app/ladder/run-kit.ts` (offers, rerolls, seat positions, seeded draws) is "shared by the Corporate
  Ladder and Story Mode"; `engine/run/events.mjs` is "the board-free part of Story v2's event layer" and imports Story's
  `engine/story/conditions.mjs`.
- **Same run rules.** Both carry HP between bouts and heal half the HP lost on a win (`winHealShareOfLost` 0.5 in
  `content/field-test.json` and `content/story/story-mode.json`); both have a Spare Uniform that puts you back in at half
  HP; both have elites and a boss that ends the stretch; both have office incidents with choices, a run currency (Petty
  Cash / Receipts) and a merchant; both are dealt from the Second Printing.
- **Same play shell.** Both offer Watch, Take over and a quick result for bouts, and both have a daily hook that is the
  same for everyone (the Building Notice / the Night Shift).
- **Same reference.** Both cite Capybara Go (owner, Dec 7 for Story v2; Dec 12 for the Ladder).
- **Where they differ today.** Length: a Story chapter is 3-4 bouts and 10-15 minutes; a passed Ladder run is about 30
  bouts and 2.9 hours by hand (this simulator). Growth: Story levels up with XP and picks perks on a dice board; the
  Ladder grows through finds, the Supply Closet, elites' Locker Keys and the merchant on a fixed floor plan with forks.
  Pay: Story is finite and always pays its Merit, never charged to the Timesheet (decision 280); the Ladder is
  repeatable and its Auto bouts are charged to the Timesheet at 60%.
- **One number for the study:** on the Ladder a run that reaches Floor 6 now passes 83% of the time and regular bouts
  there cost 4-8% HP, so the Ladder's last third plays like a boss rush; Story's chapters are short enough that every
  chapter ends on its boss. If the study wants the modes further apart, the Ladder's length and its fork-and-floor
  structure are its most distinct features.

## 7. How the owner tries it

- Play: open the Ladder, pick any fighter and clock in. The first floor should feel forgiving; Floors 6-7's bosses
  should feel like real fights even with a big build. The stop line under the map reads "Stop 3 of 7 on this floor".
- Watch it on Auto: Standing Orders, then Auto-continue; a balanced run should pass a little more often than not.
- Re-run the numbers: `npm run ladder:balance -- --runs=200 --cf=10` (about 40 minutes) or a quick look with
  `--runs=40 --players=novice,auto-balanced`. `npm run ladder:measure -- --runs=90` keeps the older band check.

## Files

- `scripts/measure/ladder-balance.mjs`: the simulator and its targets; `tests/ladder/ladder-balance.test.mjs`.
- `content/field-test.json`: the knobs above. `app/ladder/ladder-page.tsx`: the per-floor stop counter.
- `docs/ladder-v2/measure.md`: marked superseded where its numbers were measured before the cut-over.
