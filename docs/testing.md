# Testing and guardrails

Cleanup wave 0h added three guardrails. They let the rest of the cleanup move code around and prove nothing broke:

1. a fast/slow test split;
2. seeded equivalence digests for every bout runner;
3. a code-health ratchet.

## Test tiers

| Command | Runs | When |
| --- | --- | --- |
| `npm test` | the fast tier: every test file not on the slow list | every change, every push |
| `npm run test:slow` | the slow tier: long simulations and sweeps (`tests/slow-tests.json`) | before merging to `main`; `npm run verify` runs both |
| `npm run test:all` | both tiers in one run | when you want everything at once |

In CI the two tiers run in separate jobs beside each other (`.github/workflows/deploy-pages.yml`): `verify` runs `npm run verify:fast` (the checks, the fast tier and the build) and `test-slow` runs the slow tier as two parts in parallel, `test-slow (1 of 2)` and `test-slow (2 of 2)` (`npm run test:slow -- --part k/2`, balanced by the `seconds` in `tests/slow-tests.json`, so keep those measured). The deploy waits for all of them. Locally, `npm run verify` is `verify:fast` followed by the slow tier: everything the two jobs run.

`scripts/check/run-tests.mjs` finds the test files itself:

- **Where it looks.** `tests/*.test.mjs` plus `tests/<folder>/*.test.mjs`. The `fixtures` folder is skipped.
- **Adding a test.** A new test file joins the fast tier without editing `package.json`.
- **The slow tier.** It is exactly the files listed in `tests/slow-tests.json`. Nothing else decides it.
- **Extra flags.** Anything after `--` goes to `node --test`, for example `npm test -- --test-name-pattern=Ladder`.

### How the tiers were decided

Tiers are decided by measured runtime, not by judgement:

- **The rule.** A file is slow when it takes 10 seconds or more on its own (`thresholdSeconds` in `tests/slow-tests.json`).
- **How it was measured.** Each file ran on its own with `node --experimental-strip-types --test <file>` in a 4-core container on 2026-12-12.
- **The result.** The slow tier is 19 files and about 830 of the suite's roughly 1,080 CPU-seconds. `card-trials` alone is about 430 s.
- **The fast tier.** It runs in about 1.5 minutes of wall time.
- **The card trial in shards (2026-12-22).** The card trial was one test file that played every wired card on one core, the slow tier's long pole. It is now three shard files, `tests/engine/card-trials-shard-<n>.test.mjs`, from `tests/helpers/card-trials.mjs`: the same cards on the same seeds, every card in exactly one shard, so `node --test` plays them side by side. `card-trials.test.mjs` checks the split and stays in the fast tier. (`node --test` starts files in sorted path order whatever order it is given, so a file list cannot reorder them.)

To re-measure, run `node scripts/check/run-tests.mjs measure`:

- It times every file one at a time.
- It prints the files at or over the threshold.
- Copy that list into `tests/slow-tests.json` and update `measuredOn`.

Moving a file between tiers never changes its assertions. Tiers only change when the file runs.

## Equivalence digests

`tests/equivalence/*.test.mjs` play every bout runner over a fixed set of seeds (`SEEDS` in `tests/equivalence/harness.mjs`). Each run is reduced to a small digest:

- the winner, rounds and final HP;
- a hash of the decision log;
- the Merit receipt and payroll it files.

`tests/equivalence/digests.json` holds the digests as last recorded. A test fails when a runner no longer plays the same. That is the proof a refactor needs: the one auto-play runtime, the `engine/` Ladder move, folder renames.

| Runner | File | What is digested |
| --- | --- | --- |
| `engine-quick-duel` | `engine.test.mjs` | a Second Printing Quick Duel played out by the engine's bots, in each strategy |
| `ladder-one-tap` | `ladder.test.mjs` | one-tap auto-battle of a fresh run's first stop (seat 0 at Master), its receipt and payroll |
| `ladder-auto-styles` | `ladder-auto-styles.test.mjs` (slow) | whole runs on auto-continue orders in every Auto style, every bout filed for Merit |
| `story-watch` | `story.test.mjs` | a Story bout watched to the end at 2x, filed for Merit |
| `story-quick-file` | `story.test.mjs` | a Story bout quick-filed, filed for Merit |
| `story-take-over` | `story.test.mjs` | the save the mat resumes when a watched bout is taken over at its middle strike |
| `story-hand-back` | `story.test.mjs` | taken over, two turns by hand, handed back, played out and filed |
| `story-chapter` | `story.test.mjs` | a whole Story chapter board run on the auto policy |
| `quarterly-review` | `quarterly-review.test.mjs` | a coached Quarterly Review bout, its damage score and payroll |
| `job-board-dispatch` | `job-board.test.mjs` | every contract on a fixed day's board dispatched (as the panel's `sendCrew` does) and paid |
| `away-sparring` | `away.test.mjs` | an away round: accrue, play the sheet's reports, file for Merit, collect |
| `forge-sparring` | `forge-sparring.test.mjs` | a forged design's sparring report, on both printings |
| `career-reducer` | `career.test.mjs` | a seeded script of filings applied to a fresh career, and its Dojo Record code |
| `save-round-trip` | `save.test.mjs` | a veteran device's save sent through a transfer code to a fresh device |

Notes on particular runners:

- **Ideas Lab engine-bouts.** These are not on `main`, so there is no digest yet. Add one in its own file when they land.
- **Job Board dispatch.** It is due to be deleted. It keeps a digest until then, so its removal shows as a known change.

### Rules for digest cases

- **Deterministic.** Every case uses seeded RNG only and the fixed clock (`DAY` and `AT` in the harness).
- **No live career.** The career store's card pool and career-only rules are switched off for every digest.
- **Base roster only** (decision 368). Every digest plays on the 41 base fighters (`tests/fixtures/base-roster.mjs`), so a fighter dropped into `content/additions/` never moves one. `tests/equivalence/base-roster-pin.mjs` pins the generated card data in place. It must be the **first** import of every `tests/equivalence/*.test.mjs` file, because some app rosters are copied when their module loads. `tests/equivalence/roster.test.mjs` checks that every roster the runners deal from is the base roster.
- **Hashed, not stored.** Decision logs and receipts are hashed with `stableHash` (sha256 of key-sorted JSON). `digests.json` stays small, and a diff still shows which runner and case moved.
- **No compression bytes.** Nothing hashes compressed output, because a Node or zlib upgrade could change it.

### Re-recording

```sh
DIGESTS_RECORD=1 npm run digests:record
```

`scripts/build/record-digests.mjs` works like this:

- **It refuses to run** without `DIGESTS_RECORD=1`.
- **It records from scratch,** so a deleted runner drops out of the file.
- **It replays at once** to prove the new digests reproduce. The run fails if a runner is not deterministic.

Re-record only when behaviour is meant to change, and say why in the commit. A refactor that claims "no behaviour change" must pass the digests as they are.

At the end of cleanup wave 0, after every wave 0 branch has merged, run the command above once on `main`. The digests then describe the code that ships. Later waves compare against that.

## Shared game fixture

`tests/fixtures/game.mjs` gives tests one seeded way to deal and finish a game. Existing tests can adopt it when they are next touched:

| Export | What it is |
| --- | --- |
| `secondPrintingData` | the live Second Printing pack, as the app deals it |
| `fighters` | every fighter |
| `fighterFor(seed, seat)` | the fixed fighter a seed puts in a seat |
| `quickDuel({ seed, strategies, characters, table })` | a seeded two-seat Quick Duel |
| `playOut(game)` | plays the game to its end with the engine's bots |
| `boutSummary(game)` | winner, reason, rounds, turns, final HP, decision count and decision hash |
| `canonicalJson` / `stableHash` | key-sorted JSON and its short sha256 |

## Code health ratchet

```sh
npm run health                 # compare with code-health.baseline.json; exit 1 if any number got worse
npm run health -- --update     # re-record the baseline after a cleanup lowered the numbers
npm run health -- --json       # the full measurement
```

`scripts/check/code-health.mjs` has no dependencies. A small lexer blanks strings, comments, templates and regexes, and the script then reads the code. It scans `app`, `engine`, `src`, `scripts`, `tests` and `desktop`; it also scans `content` for leftovers.

| Measure | What counts |
| --- | --- |
| Big files | files over 500 lines, and the total lines over that limit |
| Long functions | block-bodied functions over 60 lines (from `{` to `}`), and the total lines over that limit |
| Silent catches | `catch` blocks and `.catch(...)` handlers that do not rethrow, use the error or log it (`console.*`, `report*`, `reject`) |
| Circular imports | groups of modules that import each other through static, non-type imports (dynamic `import()` is lazy and not counted) |
| Broken imports | relative imports of a file that does not exist (a deleted or renamed module) |
| First Printing leftovers | mentions of "first printing", `first-printing`, `firstPrinting` or `FIRST_PRINTING` in code and canonical content |

The gate compares totals only, so moving or renaming a folder never fails it. When it fails, it lists:

- the files whose own numbers rose;
- any new missing modules;
- any new import cycles.

When a cleanup lowers a number, lock it in with `--update` in the same commit.

The script measures with heuristics, not a full parser. It is consistent, which is all a ratchet needs, but a count can be off by one in odd code.
