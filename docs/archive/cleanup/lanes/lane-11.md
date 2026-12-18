# Lane 11: Long pages: LP-2 Card Library + LP-5 Rules

Repository: `NullableNinja/dojo-deckbuilder` (GitHub). Base: `main`.
Branch: `cleanup/lane-11-long-pages-a`. Lead session: `session_019NhYc42T6Sp5UVdyocPfLK`. Merge desk: E.
Planned window: starts T+0:30, ready T+1:15, merged by T+1:55 (T0 = unfreeze after wave 1). Work budget: ~45 min including your own checks.

## Goal (the owner's words)

Long pages (owner calls 2 and 5): task pages fit about 1.5 phone screens; Rules read one section at a time.

This is one lane of the Great Cleanup (docs/cleanup/README.md, plan.md). Many cloud sessions run in parallel; you only
see the repository. Everything you need is in the repo and in this brief.

## Read first

- AGENTS.md (non-negotiable: light and dark are co-equal; Phase 1 boundaries; one engine; never branch on a card ID or name)
- docs/code-map.md (folders by feature, names by role; old file name -> new file name)
- docs/cleanup/pages-combo-ideas.md Decision 1 (LP-2, LP-5)
- docs/cleanup/plan.md §2.1 rows 2 and 5
- Owner calls: long pages: these are restated in docs/cleanup/pages-combo-ideas.md Decision 1. The original docs/mobile-audit/findings.md
  was only ever on the old `mobile-audit` branch and is not in this repository.

## Start condition

Must already be merged on `main`: none — starts at unfreeze.
Wave 1 (the freeze, the rename and the new repo) must be done: docs/code-map.md exists on main. The lead dispatches this lane at about T+0:30 to keep about 12-14 sessions running at once.

## Working rules (read before you start)

1. Repository: `NullableNinja/dojo-deckbuilder`. Clone it and push only there, to this lane's branch `cleanup/lane-11-long-pages-a`.
   `NullableNinja/dojo-deckbuilder-v2` is retired: never push to it.
2. Guardrails (decision 375):
   - `npm test` is the fast tier and `npm run test:slow` the slow tier. Tests are found automatically at
     `tests/<folder>/*.test.mjs`, one level deep (scripts/check/run-tests.mjs); there is no test list in package.json.
     A test file in a deeper folder or in tests/fixtures/ is skipped without warning.
   - `npm run health` is a ratchet: no number may get worse than code-health.baseline.json.
   - tests/equivalence digests may change only for a deliberate behaviour change that this brief names. This brief names no deliberate behaviour change, so every digest must stay byte-identical.
   - Run `npm run shell:check` on a build made without GITHUB_REPOSITORY
     (`env -u GITHUB_REPOSITORY npm run build && env -u GITHUB_REPOSITORY npm run shell:check`), before anything rebuilds dist.
3. Content stability (ChatGPT is writing content now): never change the folder layout, file names or JSON shape of
   content/additions/**, content/story/packages/**, the art drop folders in app/assets/** (editions/second-printing,
   fighters, locations/backdrops, story/**) or art-sources/. The only exception is a lane that also migrates every
   existing file and updates docs/content/README.md and docs/for-chatgpt/PROMPT-round-2.md in the same branch.
   The art-intake CI job (scripts/build/art-intake.mjs) must keep working.
4. Code moved into feature folders (decision 383); docs/code-map.md maps old file names to new paths.

## Exact scope

- LP-2: Card Library = 3 columns of compact tiles under 430 px; tap opens the inspector; no list view.
- LP-5: Rules = one section per view with Next; a one-line Quick Start hero on phones (the pager exists). Split `RulesReader` into sections while there.

Out of scope: anything not listed. If you find more work, add it to the PR description under "Follow-ups" (or append rules questions to docs/cleanup/gameplay-notes.md) instead of doing it.

## Files you own while this lane is open

- app/cards/card-library.*
- app/learn/rules-reader.*
- app/learn/rule-chapters.ts
- app/learn/reference-pages.tsx

Global hot files you hold (one owner across ALL parallel lanes):
- none of the global hot files

Append-only registries (anyone may add ONE line; merge desks keep both sides): `app/shell/routes.ts`, `app/mat/mat-slots.ts`,
`app/play/house-rules.ts`, `app/ladder/run-starts.ts`, `engine/ladder/floor-staffing.mjs`, `engine/table-rules/index.mjs`,
`app/result/receipt-lines.ts`, the Today rows registry. Each entry on its own line. A registry file does not exist on `main` until the lane that creates it merges: routes.ts (lane 01), mat-slots.ts (lane 07),
run-starts.ts and floor-staffing.mjs (lane 17), table-rules/index.mjs (lane 09), receipt-lines.ts (lane 25), the Today rows registry (lane 26);
house-rules.ts already exists.

## Do not touch

- Hot files held by other lanes:
  - mat: app/mat/match-table.tsx, app/mat/phone-mat.tsx, app/mat/mat.css
  - receipt: app/result/match-result.tsx
  - content/packs.json
  - Ladder files: app/ladder/*, engine/ladder/* (owned per file: 03 run rules, 17 page split, then 23/27/28/29 each own the files their brief lists)
  - shell: app/shell/companion-app.tsx, app/shell/site-navigation.ts
  - app/play/play-setup.tsx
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

- tests/shell/phone-pages.test.mjs (convert touched source-text asserts to behaviour)
- npm run budget
- `npm run build` (includes tsc and bundle budgets), `npm test`, `npm run budget`, `npm run game:check`, `npm run workflow:check`, `npm run health` (if present)
- screenshots: light and dark at 360 / 390 / 820 / 1360 of every screen you changed (attach to the PR or list what you checked)
- paste the commands and their last lines in the PR description

## Commit, push, hand off

- Small commits, each green. Every commit message ends with:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_019NhYc42T6Sp5UVdyocPfLK
  ```
- Rebase on `origin/main` right before pushing. Push `cleanup/lane-11-long-pages-a`. Do NOT merge to main yourself.
- Open a PR to `main` titled `lane-11: Long pages: LP-2 Card Library + LP-5 Rules` (`gh api repos/NullableNinja/dojo-deckbuilder/pulls -f title=... -f head=cleanup/lane-11-long-pages-a -f base=main -f body=...`). The PR body lists: files touched, checks run, digests (unchanged / changed with numbers), save migrations, screenshots checked, follow-ups. End the body with:
  ```
  🤖 Generated with [Claude Code](https://claude.com/claude-code)

  https://claude.ai/code/session_019NhYc42T6Sp5UVdyocPfLK
  ```
- When pushed, send the lead a note with `send_message` (session_id `session_019NhYc42T6Sp5UVdyocPfLK`): "lane-11 pushed: <branch>, <PR url>, checks <pass/fail>, digests <unchanged/changed>, blockers <none/...>".

## Merge desk instructions (desk E)

1. Fetch main; confirm the start condition lanes are on main. Several desks work at once; main is the lock: push with a plain `git push origin HEAD:main` (never force). If it is rejected because main moved, fetch, re-merge, re-run tsc + the tests of the touched folders, push again.
2. Rebase/merge the branch onto main. Conflicts: append-only registries -> keep both lines; a hot file held by another lane -> stop and message the lead; anything else -> resolve only if mechanical, else send back to the lane.
3. Run: `npm run build`, `npm test` (fast tier), `npm run budget`, equivalence digests, one light + one dark screenshot at 390 and 1360 of the changed screen. Merge commit title `Merge lane-11: Long pages: LP-2 Card Library + LP-5 Rules` with the same two trailers.
4. Push main, delete the lane branch, message the lead. Lanes unblocked by this merge: lane 45, lane 46.
