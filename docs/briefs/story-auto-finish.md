# Build brief: Story board files a bout Auto finished in the live pop-up

Owner report: "Auto battle doesn't seem to be working for story mode".
Verified independently on origin/main a8747a86 (fetched 18 Dec, about 19:00 UTC) and on the live build 3858bc9f.

## Symptom

1. Start a Story bout with "Fight it myself", then press AUTO and Start Auto on the mat.
2. Leave the mat while Auto plays. Either route triggers it: the Leave sheet's "Hand it to Auto and go", or Back.
3. The bout moves into the live pop-up over the Story board, and Auto plays it to the end.
4. The board still shows the same bout sheet (FIGHT IT MYSELF / WATCH / QUICK-FILE). The dock says "A bout is waiting." and Autopilot stays parked.
5. The result (+120 Merit, the boutResult action) is filed only after a reload, or after leaving Story and coming back.

Auto itself works: the career pays at the finish. What is missing is the board taking in the result while it is on screen.

## Root cause

`app/story/story-home.tsx` files a bout the mat noted in two places only:
- `settle(env)`, which runs once in the `useState` initializer of `SagaHomeReady` when the board mounts;
- the other-tab `storage` listener in `useOtherTabSaga`, which never fires in the same tab.

On both routes the board mounts while the bout is still running. The Leave sheet calls `goToModeHome` → `#campaigns/story/board`; Back navigates there directly. Then:
1. `handOffIfOnAuto` (`app/mat/use-match-session.ts`) passes the bout to `liveBout().adopt`.
2. `LiveBout.finish()` (`app/mat/live-bout.ts`) calls `fileFinishedMatch`, which calls `noteFinishedBout` synchronously, and then calls `keepFinishedAway`, which fires `AUTO_FINISHED_EVENT`.
3. Nothing in `app/story` listens for that event. `SagaChapterPlay` keeps its replayed run state, so the board keeps offering the finished bout.

This was by design and the design missed this case. `app/result/match-kind-filers.ts` says "Story Mode's board files its noted bouts on its next visit … so it needs nothing here". That holds only when the board is not already on screen.

## Culprit merge

**None in today's window.** The bug is latent and dates from the repository's first commit, 39897db6 "Paper-Fu: fresh start" (Dec 12). That commit already had `settle(env)` as the only same-tab filing path and `LiveBout.finish → keepFinishedAway`. The mat hand-off moved to `use-match-session.ts` in 59500c96, and `goToModeHome` arrived in 87ed451f (Dec 14). None of today's merges (#219 to #298) touch this path. The diagnosis lane reproduced the bug on fd52acfd, before today's first merge, and I confirmed it on live 3858bc9f. Do not bisect.

## Exact fix (verified)

The diff is `verify/fix-on-a8747a86.diff` in this folder. Its content is identical to `diag/fix.diff`, and it applies cleanly to a8747a86.

1. **New `app/story/story-bout-return.ts`**, exporting `useBoutFinishedElsewhere(key, hasResult, onFinished)`:
   - While `key` (the run's bout that is out, `saga.run?.bout?.key`) is non-null, it listens on `window` for `AUTO_FINISHED_EVENT` (`app/mat/auto-finished.ts`).
   - On each event it calls `onFinished()` only if `hasResult(key)`.
   - `onFinished` is held in a ref, and the listener is removed when `key` becomes null or changes.
2. **`app/story/story-home.tsx`:**
   - Import the hook.
   - In `SagaHomeReady`, right after `useOtherTabSaga`, add:
     `useBoutFinishedElsewhere(saga.run?.bout?.key ?? null, boutResultNoted, () => { void takeStored({ quiet: true }); });`
   - At module level: `const boutResultNoted = (key: string) => sagaBoutResult(key) !== null;`
   - `takeStored` gains `{ quiet = false } = {}` and skips the "Updated from another tab" toast when `quiet` is set.
   - It still re-runs `settle` → `fileBoutResult`, the existing single filing path, which is idempotent per bout key. It still bumps `synced`, so the board remounts from the filed log.

The fix covers all three paths that fire `AUTO_FINISHED_EVENT` after noting the bout:
- `LiveBout.finish` (the pop-up);
- `handOffIfOnAuto`'s fallback when the pop-up is busy;
- `finishSavedDuel` in `auto-runner.ts` (the tab returns after Auto was left unattended).

There is no change to the engine, the rules, card IDs, RNG or pay. Merit is still paid only by the mat's `fileFinishedMatch`.

## Tests

- New file `tests/story/story-bout-return.test.mjs` (2 tests):
  - Unit test of the hook with a fake window: it files nothing for another key or before the result is noted, files once when the result is noted, and has no listener once the key is null.
  - A source check that `SagaHomeReady` wires `useBoutFinishedElsewhere(saga.run?.bout?.key…`.
- Results:
  - Without the fix, the file fails (the module is missing).
  - With only the module and no wiring, test 1 passes and test 2 fails, so the wiring guard works.
  - With the full fix, 2/2 pass.
- Caveat: the wiring test is a regex. If the hook stayed wired but `takeStored` stopped filing, no unit test would catch it. The Playwright run below is the real proof; keep it in the PR notes.
- Results on a8747a86 with the fix:
  - `npm test`: 3568 tests, 3552 pass, 11 todo, 4 skipped, 1 fail. The failure is `tests/mat/bout-reel-host.test.mjs` "by default the reel is the pop-up…". It is unrelated (the file imports nothing from Story) and flaky: in isolation it failed 1 of 3 runs, under load from 3 browsers.
  - `node --test tests/story/*.test.mjs`: 341/341 pass.
  - `npm run build` (tsc, vite, card-inspector check, bundle budget, layer order): passes. Story board JS is 192.6 KB gzip against a 240 KB budget.
  - `npm run health`: passes, no ratchet rose.
  - ESLint: the repo has no `eslint.config.*`, so ESLint is not a project gate.

## Playwright evidence (this verification)

Setup: the save `at-bout-fresh.json` (a fresh profile at the first bout, Auntie Parry vs Ronin Reroll) and the script `verify/handoff.mjs`. For desktop Leave I used `verify/handoff-desk.mjs`, which opens the "More" menu, then "Leave the mat".

| Build | Device | Route | Right after the pop-up finishes (no Done, no reload) | After a reload |
|---|---|---|---|---|
| live 3858bc9f | phone 390x844, touch | Leave sheet | 11 actions, bout still out, sheet still offered: **bug** | filed |
| live 3858bc9f | desktop 1440x900 | Back | 11 actions, bout still out: **bug** | filed |
| fix a8747a86 | phone | Leave sheet | 12 actions, `boutResult`, "+120 Merit", Level-up offer | 12 actions (not filed twice) |
| fix a8747a86 | phone | Back | 12 actions, `boutResult`, "+120 Merit" | 12 |
| fix a8747a86 | desktop | Back | 12 actions, `boutResult`, "+120 Merit" | 12 |
| fix a8747a86 | desktop | Leave sheet | 12 actions, `boutResult`, "+120 Merit" | 12 |

There were no page errors in any run. Logs and screenshots are in `verify/` (`v-live-*`, `v-fix-*`).

## Shots the ship lane must attach

These are required by AGENTS.md: light and dark are co-equal deliverables.

For phone 390x844 with touch, and desktop 1440x900, each in light **and** dark, take three shots:
1. The board with the pop-up playing the bout (the bout sheet is underneath).
2. The board the moment the pop-up says "Your fighter finished the bout", before Done: the sheet is gone, the ticker shows "+N Merit", and the next decision or Level-up is open.
3. After a reload: same action count, no second Merit line.

That is 12 shots. Also check that keyboard focus stays in the pop-up's result card ("See the result") when the board remounts underneath it, and that no "Updated from another tab" toast appears.

## Other modes

Two kinds of problem are possible: filing that waits for the page to mount, which is this bug, and a page that does not refresh after the bout was filed at the finish, which is display only.

- **Temp contract (Ladder › Hiring, `#ladder/hiring`): same bug, code-confirmed, not reproduced.**
  - `TempContractPanel` files only in `useState(() => fileFinishedBout())` on mount. The mat files nothing for `temp-contract` (it is not in `KIND_FILERS`).
  - Its `watchRecord(TEMP_CONTRACT_KEY)` never fires, because nothing writes that key until `fileFinishedBout` runs.
  - The Leave sheet returns to `#ladder/hiring`, so a hired bout handed to Auto and finished in the pop-up is not filed until a remount.
  - Fix it with the same pattern (listen for `AUTO_FINISHED_EVENT`, then `setSaved(fileFinishedBout())`), as its own PR with a Playwright repro.
- **Quarterly Review (kind `weekly`): suspect, check it.**
  - The week's damage record and milestone pay (`fileResult` → `careerStore.recordWeeklyBoss`) run only when `QuarterlyVerdict` renders on the result screen.
  - A Review bout finished in the pop-up and closed with Done, without "See the result", may never file its week damage.
  - Not verified. Needs a repro before a fix.
- **Corporate Ladder (`field-test`, `ladder-grudge`): not affected.** It files at the finish (`KIND_FILERS.fileLadderBout`), and `FieldTestPage` re-reads it through `watchRecord(FIELD_TEST_KEY)` on same-tab save changes.
- **Job Board (`contract`): filing is fine; the display may be stale.** It files at the finish (`fileContractBout`). `JobBoardPage` sets `progress` once from `openJobBoard` and does not watch, so it may show the contract as open until a remount. Not verified; low risk, because the contract fee is paid once per contract per day.
- **Daily Bout: filing is fine.** It files at the finish (`fileDaily` in `fileFinishedMatch`). Whether the desk re-renders was not checked.
- **Weekly Incident: filing is fine.** It files at the finish. `WeeklyIncident` reads `filedIncident` at render, so its line may be stale until a re-render. Not verified.
- **Quick Duel: not affected.** It has no mode-side state.

## Related, separate tickets (not in this PR)

1. **The scene reveal holds Auto at round 1.**
   - If AUTO is pressed right after the face-off, the queued opening scene reveal opens over the Auto bout and holds it at round 1 until "Got it" is tapped (`app/mat/match-table.tsx`, the scene reveal queue).
   - Reproduced again in all 6 runs here (`v-*-reveal-over-auto.png`). This is probably what makes Auto "seem" broken to a player who stays on the mat.
2. **The stale sheet while the pop-up plays.**
   - The board offers "Fight it myself / Watch / Quick-file" instead of a Resume or "Auto is playing" state.
   - A reel save is not resumable (`duelSaveToResume` returns false for `reel && !unattended`), so "Fight it myself" would start a fresh launch of the same bout while the pop-up still plays it.
   - Filing is idempotent by result id and bout key, so double pay is unlikely but not verified.
   - Fix by also listening for `LIVE_BOUT_EVENT` and showing a "playing in the pop-up" state.
3. **Product questions, not bugs:**
   - Board Autopilot never fights bouts.
   - Auto-roll waits for a keep choice when the dice differ (`engine/story/sim.mjs`).
   - Quick-file is gated for bosses, elites and odds under 75%.
   - Story has no auto-continue between bouts.
