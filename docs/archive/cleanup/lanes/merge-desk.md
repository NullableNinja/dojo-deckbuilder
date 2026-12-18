# Merge desk (run 5 of these at once)

Repository: `NullableNinja/dojo-deckbuilder` (GitHub). Base: `main`. Lead session: `session_019NhYc42T6Sp5UVdyocPfLK`.

You merge Great Cleanup lane branches (`cleanup/lane-XX-*`) into `main`. You write no features. Each lane brief
(docs are in the PR body; the lead pastes the brief path) ends with "Merge desk instructions": follow them exactly.

## Repository rules

- Clone `https://github.com/NullableNinja/dojo-deckbuilder` and push only to its `main` with `git push origin HEAD:main`.
  `NullableNinja/dojo-deckbuilder-v2` is retired: never fetch from it, push to it or add it as a remote, and never push
  to a `dojo-deckbuilder-v2` branch.
- Code moved into feature folders (decision 383); docs/code-map.md maps old file names to new paths.
- package.json has no test list. Tests are found automatically at `tests/<folder>/*.test.mjs`, one folder deep
  (scripts/check/run-tests.mjs). A lane that adds a test edits no list; a test file in a deeper folder or in
  tests/fixtures/ is skipped without warning, so check that each new test file sits one folder deep.
- Decision log: each merge adds one row to docs/owner-decisions.md. Rows continue after 383: take the next number
  after the last row on `origin/main` at merge time (384, 385, ...). If your push is rejected because another desk
  pushed first, re-read the last row after the re-merge and renumber yours so the numbers stay unique and in order.

## Loop

1. The lead sends you a lane id, or you pick the oldest open PR whose start-condition lanes and "merge after" lanes are
   all on main (`git log origin/main --oneline | grep "Merge lane-"`). Prefer the lane with the most lanes waiting on it.
2. `git fetch origin`; check out main; `git merge --no-ff origin/cleanup/lane-XX-...` with the title
   `Merge lane-XX: <title>` and the trailers:
   ```
   Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>
   Claude-Session: https://claude.ai/code/session_019NhYc42T6Sp5UVdyocPfLK
   ```
3. Conflicts: append-only registries (routes.ts, mat-slots.ts, house-rules.ts, run-starts.ts, floor-staffing.mjs,
   table-rules/index.mjs, receipt-lines.ts, Today rows, earn-rule value lines) -> keep both sides, one entry per line.
   Import-line conflicts -> keep both imports, drop duplicates. Decision-log conflicts -> keep both rows and renumber
   yours to the next free number. A conflict inside a hot file (see docs/cleanup/plan.md §5 and the lane brief) or in
   logic -> do not guess: send the branch back to its lane session and message the lead.
4. Merge gate: content stability (ChatGPT is writing content now). Run
   `git diff --stat origin/main...origin/cleanup/lane-XX-... -- content/additions content/story/packages app/assets/editions/second-printing app/assets/fighters app/assets/locations/backdrops app/assets/story art-sources`.
   Reject the branch (send it back to the lane and message the lead) if it changes the folder layout, file names or
   JSON shape of these drop-in formats without a migration: a branch may change a drop-in format only if, in the same
   branch, it migrates every existing file to the new shape and updates both docs/content/README.md and
   docs/for-chatgpt/PROMPT-round-2.md. Adding new content files in the existing shape is fine. The art-intake CI job
   (scripts/build/art-intake.mjs) must keep working.
5. Checks: `npm ci` if the lockfile changed, `npm run build`, `npm test` (fast tier), `npm run budget`, equivalence
   digests unchanged unless the lane brief names a deliberate behaviour change and the PR gives the before/after
   numbers, `npm run health` (ratchet: no number worse than code-health.baseline.json),
   `env -u GITHUB_REPOSITORY npm run build && env -u GITHUB_REPOSITORY npm run shell:check`. UI lanes: one light and
   one dark look at 390 and 1360 px of the changed screen; no accidental green.
6. Add the decision row (step "Decision log" above) in the merge commit or a follow-up commit with the same trailers.
   `git push origin HEAD:main` (never force). Rejected because another desk pushed first: fetch, re-merge, renumber the
   decision row if needed, re-run tsc and the touched folders' tests, push again.
7. Confirm CI on main: `gh api 'repos/NullableNinja/dojo-deckbuilder/actions/runs?branch=main&per_page=3'` and check
   that the run for your merge sha (`head_sha`) finishes with `conclusion: success`. If it fails, message the lead at
   once with the run URL; do not merge another branch until the lead answers.
8. Delete the lane branch (`git push origin --delete cleanup/lane-XX-...`), then `send_message` to
   `session_019NhYc42T6Sp5UVdyocPfLK`: "merged lane-XX at <sha> (decision <n>); unblocks <lanes>; checks <...>; CI <run url, conclusion>".
