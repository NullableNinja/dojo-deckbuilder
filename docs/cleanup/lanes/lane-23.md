# Lane 23: Auto-play M4: Ladder + mid-bout Take over + your agent

Repository: `NullableNinja/dojo-deckbuilder` (GitHub). Base: `main`.
Branch: `cleanup/lane-23-autoplay-ladder`. Lead session: `session_019NhYc42T6Sp5UVdyocPfLK`. Merge desk: B.
Planned window: starts T+1:50, ready T+2:50, merged by T+3:20 (T0 = unfreeze after wave 1). Work budget: ~60 min including your own checks.

## Goal (the owner's words)

"Take over everywhere" on the Ladder reel, and "your agent is the player's own Auto style" (no more peeking).

This is one lane of the Great Cleanup (docs/cleanup/README.md, plan.md). Many cloud sessions run in parallel; you only
see the repository. Everything you need is in the repo and in this brief.

## Read first

- AGENTS.md (non-negotiable: light and dark are co-equal; Phase 1 boundaries; one engine; never branch on a card ID or name)
- docs/code-map.md (folders by feature, names by role; old file name -> new file name)
- docs/cleanup/autoplay.md §4 M4, §6 owner calls 1-3
- docs/cleanup/plan.md §2.3, §2.4

## Start condition

Must already be merged on `main`: lane 02 (Auto-play core: one runtime (M1 + M2 + host + BoutReel)); lane 08 (Economy split + one reward door (fileResult)); lane 17 (Ladder page split + LP-1 + seams).
Check with `git fetch origin && git log origin/main --oneline | grep -E "Merge lane-(02|08|17)"`. If one is missing, do not start: send the lead a note (below) and stop.

## Working rules (new repository)

- Repository: `NullableNinja/dojo-deckbuilder`. Clone it (`git clone https://github.com/NullableNinja/dojo-deckbuilder`) and push only there, to this lane's branch. `NullableNinja/dojo-deckbuilder-v2` is retired: never push to it.
- Guardrails (decision 375):
  - `npm test` is the fast tier and `npm run test:slow` the slow tier. Tests are found automatically at `tests/<folder>/*.test.mjs`, one folder deep; a test placed deeper is skipped without warning. There is no test list in package.json.
  - `npm run health` is a ratchet: it must not get worse.
  - tests/equivalence digests may change only for a deliberate behaviour change that this brief names. This brief names one: "your agent" becomes the player's own Auto style (Ladder, Story, Quarterly). Put that digest update in its own commit with the before/after numbers in the PR; every other commit keeps the digests identical.
  - Run `npm run shell:check` on a build made without GITHUB_REPOSITORY: `env -u GITHUB_REPOSITORY npm run build && env -u GITHUB_REPOSITORY npm run shell:check`.
- Content stability (ChatGPT is writing content now): never change the layout, file names or JSON shape of `content/additions/**`, `content/story/packages/**`, the art drop folders in `app/assets/**` (`editions/second-printing`, `fighters`, `locations/backdrops`, `story/**`) or `art-sources/`. The only exception is a lane that also migrates every existing file and updates docs/content/README.md and docs/for-chatgpt/PROMPT-round-2.md in the same branch. The art-intake CI job (scripts/build/art-intake.mjs) must keep working.
- Code map (decision 383): the code moved into feature folders; docs/code-map.md maps old file names to new paths. Older docs and notes may still use the old names.

## Exact scope

- Ladder one-tap and auto-continue on the host and reward hook; mid-bout Take over on the reel (files into the run with the field-test event, pays pro rata). The Ladder page's `auto()` filing block, use-auto-continue.ts and auto-continue.ts file through `fileResult` (lane 08).
- "Your agent" = the player's own Auto style everywhere (Ladder, Story, Quarterly): master's peek ends. This is a BALANCE change: re-run ladder:measure (52-64% band) and the Story sim, retune difficulty data, paste before/after. Keep the Ladder's 0.6 auto-battle rate separate from 0.75 (data).

Out of scope: anything not listed. If you find more work, add it to the PR description under "Follow-ups" (or append rules questions to docs/cleanup/gameplay-notes.md) instead of doing it.

## Files you own while this lane is open

- app/ladder/ladder-bout.ts
- the run-view reel slot and auto filing block
- app/mat/use-auto-continue.ts
- app/mat/auto-continue.ts
- difficulty data in content/field-test.json / content/auto-styles.json

Global hot files you hold (one owner across ALL parallel lanes):
- Ladder files: app/ladder/*, engine/ladder/* (owned per file: 03 run rules, 17 page split, then 23/27/28/29 each own the files their brief lists)

Append-only registries (anyone may add ONE line; merge desks keep both sides): `app/shell/routes.ts`, `app/mat/mat-slots.ts`,
`app/play/house-rules.ts`, `app/ladder/run-starts.ts`, `engine/ladder/floor-staffing.mjs`, `engine/table-rules/index.mjs`,
`app/result/receipt-lines.ts`, the Today rows registry. Each entry on its own line.
Only `app/play/house-rules.ts` exists today; the others are created by lanes 01 (routes.ts), 07 (mat-slots.ts), 09 (engine/table-rules/), 17 (run-starts.ts, floor-staffing.mjs; engine/ladder/ itself comes from lane 03), 25 (receipt-lines.ts) and 26 (Today rows).

## Do not touch

- run-start panel (lane 27)
- engine/ladder/ghost-staffing.mjs (lane 29; it adds one hook line to engine/ladder/floor-staffing.mjs, which lane 17 creates)
- app/ladder/hiring/* (lane 28)
- Hot files held by other lanes:
  - mat: app/mat/match-table.tsx, app/mat/phone-mat.tsx, app/mat/mat.css
  - receipt: app/result/match-result.tsx
  - content/packs.json
  - shell: app/shell/companion-app.tsx, app/shell/site-navigation.ts
  - app/play/play-setup.tsx
  - engine/economy/collection.mjs + app/career/career.ts
  - app/ui/globals.css
  - engine core: engine/game.mjs, engine/game-base.mjs, engine/effects/effect-program.mjs
  - content/modes.json
- `app/ui/globals.css` (lane 49 only; put new styles in your component's own CSS using existing tokens)
- canonical card IDs, structured effects, generated data by hand (regenerate with the npm scripts), card copy and flavour (Phase 1 rule)
- stored save keys (never renamed; map at the save boundary)
- `package.json` scripts other than adding one you need (there is no test list to edit; see Working rules)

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

- Ladder autoBattle digests: identical BEFORE the agent change commit, then the measured change in its own commit
- tests/ladder/*, tests/mat/auto-continue-hand-back.test.mjs
- `npm run build` (includes tsc and bundle budgets), `npm test`, `npm run budget`, `npm run game:check`, `npm run workflow:check`, `npm run health` (if present)
- screenshots: light and dark at 360 / 390 / 820 / 1360 of every screen you changed (attach to the PR or list what you checked)
- paste the commands and their last lines in the PR description

## Commit, push, hand off

- Small commits, each green. Every commit message ends with:
  ```
  Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
  Claude-Session: https://claude.ai/code/session_019NhYc42T6Sp5UVdyocPfLK
  ```
- Rebase on `origin/main` right before pushing. Push `cleanup/lane-23-autoplay-ladder`. Do NOT merge to main yourself.
- Open a PR to `main` titled `lane-23: Auto-play M4: Ladder + mid-bout Take over + your agent` (`gh api repos/NullableNinja/dojo-deckbuilder/pulls -f title=... -f head=cleanup/lane-23-autoplay-ladder -f base=main -f body=...`). The PR body lists: files touched, checks run, digests (unchanged / changed with numbers), save migrations, screenshots checked, follow-ups. End the body with:
  ```
  🤖 Generated with [Claude Code](https://claude.com/claude-code)

  https://claude.ai/code/session_019NhYc42T6Sp5UVdyocPfLK
  ```
- When pushed, send the lead a note with `send_message` (session_id `session_019NhYc42T6Sp5UVdyocPfLK`): "lane-23 pushed: <branch>, <PR url>, checks <pass/fail>, digests <unchanged/changed>, blockers <none/...>".

## Merge desk instructions (desk B)

1. Fetch main; confirm the start condition lanes are on main. Several desks work at once; main is the lock: push with a plain `git push origin HEAD:main` (never force). If it is rejected because main moved, fetch, re-merge, re-run tsc + the tests of the touched folders, push again.
2. Rebase/merge the branch onto main. Conflicts: append-only registries -> keep both lines; a hot file held by another lane -> stop and message the lead; anything else -> resolve only if mechanical, else send back to the lane.
3. Run: `npm run build`, `npm test` (fast tier), `npm run budget`, equivalence digests, one light + one dark screenshot at 390 and 1360 of the changed screen. Merge commit title `Merge lane-23: Auto-play M4: Ladder + mid-bout Take over + your agent` with the same two trailers.
4. Push main, delete the lane branch, message the lead. Lanes unblocked by this merge: lane 29, lane 37, lane 43.
