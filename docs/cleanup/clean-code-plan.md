# The Great Cleanup, part 1: the Clean Code pass

Read-only study of `origin/main` at `439bd0da` (Dec 12, after `sp-retire` steps 3/4a and mobile batch 12), plus the
open branches `sp-retire` (step 4c pending), `ideas-10`, `mobile-audit`, `mobile-fix-13`. Nothing was committed.
Measurements were made with a throwaway TypeScript-AST script over `app/ engine/ scripts/ tests/ src/` (880 code
files, 23,912 functions). Skill used: `.claude/skills/clean-code-skill/` (SKILL.md, cheatsheet.md).

Owner framing: one interconnected cleanup of the code (Martin Clean Code), the repo (organize, take out the trash)
and the game (modes easier to see and play). This document is the code part, and it is sequenced so it rides on the
repo and game parts instead of fighting them.

---

## 1. What the code looks like today

### 1.1 Size

| Area | Files | Code lines |
|---|---:|---:|
| `app/` (474 .ts/.tsx + 116 .css, **all in one flat folder**) | 590 code | 74,041 |
| `engine/` (55 top-level modules + `story/` 25 + `run/` 5) | 89 | 24,933 |
| `tests/` (221 test files, 2,185 `test()` calls) | 249 | 37,260 |
| `scripts/` | 68 | 8,044 |

Line counts understate the engine: `engine/game-base.mjs` is 293 KB, `second-printing-game.mjs` 242 KB and
`effect-program.mjs` 239 KB (lines average 80+ characters; 3,009 lines in the tree are over 200 characters).

**Top 40 files by lines** (bytes in brackets where the line count hides the size):

| # | Lines | File | | # | Lines | File |
|--:|--:|---|---|--:|--:|---|
| 1 | 4816 | app/mat/mat.css | | 21 | 603 | app/forge/card-forge.css |
| 2 | 3634 | engine/game-base.mjs (293 KB) | | 22 | 589 | app/mat/mat-view.ts |
| 3 | 3456 | engine/game.mjs (242 KB) | | 23 | 578 | tests/engine/repeat-strikes.test.mjs |
| 4 | 2844 | engine/effects/effect-program.mjs (239 KB) | | 24 | 572 | app/mat/engine-session.ts |
| 5 | 2077 | tests/engine/game.test.mjs | | 25 | 566 | engine/arena-rules.mjs (deleted by sp-retire 4c) |
| 6 | 1916 | app/ui/globals.css | | 26 | 558 | tests/career/career.test.mjs |
| 7 | 1356 | app/mat/match-table.tsx (124 KB) | | 27 | 555 | app/mat/phone-mat.tsx |
| 8 | 1257 | engine/economy/collection.mjs | | 28 | 551 | app/mat/match-hand.css |
| 9 | 984 | engine/bots/difficulty.mjs | | 29 | 533 | app/ladder/ladder-page.tsx |
| 10 | 803 | app/cards/card-inspector.css | | 30 | 529 | app/mat/phone-mat.css |
| 11 | 794 | tests/story-mode-run.test.mjs | | 31 | 528 | engine/combos/combo-programs.mjs |
| 12 | 793 | scripts/story/measure-story-mode.mjs | | 32 | 514 | app/career/personnel-page.tsx |
| 13 | 789 | app/career/career.ts | | 33 | 498 | app/cards/card-inspector.tsx |
| 14 | 760 | app/story-mode.ts | | 34 | 491 | engine/story/package-check.mjs |
| 15 | 745 | tests/engine/boss-cards.test.mjs | | 35 | 477 | tests/story/story-engine.test.mjs |
| 16 | 737 | app/ladder/ladder-run.ts | | 36 | 477 | engine/effects/character-abilities.mjs |
| 17 | 680 | app/shell/companion-app.tsx | | 37 | 472 | tests/engine/locations.test.mjs |
| 18 | 674 | app/forge/card-forge-page.tsx | | 38 | 472 | tests/engine/location-events.test.mjs |
| 19 | 673 | engine/effects/location-compositions.mjs | | 39 | 472 | app/story-mode-page.tsx |
| 20 | 624 | app/story/story.css | | 40 | 471 | (several near 470) |

8 files are over 1,000 lines, 33 over 500.

### 1.2 Long functions (F: "small, then smaller")

102 functions are over 60 lines (engine 23, app 70, scripts 7, tests 2); 41 over 100; 17 over 200.

| Lines | Function | Note |
|--:|---|---|
| 1189 | `engine/economy/collection.mjs:69 createEconomy` | a whole module inside a closure: 132 inner functions (packs, wallet, stamps, career schema, migrations) |
| 684 | `engine/effects/effect-program.mjs:2031 step` | the effect-op interpreter: an if-chain plus 22 `case`s (G23: a dispatch table of op handlers wants out) |
| 658 | `engine/game.mjs:2714 host` | one object literal adapting Game to effect programs (seat, strike, zones, statuses, durability) |
| 541 | `engine/arena-rules.mjs:23 withStatusEffects` | deleted by sp-retire 4c |
| 491 | `app/mat/match-table.tsx:297 QuickDuelTable` | 28 `useState`, 30 `useEffect`, 81 imports in the file |
| 427 | `app/forge/card-forge-page.tsx:246 CardForgePage` | |
| 388 | `engine/bosses/boss-seat.mjs:41 withBossSeat` | class-in-a-function mixin |
| 312 | `scripts/story/story-mode-check.mjs:111 storyModeProblems` | |
| 304 | `app/career/career.ts:422 createCareerStore` | the Merit ledger and career reducer in one closure |
| 297 | `app/shell/companion-app.tsx:384 CompanionApp` | the router: 33 lazy pages, 19 effects, 60 imports |
| 271 | `app/labs/design-lab.tsx:171 DesignLab` | internal route |
| 258 | `engine/effects/effect-program.mjs:1016 choice` | |
| 248 | `engine/game-base.mjs:1741 applyStructuredEffect` | still live for fighters' canonical cards |
| 244 | `engine/game-base.mjs:1202 evaluateConditions` | |
| 228 | `app/ladder/ladder-page.tsx:304 FieldTestPage` | Corporate Ladder page |
| 228 | `app/collection/pack-ceremony.tsx:88 PackCeremony` | |
| 210 | `app/play/play-setup.tsx:157 SetupView` | |
| 189 | `engine/effects/effect-program.mjs:417 conditionsPass` | |

Full list (102 rows) was produced by the AST script; it is cheap to regenerate (section 4.1 turns it into a check).

### 1.3 Duplicate logic clusters (G5, the root of most of the mess)

**A. Bout runners: at least 11 ways to drive a game to its end.**

| Where | How it runs |
|---|---|
| `engine/game-base.mjs:3369 Game.run({policy,maxSteps})` | the engine loop (simulators, replay, field-data, balance) |
| `app/mat/engine-session.ts:489 EngineSession.runToEnd(limit)` | the app loop with seat controllers |
| `app/mat/auto-runner.ts:42 playsToEnd` | wraps `runToEnd`, swallows faults, files the finished-away match |
| `app/mat/auto-battle-controls.ts:75 skipToResult` | `runToEnd` or `over` |
| `app/mat/match-table.tsx:422` | inline `runToEnd` in the mat component |
| `app/story/story-bout-play.ts:44 playToEnd`, `:52 playSagaBout`, `:107 quickFileSagaBout` | Story Mode's own loop, outcome and receipt |
| `app/ladder/ladder-bout.ts:41 autoBattle` | Corporate Ladder: builds its own session, policy and reel |
| `app/career/away-sim.ts:45 playReport` | Sparring Reports |
| `app/learn/sensei-review.ts:35`, `app/replay/replay-code.ts:14`, `engine/card-trials.mjs:223` | hand-rolled `advanceAutomaticEvents` loops |
| `engine/replay.mjs:42`, `engine/story/sim.mjs:139 simBout` | replay loop; Story sim's abstract bout |
| `scripts/measure/field-data.mjs:59`, `scripts/measure/simulate-modes.mjs:42`, `scripts/probes/difficulty-benchmark.mjs:40` | each picks its own policy and `maxSteps` (60k, 200k, default 100k) |

Policies are built four different ways (`difficultyPolicy`, `coachedPolicy`, `autoStyleById`, `seatedPolicy`). This is
exactly the owner's question "all auto play running from the same code"; the Clean Code pass must not do it
separately (section 3, dependency D2).

**B. Reward filing: one ledger, seven gates.** `careerStore.recordMatch(receipt)` is the real ledger
(`app/career/career.ts:603`), but each caller builds a receipt and re-checks "is this a career?" on its own:
`career-match.ts:96`, `field-test-page.tsx:407`, `use-auto-continue.ts:67`, `auto-continue.ts:89`,
`quarterly-review-panel.tsx:135`, `saga-pay.ts:12`, `forge-ledger-record.ts:17`. Story Mode also has its own ledgers
(`engine/story/ledger.mjs`, `app/story/story-ledger.tsx`, `saga-receipt.tsx`), the Forge one (`forge-ledger*.ts`), the Ladder
pays through Timesheet/PTO (`engine/economy/timesheet.mjs`, `paid-time-off.mjs`), and Payroll has three helpers
(`payroll-reveal.ts`, `payroll-combine.ts`, `merit-split.ts`). `engine/economy/collection.mjs` credits Merit in two places
(`:453`, `:762`).

**C. Storage records: one adapter, forty-three parsers.** `app/platform/save-store.ts` is "the one door every save goes
through", but by its own header each module "keeps its own reducer, its own parsing and its own try/catch". 43 modules
do `JSON.parse(storage.getItem(...))` by hand; 9 still touch `window.localStorage` directly
(`story-mode-store`, `story-mode-status`, `forge-binder-store`, `forge-ledger-store`, `personnel`, `living-dojo`,
`forge-five`, `save-store`, `src/playtest-vfx-runtime`); 9 modules define their own `storage()`/`browserStorage()`
helper (`forge-binder-store`, `forge-ledger-store`, `finished-bouts`, `workshop-store`, `match-filing`, `career`,
`auto-runner`, `auto-battle-controls`, `auto-finished`).

**D. Smaller families with the same shape:** six verdict components (`case-`, `exam-`, `field-test-`, `job-`,
`story-mode-verdict`, `match-verdicts`), six launchers (`daily-`, `kata-`, `orientation-`, `saga-`, `story-launch`,
`launch-queue`), five progress trackers (`belt-`, `fundamentals-`, `job-`, `kata-`, `series-progress`), six reel
modules (`auto-reel`, `bout-reel*`, `live-reel`, `replay-reel`).

### 1.4 Naming drift (N1/N4: names that lie or encode history)

- **Printing era in names.** After sp-retire there is one printing, yet "Second Printing" appears 782 times in 133
  files, `SP:` key literals in 18 files, and "First Printing" 203 times in 81 files (149 still after sp-retire 4c).
  `engine/game.mjs` *is* the game; `engine/game-base.mjs` is its base class. 26 test files are named
  `second-printing-*`, three of them by work wave (`-combos-wave3`, `-combos-wave4`, `-locations-wave5`, `-wave6`).
- **Feature versions in names.** `scripts/story/story-change-ledger.mjs`, `tests/story/story-change-ledger.test.mjs`,
  `tests/story/story-space-info.test.mjs`, `tests/story/story-arc-one.test.mjs`, `tests/ladder/ladder-walk.test.mjs`,
  `scripts/forge-v5-check.cjs`, `tests/forge/forge-poses.test.mjs`, `scripts/preserve-old-review.mjs`.
- **One mode, three code names.** Story Mode is `saga-*` (34 modules, the live v2), `story-*` / `story-mode-*` (31
  modules, mostly the Classic boards the owner wants retired) and route `#campaigns/story`. The Corporate Ladder is
  `field-test*` (its pre-rename name) and `ladder-*`. Career/Personnel/Payroll/Timesheet overlap. A reader cannot
  map a player-facing mode to its code without a guide.
- **Mechanics named for their origin.** `playtest.tsx` / `playtest.css` (4,816 lines) are the Play setup and the
  shared mat styles, not a playtest; `quick-duel-table.tsx` hosts every mode's mat, not only Quick Duel.

### 1.5 Dead code (rough; verify before deleting)

- **485 exported names never imported anywhere** (tests included) in 219 files: 400 in `app/`, 83 in `engine/`.
  Biggest: `story-mode-data.ts` 22, `collection.ts` 13, `workshop.ts` 12, `saga-package.ts` 10. Many are only
  "export not needed" (used inside their own file), which still widens the surface.
- **22 orphan files**: 20 scripts nothing calls (`commendation-probe`, `forge-upgrade-probe`, `forge-v5-check`,
  `forge-browser-check`, `kata-forge`, `ledger-set`, `perf-veteran-save`, `play-phone-check/-shots`,
  `preserve-old-review`, `project-living-dojo`, `route-smoke`, `measure-result`, `offline-server`, ...) plus two
  `.d.ts` shims.
- **Dead CSS (upper bound; dynamic class names inflate it):** class selectors with no textual reference in any
  source: `playtest.css` 60 of 239, `globals.css` 30/303, `saga.css` 21/240, `phone-mat.css` 15/166,
  `card-inspector.css` 12/64, `quick-duel-hand.css` 9/128. The classic mat's deletion (M12 step 2) left most of the
  `playtest.css` ones.
- **sp-retire 4c** (pending on its branch) already deletes ~2,300 engine lines (`arena-rules`, `simulate`,
  `coverage`, `behavioral-coverage`, `experiments`, `boss-blitz`, `cli`, `parallel-*`, `scenarios`) and their
  tests; M13 deletes the rest of the First Printing runtime. Do not duplicate that work.

### 1.6 Circular imports (6 strongly-connected groups, static imports only)

- `app/mat/mat-view.ts` <-> `app/mat/engine-session.ts` <-> `app/mat/auto-battle-controls.ts`
- `app/ladder/ladder-orders.ts` <-> `app/ladder/ladder-run.ts`
- `app/platform/avatar-catalog.ts` <-> `app/platform/user-preferences.ts`
- `app/mat/pose-sequence.ts` <-> `app/mat/fighter-sprites.ts`
- `engine/story/ledger.mjs` <-> `engine/story/saga.mjs`
- `engine/story/spaces.mjs` <-> `board.mjs` <-> `effects.mjs`

### 1.7 Boundaries

- **The app sees the engine as `any`.** `app/platform/engine-modules.d.ts` is `declare module "*.mjs";` and `tsconfig`
  includes only `src` and `app`, with `allowJs: false`. 48 app files import 41 distinct engine modules with no
  types, so an engine rename or signature change is caught only by tests. ("Wrap the boundary; code to the
  interface you wish you had.")
- Good: the engine imports nothing from `app/` except data paths in `rules-loader.mjs`; no card-ID branches were
  found in `engine/` or `app/`; the only non-seeded randomness in `engine/` is `cli.mjs` (deleted by 4c).

### 1.8 Error handling

107 `catch { /* comment */ }` blocks in `app/` + `engine/` swallow errors silently (e.g. `quick-duel-table.tsx:422`
"an engine fault: the bout stays open on Auto"). Some are right (blocked storage), but they are indistinguishable from
bugs hiding. 153 `as unknown as` casts in `app/`, mostly at the untyped engine boundary and JSON imports.

### 1.9 Tests (T1-T9, F.I.R.S.T.)

- **The test list is a merge-conflict machine.** `package.json` `"test"` is one line listing all 221 test files by
  hand. `package.json` was touched by **154 commits since Dec 1**; every new test is a guaranteed conflict on that line
  across parallel branches (main took 312 merges in 12 days, 31 mentioning renumbering or conflicts).
- **33 test files assert on source text** (`readFileSync` of `.tsx/.css/.ts` + regex), about 140 such assertions;
  `phone-pages.test.mjs` alone has 29. They break on harmless refactors (T: tests coupled to implementation) and
  will fight every rename and file split in this plan.
- **Fixtures are re-invented**: 17 test files define their own `newGame`/`createSecondPrintingData`/`createGame`
  builder (`newGame` 14 times); 56 call `loadGameData` directly.
- **Names by work wave, not behaviour** (`wave3`..`wave6`, `m2a`, `v2-next`), and test files map poorly to modules
  (one `second-printing-game.test.mjs` of 2,077 lines).
- **Not Fast (the F in F.I.R.S.T.).** A run of main's full suite in this 4-CPU container was still going after 15
  minutes with 0 failures so far. Slowest single tests seen (parallel run, so inflated): auto-styles "the styles
  play measurably differently" 194 s, "every habit's default is the level's own judgement" 67 s, an Auto
  preview test 21 s, First Printing Boss Blitz replays 19 s (deleted by 4c), full Boss Blitz matches 8 s. Measurement
  sweeps belong in a `test:slow` / nightly tier, with a small seeded sample in the default suite.
- Strengths to keep: everything is seeded, fingerprint/golden tests already exist (`engine:fingerprint`,
  `second-printing-fingerprint.test.mjs`, 13 files with digests), 2,185 tests, and the engine is deterministic.

### 1.10 Where the conflicts are (churn since Dec 1, commits per file)

`companion-app.tsx` 86, `quick-duel-table.tsx` 80, `second-printing-game.mjs` 72, `globals.css` 64,
`effect-program.mjs` 56, `second-printing-game.test.mjs` 48, `field-test-page.tsx` 42, `playtest.tsx` 41,
`career.ts` 37, `phone-mat.tsx` 35, `engine-session.ts` 31, `collection.mjs` 30, `site-navigation.ts` 30,
`career-payroll.tsx` 30. The biggest files are also the hottest, so splitting them is both the biggest clean-code win
and the biggest conflict risk. 967 commits landed on main since Dec 1.

---

## 2. Principles for this pass

1. **Behaviour-preserving only.** Every refactor merge is green on `npm test`, `npm run build`, `game:check`, and a
   new seeded-equivalence suite (4.1) whose digests must be byte-identical before and after. A change that moves a
   digest is not a refactor and goes to the feature owner.
2. **Saves are migrated, never lost.** No storage key is renamed in this pass. If a later step must rename one, it goes
   through `runSaveMigrations` with a round-trip test on a real exported save fixture.
3. **Small merges, one owner per module at a time.** A refactor PR touches one area (table in 3.2), lands within the
   day, and is announced in the branch queue so feature work rebases once.
4. **Ratchet, don't block.** New rules fail CI only for *new* violations; the existing ones live in a baseline file
   that only shrinks. Concurrent branches never break because someone else's old code is long.
5. **Delete before you refactor.** Trash out first (sp-retire 4c, M13, Classic boards, dead exports), so nobody
   polishes code that is about to go.
6. **Consolidate with the feature, not beside it.** The bout runner and reward filing are being redesigned by the
   auto-play unification and the Story/Ladder work; the Clean Code pass supplies tests and conventions and cleans up
   afterwards, it does not build a parallel version.

---

## 3. The phased plan

### 3.1 Sequence and dependencies

```
P0 Guardrails ──────────────┐ (any time, now)
P1 Trash out ───────────────┤ after sp-retire 4c + M13 land; Classic boards after owner retirement lands
P2 Boundaries + names ──────┤ engine API now-ish; renames in a quiet window (bundle with repo history rewrite)
P3 Consolidate clusters ────┤ storage now; rewards + bout runner AFTER auto-play unification and Story/Ladder land
P4 Split the giants ────────┤ engine after 4c/M13; app components when their feature owner is idle
P5 Folder layout ───────────┘ one scripted move in the same quiet window as the repo rebase/new repo
```

| Dependency | Blocks | Why |
|---|---|---|
| D1 sp-retire 4c + M13 | P1, P4-engine, P2 printing renames | they delete ~2.3k engine lines and the FP runtime; renaming `second-printing-*` before that is wasted churn |
| D2 auto-play unification | P3-A bout runner, P4 `quick-duel-table`, `engine-session`, `auto-*`, `ladder-bout`, `saga-bout-play`, `away-sim` | it *is* the bout-runner consolidation; Clean Code adds the equivalence tests and the conventions |
| D3 Story/Ladder changes (ladder-v2/ladder-tune balance, Classic boards retirement, Job Board without Dispatch, Story/Ladder overlap decision) | P3-B rewards, P4 `field-test*`, `ladder-*`, `saga-*`, `story-*`, `job-*`, `career.ts` | those modules will change shape or disappear |
| D4 Mobile audit batches | CSS dead-selector removal in `playtest.css`, `phone-mat.css`, `globals.css` | hot CSS; do after the last mobile-fix batch merges |
| D5 Repo history rewrite / new repo decision | P5 folder layout, P2 mass renames | every open branch must rebase once anyway; moving files in that same window costs nothing extra |

### 3.2 Module ownership while the pass runs

| Area | Modules | Clean Code may touch | Waits for |
|---|---|---|---|
| Engine rules | `engine/core`, `second-printing-game`, `effect-program`, `combo-*`, `strike-*`, `status-service` | P0 tests, P4 splits | D1 |
| Engine economy | `engine/economy/collection.mjs`, `shop`, `card-stamps`, `opening-pack` | P4 split of `createEconomy` | nothing (low churn after M12 migration) |
| Engine story / run | `engine/story/*`, `engine/run/*` | cycle breaks only | D3 |
| Mat + auto | `quick-duel-table`, `engine-session`, `mat-view`, `phone-mat`, `auto-*`, `live-bout*`, `bout-reel*` | nothing until | D2 |
| Modes | `field-test*`, `ladder-*`, `saga-*`, `story-*`, `job-*`, `quarterly-*`, `case-*` | nothing until | D3 |
| Shell | `companion-app`, `routing`, `site-navigation`, `shell-*` | P4 route-table extraction early (reduces everyone's conflicts) | a short freeze, ~1 hour |
| Platform | `save-store`, `save-manifest`, `cloud-*`, `*-store` | P3-C storage records | nothing |
| Forge | `card-forge*`, `forge-*`, `workshop*` | P4 `CardForgePage` split | sp-retire 4b (done on branch) |
| Tests + scripts | `tests/`, `scripts/`, `package.json` | P0, P1 | nothing |

### 3.3 Phases in detail

**P0. Guardrails (start now; no production code moves).**
1. Replace the hand-maintained test list with a glob: `node --experimental-strip-types --test "tests/**/*.test.mjs"`
   (Node 22 supports globs). Keep `workflow-check` asserting that every test file is picked up. This removes the
   single worst merge-conflict hotspot (`package.json`, 154 commits in 12 days).
2. Add `scripts/check/code-health.mjs` (dependency-free, uses the TypeScript compiler already in devDependencies): file
   lines/bytes, function lengths, import cycles, unused exports, orphan files, direct `localStorage` use, swallowed
   catches, names matching `v[0-9]|wave[0-9]|m[0-9][a-z]|second-printing|first-printing|legacy|old|next`. It writes
   `docs/code-health-baseline.json`; `npm run health` fails only on *new* violations (ratchet). No ESLint dependency
   needed, which keeps the repo small and forkable; ESLint with `typescript-eslint` + `import-x/no-cycle` is the
   alternative if the owner prefers a standard tool.
3. Seeded equivalence suite `tests/equivalence/*.test.mjs` with committed digests:
   engine matches for every mode and table option (extend `engine:fingerprint`), Story chapter sims
   (`engine/story/sim.mjs simulateMany`), Ladder runs (`ladder-measure`), the career reducer fed a recorded sequence
   of receipts, and save migration round-trip on an exported real save (anonymised fixture). Each refactor PR must
   leave these unchanged.
4. Split the suite into `test` (fast, every commit) and `test:slow` (measurement sweeps such as auto-styles and
   habit judgement, full-catalog playability; run before merges to main and nightly).
5. Shared test fixtures: `tests/fixtures/game.mjs` (`newGame`, seeded data loaders) replacing the 14 local copies, as
   files are touched.

**P1. Take out the trash (after D1; Classic boards after their retirement merges).**
- Land sp-retire 4c and M13 first; then remove the 149 remaining First Printing mentions, the `edition`/`printing`
  plumbing that now has one value, and the `SP:` key prefix *in code* (keep stored keys; map at the save boundary).
- Delete the 20 orphan scripts (or move the few still useful to `scripts/probes/` with a README line each).
- Delete unused exports after confirming with the health script (start with `story-mode-data.ts`, `collection.ts`,
  `workshop.ts`, `saga-package.ts`); un-export names used only in their own file.
- Dead CSS: remove unreferenced selectors per file after D4, checking dynamic class builders first.
- Retire the Classic Story boards (`story-mode-*`, `story-act-*`, `story-board*`, `story-night-book*`, ...): owner
  approved; their saves are read once by the migration that already exists (`absorbV1`) and then archived.

**P2. Boundaries and names.**
- Engine public API: `engine/index.mjs` exporting what the app uses (41 modules today) plus `engine/index.d.ts`
  (hand-written first, JSDoc + `checkJs` on engine later). Replace `declare module "*.mjs"` so the app gets types.
  App imports the engine only through `engine/index.mjs` (health-script rule).
- Break the 6 cycles: move shared types/constants to a third module (`engine-session` types into
  `session-types.ts`; Story `ledger`/`saga` shared shape into `story/types.mjs`; avatar/preference constants into
  `avatar-catalog.ts` only).
- Rename by role, not history (one mechanical `git mv` + import rewrite per area, in the quiet window D5):
  `second-printing-game.mjs` -> `engine/game.mjs` (and `core.mjs` -> `engine/game-base.mjs` until merged),
  `second-printing-modes.mjs` -> `modes` content, `second-printing-boss.mjs` -> `boss.mjs`; `field-test*` ->
  `ladder/*`; `saga-*` -> `story/*`; `playtest.tsx` -> `play-setup.tsx`; `quick-duel-table.tsx` -> `mat/table.tsx`;
  tests renamed by behaviour (`second-printing-combos-wave3` -> `combos.<topic>.test.mjs`). Publish a one-page
  glossary `docs/code-map.md`: player name -> folder.

**P3. Consolidate the duplicate clusters.**
- C. **Storage records (start now, platform-owned):** `defineRecord<T>({ key, version, parse, empty, migrate })` on
  top of `saveStorage`, returning `read()/write()/update()`; migrate the 43 hand parsers and 9 direct
  `localStorage` users one module per PR. Same keys, same bytes; each PR adds a round-trip test.
- B. **Reward filing (after D3):** one `fileResult(receipt, source)` in the career module that owns the "is this a
  career?" gate, Timesheet/PTO split and Merit split; callers stop re-checking. The Story/Ladder overlap research
  decides whether Story keeps a separate ledger; if not, `engine/story/ledger.mjs` becomes a view over it.
- A. **Bout runner (owned by the auto-play unification, D2):** target shape `engine/bout-runner.mjs`
  `runBout(game, controllers, { maxSteps, onStep }) -> outcome`, with policies from one factory
  (`policyFor({ difficulty, style, coached })`). Clean Code's part: equivalence digests for each current caller
  before the switch, then delete the 11 local loops and the four policy builders.
- D. Families: one `VerdictPanel` shell for the six verdicts, one `launch(event)` for the six launchers, one progress
  tracker over `defineRecord`; only where shapes are actually equal.

**P4. Split the giants (behind the equivalence suite).**
- Engine (after D1): `createEconomy` -> `engine/economy/{packs,wallet,stamps,career-schema,migrations}.mjs`;
  `effect-program.step` -> a handler table keyed by op (`engine/effect-ops/*.mjs`), the one-engine "generic
  resolver" shape; `SecondPrintingGame.host()` -> capability adapters (seats, strike, zones, statuses,
  durability); `core.mjs` `evaluateConditions` / `applyStructuredEffect` -> condition and effect registries.
  `withBossSeat` -> a composed seat object instead of a 388-line mixin.
- App: extract the route table from `CompanionApp` into `routes.ts` (data: route -> lazy page, gate, title) so a new
  page is one line, not an edit in the hottest file; split `QuickDuelTable` into hooks (`useMatchSession`,
  `useAutoSeat`, `useMatTimers`) and panels after D2; `CardForgePage`, `FieldTestPage` (after D3), `PackCeremony`,
  `SetupView`, `RulesReader`, `CollectionPage` into steps/sections.
- Swallowed catches: route the 107 silent catches through one `softFailure(context, error)` that logs in dev and
  counts in the status service; keep silence only for blocked storage.
- Source-text tests: replace the 140 regex-on-source assertions with behaviour tests (render or pure-function) as
  each file is split; anything that is really a lint rule moves into `code-health.mjs`.

**P5. Folder layout (one scripted move, in the D5 window).**
```
app/
  shell/      companion-app, routes, routing, site-navigation, drawer, settings
  mat/        table, phone-mat, mat-view, hand, inspector, reels, auto seat
  modes/      play-setup, quick-duel, daily, kata, friends, fundamentals
  ladder/     (was field-test*, ladder-*)
  story/      (was saga-*; Classic deleted in P1)
  jobs/       job board (+ dispatch, if kept)
  forge/      card-forge*, forge-*, workshop*
  collection/ packs, binder, stamps, cosmetics
  career/     career, payroll, timesheet, personnel, belts
  platform/   save-store, records, cloud, auth, pwa
  ui/         shared primitives, tokens (globals.css), icons
  labs/       design-lab, ko-comic-lab, ideas-lab (dev-only, excluded from production)
engine/
  game/ effects/ combos/ bosses/ economy/ story/ run/ bots/ index.mjs index.d.ts
tests/ mirrors engine/ and app/ folders; tests/equivalence/; tests/fixtures/
scripts/ build/ check/ measure/ probes/
```
The move is a generated script (`git mv` + import rewrite + test path rewrite), verified by build, tests and the
equivalence suite, merged in one commit while no other branch is open. `ideas-10` already follows this pattern
(`app/ideas-lab/`).

---

## 4. Conventions to adopt going forward

| Topic | Rule | Enforced by |
|---|---|---|
| Folders | one folder per feature/mode; shared code in `ui/`, `platform/`, engine by concern | health script: new files at `app/` root fail |
| Names | name by role, in the player's words (`ladder`, `story`, `forge`); never by version, wave, milestone or printing (`v2`, `wave3`, `m2a`, `next`, `second-printing`, `old`, `legacy`); versions live in data and save schemas | health script name rule |
| File size | warn > 400 lines, fail > 800 for new or growing files (CSS 600/1200) | ratchet baseline |
| Function size | warn > 40 lines, fail > 80 (React components 120, hooks extracted); max 3 positional parameters, no boolean flag parameters on new functions | ratchet baseline |
| Layers | engine imports only engine; app imports engine only via `engine/index.mjs`; no cycles | health script |
| Rules | one-engine rule unchanged: canonical JSON + generic resolver; never branch on card ID/name | existing checks |
| Bouts | every automated bout goes through the one runner and one policy factory | health script: `runToEnd`/`advanceAutomaticEvents` loops outside the runner fail |
| Rewards | every Merit/XP grant goes through `fileResult` | health script |
| Storage | every record via `defineRecord`; no `window.localStorage` outside `platform/` | health script |
| Errors | no silent `catch {}`; use `softFailure(context, error)` | health script |
| Comments | a header explaining *why* is welcome; decision numbers go in commit messages and `docs/owner-decisions.md`, not scattered in code (80 today) | review |
| Tests | glob-discovered; named by behaviour; shared fixtures; seeded; no assertions on source text for new code; equivalence digests updated only in feature PRs, never refactor PRs | `workflow-check`, review |
| Merges | refactor PRs: one area, under a day, rebased on main, announced in the queue | process |

---

## 5. Effort

Old agent-hour estimates, and real wall-clock at the team's observed ~1/30 ratio. Calendar time is dominated by
waiting for D1-D5, not by the work.

| Phase | Agent-hours (old estimate) | Real wall-clock (~1/30) | Can start |
|---|---:|---:|---|
| P0 guardrails (test glob, health script + baseline, equivalence suite, fixtures) | 12-16 | 25-30 min | now |
| P1 trash out (after 4c/M13; orphans, dead exports, dead CSS, FP leftovers, Classic boards) | 10-14 | 20-30 min | after D1, D4 |
| P2 boundaries + names (engine API + types 12-16, cycles 3, renames + code map 8-10) | 23-29 | 45-60 min | API now; renames at D5 |
| P3 consolidation (storage 12-16, rewards 6-8, bout-runner cleanup 4-6, families 6-8) | 28-38 | 55-75 min | storage now; rest after D2/D3 |
| P4 giants (engine 20-28, app 20-28, catches + source tests 8-10) | 48-66 | 1.5-2.2 h | engine after D1; app after D2/D3 |
| P5 folder layout (script, run, verify) | 8-12 | 15-25 min | D5 window |
| Review, rebase and merge overhead (~15%) | 20-26 | 40-50 min | throughout |
| **Total** | **~150-200** | **~5-7 h** | |

(The bout-runner consolidation itself is counted in the auto-play unification, not here.)

---

## 6. Risks

| Risk | Mitigation |
|---|---|
| Merge conflicts with 10+ live branches (967 commits on main in 12 days; the biggest files are the hottest) | ownership table 3.2, ratchet not block, test glob first, route table early, mass renames and folder move only in the D5 window |
| Silent behaviour change in an engine refactor | equivalence digests per mode, Story sim, Ladder runs and career reducer must be byte-identical; refactor PRs may not touch digests |
| Save loss | no key renames; `defineRecord` keeps keys and bytes; round-trip test on a real exported save; pre-migration copy kept in the profile export (existing pattern) |
| Cleaning code that is about to be redesigned | D2/D3 gates; trash-out before refactor |
| Source-text tests fail on harmless moves | convert them as each file is split; budget in P4 |
| Bundle budget regressions from splits/barrels | keep `check-bundle-budget` in `build`; `engine/index.mjs` re-exports must stay tree-shakeable (no side effects) |
| Over-abstraction (merging families that only look alike) | consolidate only identical shapes; Simple Design rule 4 |
| Dead-export list is rough (dynamic imports, string-keyed lookups, CSS built at runtime) | the health script lists candidates; a human-readable PR per area; build + tests + browser smoke before deleting |

---

## 7. Recommendations in priority order

1. **Now:** test glob + `scripts/check/code-health.mjs` with a ratchet baseline + equivalence suite (P0). Cheap, conflict-free,
   and it makes every later step safe.
2. **Now:** `defineRecord` storage helper and migrate stores one per PR (platform area is quiet).
3. **Now, behind a ~1 h freeze:** extract the route table out of `companion-app.tsx`; it cuts conflicts for every
   feature branch that adds a page.
4. **After sp-retire 4c/M13:** trash out, then split `createEconomy`, `effect-program.step`, `host()`.
5. **After auto-play unification and the Story/Ladder decisions:** reward filing, family consolidation, the mat and
   mode page splits.
6. **In the repo-rewrite window:** mass renames (printing, version and codename names) and the folder layout, in one
   scripted commit, then adopt the conventions table as `docs/code-conventions.md` and link it from AGENTS.md.
