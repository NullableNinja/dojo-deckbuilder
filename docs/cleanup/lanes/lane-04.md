# Lane 04: Job Board Phase 1: Dispatch out, fee leak closed

Repository: `NullableNinja/dojo-deckbuilder` (GitHub). Base: `main`.
Branch: `cleanup/lane-04-job-board-p1`. Lead session: `session_019NhYc42T6Sp5UVdyocPfLK`. Merge desk: C.
Planned window: starts T+0:00, ready T+0:50, merged by T+1:15 (T0 = unfreeze after wave 1). Work budget: ~50 min including your own checks.

## Goal (the owner's words)

Game-map cleanup: "the Job Board without Dispatch".

This is one lane of the Great Cleanup (docs/cleanup/README.md, plan.md). Many cloud sessions run in parallel; you only
see the repository. Everything you need is in the repo and in this brief.

## Read first

- AGENTS.md (non-negotiable: light and dark are co-equal; Phase 1 boundaries; one engine; never branch on a card ID or name)
- docs/code-map.md (folders by feature, names by role; old file name -> new file name)
- docs/cleanup/job-board-case-study.md §4.2 Phase 1, §4.3, §5, §6
- docs/cleanup/plan.md §2.5

## Start condition

Must already be merged on `main`: none — starts at unfreeze.
Wave 1 (the freeze, the rename and the new repo) must be done: docs/code-map.md exists on main.

## Working rules (read before you start)

1. Repository: `NullableNinja/dojo-deckbuilder`. Clone it and push only there, to this lane's branch `cleanup/lane-04-job-board-p1`.
   `NullableNinja/dojo-deckbuilder-v2` is retired: never push to it.
2. Guardrails (decision 375):
   - `npm test` is the fast tier and `npm run test:slow` the slow tier. Tests are found automatically at
     `tests/<folder>/*.test.mjs`, one level deep (scripts/check/run-tests.mjs); there is no test list in package.json.
     A test file in a deeper folder or in tests/fixtures/ is skipped without warning.
   - `npm run health` is a ratchet: no number may get worse than code-health.baseline.json.
   - tests/equivalence digests may change only for a deliberate behaviour change that this brief names. This brief names one deliberate behaviour change: Dispatch is deleted and the contract fee moves onto the bout's own match payroll. Only digests that move because of that change (expect tests/equivalence/job-board.test.mjs) may be re-recorded, in their own commit with the before/after numbers in the PR.
   - Run `npm run shell:check` on a build made without GITHUB_REPOSITORY
     (`env -u GITHUB_REPOSITORY npm run build && env -u GITHUB_REPOSITORY npm run shell:check`), before anything rebuilds dist.
3. Content stability (ChatGPT is writing content now): never change the folder layout, file names or JSON shape of
   content/additions/**, content/story/packages/**, the art drop folders in app/assets/** (editions/second-printing,
   fighters, locations/backdrops, story/**) or art-sources/. The only exception is a lane that also migrates every
   existing file and updates docs/content/README.md and docs/for-chatgpt/PROMPT-round-2.md in the same branch.
   The art-intake CI job (scripts/build/art-intake.mjs) must keep working.
4. Code moved into feature folders (decision 383); docs/code-map.md maps old file names to new paths.

## Exact scope

- Delete Dispatch: app/today/job-dispatch.ts, job-dispatch-panel.tsx, KIT_SERIES, its CSS, `dispatchMinutes`, `dispatchShare` (+ schema), the edition-policy `dispatch` table, its tests; remove `awayFighters` from Play (a PURE deletion in app/play/play-setup.tsx) and the crews row from the Today checklist; hero copy "Busy? Hand the bout to Auto on the mat."
- Save migration `paper-fu-job-board-v1` version 2 -> 3 (case study §4.3): pay won uncollected dispatches exactly once (grantOnce receipt ids), settle in-flight crews, drop `dispatches[]`, keep every completion. Backup key before migrating. Fixture test with one won-uncollected, one in-flight, one collected dispatch.
- The contract fee becomes one line on the bout's own match payroll, so the generic `autoPlay` share and Clearance weights apply (closes the Merit leak against decision 268). Receipt id stays `contract:<day>:<id>`.
- Clean code while there: one settle path (drop the job-verdict.tsx fallback), one seeded-RNG helper, one local-day function shared with the Daily Bout ("one today for every daily: the player's local day").
- Re-run `scripts/measure/progression-measure.mjs` and paste Merit-per-minute before/after.

Out of scope: anything not listed. If you find more work, add it to the PR description under "Follow-ups" (or append rules questions to docs/cleanup/gameplay-notes.md) instead of doing it.

## Files you own while this lane is open

- app/today/job-*
- app/today/today-checklist.tsx (crews row only)
- app/today/daily-store.ts / daily-launch.ts (local-day function only)
- content/packs.json (dispatchShare removal only)
- content/edition-policy.json (dispatch table)
- app/play/play-setup.tsx (away filter deletion only)
- app/result/payroll-*.ts (fee line)

Global hot files you hold (one owner across ALL parallel lanes):
- content/packs.json
- app/play/play-setup.tsx

Append-only registries (anyone may add ONE line; merge desks keep both sides): `app/shell/routes.ts`, `app/mat/mat-slots.ts`,
`app/play/house-rules.ts`, `app/ladder/run-starts.ts`, `engine/ladder/floor-staffing.mjs`, `engine/table-rules/index.mjs`,
`app/result/receipt-lines.ts`, the Today rows registry. Each entry on its own line. A registry file does not exist on `main` until the lane that creates it merges: routes.ts (lane 01), mat-slots.ts (lane 07),
run-starts.ts and floor-staffing.mjs (lane 17), table-rules/index.mjs (lane 09), receipt-lines.ts (lane 25), the Today rows registry (lane 26);
house-rules.ts already exists.

## Do not touch

- app/career/career.ts (if the fee line needs a type there, keep it to one field and say so in the PR)
- app/today/quarterly-* (lane 18)
- Hot files held by other lanes:
  - mat: app/mat/match-table.tsx, app/mat/phone-mat.tsx, app/mat/mat.css
  - receipt: app/result/match-result.tsx
  - Ladder files: app/ladder/*, engine/ladder/* (owned per file: 03 run rules, 17 page split, then 23/27/28/29 each own the files their brief lists)
  - shell: app/shell/companion-app.tsx, app/shell/site-navigation.ts
  - engine/economy/collection.mjs + app/career/career.ts
  - app/ui/globals.css
  - engine core: engine/game.mjs, engine/game-base.mjs, engine/effects/effect-program.mjs
  - content/modes.json
- `app/ui/globals.css` (lane 49 only; put new styles in your component's own CSS using existing tokens)
- canonical card IDs, structured effects, generated data by hand (regenerate with the npm scripts), card copy and flavour (Phase 1 rule)
- stored save keys (never renamed; map at the save boundary)
- `package.json` scripts other than adding one you need (there is no test list; see Working rules)

## Done well the first time (plan.md §4)

- [ ] a seeded simulation that proves the rewards and balance (Merit per minute against the Ladder and Story) — for any lane that pays or changes play
- [ ] built on the real shared mat, never a bot-only prototype path
- [ ] light and dark designed together (AGENTS.md: co-equal deliverables)
- [ ] checked at 360, 390, 820 and 1360 px
- [ ] keyboard and focus return (modal trap/restore, Escape, aria-current)
- [ ] reduced motion honoured
- [ ] 44 px touch targets
- [ ] no accidental green (green is only the guard/safety semantic)
- [ ] `npm run build`, `npm test` and `npm run budget` all pass
- [ ] a save-migration test showing nothing is lost (if any stored shape changes; no storage key is ever renamed)
- [ ] the matching Ideas Lab prototype is deleted (if one exists under app/labs/)
- [ ] seeded equivalence digests (tests/equivalence) unchanged, unless this lane is a declared balance/feature change — then the digest update is its own commit with the before/after numbers in the PR

## Tests and checks (run all before you push)

- tests/today/job-board.test.mjs + new migration fixture test
- tests/mat/auto-pay.test.mjs, tests/mat/unwatched-paths.test.mjs, tests/career/timesheet.test.mjs
- tests/fixtures/shipped-save-records.json round-trip
- `npm run build` (includes tsc and bundle budgets), `npm test`, `npm run budget`, `npm run game:check`, `npm run workflow:check`, `npm run health` (if present)
- screenshots: light and dark at 360 / 390 / 820 / 1360 of every screen you changed (attach to the PR or list what you checked)
- paste the commands and their last lines in the PR description

## Commit, push, hand off

- Small commits, each green. Every commit message ends with:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_019NhYc42T6Sp5UVdyocPfLK
  ```
- Rebase on `origin/main` right before pushing. Push `cleanup/lane-04-job-board-p1`. Do NOT merge to main yourself.
- Open a PR to `main` titled `lane-04: Job Board Phase 1: Dispatch out, fee leak closed` (`gh api repos/NullableNinja/dojo-deckbuilder/pulls -f title=... -f head=cleanup/lane-04-job-board-p1 -f base=main -f body=...`). The PR body lists: files touched, checks run, digests (unchanged / changed with numbers), save migrations, screenshots checked, follow-ups. End the body with:
  ```
  🤖 Generated with [Claude Code](https://claude.com/claude-code)

  https://claude.ai/code/session_019NhYc42T6Sp5UVdyocPfLK
  ```
- When pushed, send the lead a note with `send_message` (session_id `session_019NhYc42T6Sp5UVdyocPfLK`): "lane-04 pushed: <branch>, <PR url>, checks <pass/fail>, digests <unchanged/changed>, blockers <none/...>".

## Merge desk instructions (desk C)

1. Fetch main; confirm the start condition lanes are on main. Several desks work at once; main is the lock: push with a plain `git push origin HEAD:main` (never force). If it is rejected because main moved, fetch, re-merge, re-run tsc + the tests of the touched folders, push again.
2. Rebase/merge the branch onto main. Conflicts: append-only registries -> keep both lines; a hot file held by another lane -> stop and message the lead; anything else -> resolve only if mechanical, else send back to the lane.
3. Run: `npm run build`, `npm test` (fast tier), `npm run budget`, equivalence digests, one light + one dark screenshot at 390 and 1360 of the changed screen. Merge commit title `Merge lane-04: Job Board Phase 1: Dispatch out, fee leak closed` with the same two trailers.
4. Push main, delete the lane branch, message the lead. Lanes unblocked by this merge: lane 21, lane 22, lane 24, lane 26.
