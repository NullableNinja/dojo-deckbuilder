# Build brief: PLAY must always reach the game choice

Owner: "The play button automatically opens a battle now, it doesn't let me choose what type of game to play."

**Verdict.** The diagnosis is right about the cause. Its patch had three defects, all fixed and re-verified here. Base: origin/main 9886f2a0. Line numbers below are from 9886f2a0.

## 1. Root cause

- **`app/play/play-setup.tsx:300`** (`return storedDuelToResume() ? { start: "resume", key: 0 } : null;`). This is the last branch of the `engineDuel` initializer. While `paper-fu:ddb-engine-duel` holds a kept match, every way into `#play` mounts the mat and never draws "Pick a game". That includes the PLAY tab, `#play`, `#play/<format>` and every Quick Duel link.
- **Feeders:**
  - `app/mat/use-match-session.ts:166` saves every new bout before its first move.
  - Back, a nav tab or a hash change leave the mat without asking, so the match is kept silently.
  - `app/home/mobile-dojo-home.tsx:73` hides the phone's "Quick Duel →" link while a match waits.

## 2. Culprit merge

There is none. Line 300 comes from 39897db6 (the Dec 12 "fresh start") and is unchanged in every suspect merge (#220, #233, #191, #297, #239, #274/#283/#298, #204, #227/#255/#273/#295, #300). Bisecting today's merges will not find a culprit.

**What made it visible today:** #191 (merged 2026-12-18 09:06 UTC, built on #154). It made "Fight the Dummy" the only Home lead at every width. That button starts a bout on the mat, the bout is saved at once, and Back keeps it. The next PLAY tap reopens the Dummy bout.

On a fresh save, Fight the Dummy → Back → PLAY opens the mat on the unpatched build at 390×844, 844×390 and 1440×900 (3 of 3). That is most likely the owner's path.

#317 is not on main and does not change where PLAY points. It does edit `companion-app.tsx` and `routing.ts`, so expect a rebase conflict.

## 3. Exact fix

The full patch is `play-skip/fix.patch`: 16 files, +105/−16, and it applies cleanly to 9886f2a0. It changes routing and presentation only. Engine, rules, card data and the save shape are untouched.

1. **New `app/play/play-opening.ts`.** The pure function `playOpening({launch, hotseat, kept, resumeAsked, matWasOnScreen})` decides what Play opens:
   - a queued launch first, then a hotseat match;
   - then "resume" only when a match is kept **and** either `#play/resume` was asked for or the mat was on screen when this tab unloaded;
   - otherwise "setup".

   It also keeps a visit-scoped marker that is set while Play shows the mat and cleared on setup or unmount, so a reload in mid-bout still resumes.
2. **`app/shell/routing.ts`.** Adds `#play/resume` (`resume?: true`) to parse and serialize, and exports `RESUME_MATCH_ROUTE`.
3. **`app/play/play-setup.tsx`.** The initializer calls `playOpening`. Two effects keep the marker. The route subscription opens the kept match when `#play/resume` is followed while the setup is already open.
4. **Explicit resume controls now go to `#play/resume`:**
   - Home lead "Resume the match" (`home/home-lead.ts`)
   - Desk "Pick up where you left off" (`shell/companion-app.tsx`)
   - `shell/saved-activity-links.tsx`
   - `learn/learn-page.tsx` "Return to the mat"
   - `learn/reference-pages.tsx` "Return to your match"
   - **`learn/reference-links.tsx` "Return to match"** (new in this brief)
   - `mat/live-bout-dock.tsx` Take over when off Play
   - `today/event-handoff.ts`, `ladder/ladder-launch.ts`, `story/story-launch.ts`
5. **`app/home/mobile-dojo-home.tsx:73`.** The phone's "Quick Duel →" link is always shown.

**Corrections to the diagnosis patch** (each one failed when checked):
- **Missed resume control: ReturnToMatch.** `app/learn/reference-links.tsx:35` is "Return to match", shown on Search, Library, Rules and Field Manual after "Look up a rule or card" on the mat. It went to plain `#play`, and its comment says "#play resumes the same saved duel". With the original patch, a player who looked up a card could not get back to the mat. It now calls `navigate(RESUME_MATCH_ROUTE)`. Verified: 9 of 9 cells reach the MAT.
- **Direct `sessionStorage` use.** This failed `tests/platform/save-store.test.mjs:210` ("no module reads or writes browser storage around the adapter"). The marker now uses `visitStorage` with `tryWrite`/`tryRemove` and `saveKey("play-mat-on-screen")`, and is registered in the visit list in `app/platform/save-manifest.ts`.
- **`npm run health` failed** (silent catches went from 211 to 212). The try/catch is gone; the adapter's `getItem` already reads a blocked store as empty. `routing.ts` would also have gone 1 line over its baseline, so the doc comment now shares a line with the constant.

## 4. Still required in the same PR (not in the patch; needs a light and dark design pass)

**Add a "Your match is waiting · Resume" row at the top of the Play setup**, on the desktop stepper and the phone ticket. The diagnosis marked this optional. It has to be required, for two reasons:
- **Dead end at Play.** With the fix, Play has no way back to a kept match. Start shows "Start a new bout and replace the saved Quick Duel match? Cancel to keep the saved match." Cancel leaves the player on the setup with no route to that match (verified on phone and desktop; the slot was unchanged).
- **Saves that nothing else offers.** Some saves count for `storedDuelToResume()` but return null from `readSavedMatch()`: unattended Auto saves, retired First Printing saves, saves from another rules revision, and unreadable saves (#296). Home, the Desk and the saved-activity links never offer these. After the fix, nothing opens them.
  - Unattended saves are the worst case. `LiveBoutMount` (`mat/live-bout-mount.tsx:12`, `live-bout-dock.tsx:69`) leaves them to "Play's mat" whenever the route is `playtest`. A cold load at `#play` with one waiting leaves it unfinished until the player leaves Play.

**How to build the row:**
- Show it when `storedDuelToResume()` is true.
- Label it `readSavedMatch()?.label ?? "the match saved on the mat"`.
- Link it to `#play/resume`, which lets the mat run its own retired, unreadable and Auto handling.
- Use Paper-Fu tokens, 44px targets and no green. It must work with the keyboard and in both themes.

## 5. Tests

- **New `tests/play/play-opens-game-choice.test.mjs`** (3 tests):
  - the unconditional resume line is gone;
  - the `playOpening` decision table;
  - `#play/resume` parses and serializes, and every resume control carries it (including ReturnToMatch); PLAY and Quick Duel links do not; the phone Quick Duel link is not hidden.
  - **Result: on main 3 of 3 fail; patched 3 of 3 pass.**
- **`npm test` on the patch** (3520 tests):
  - 1 real failure, the storage-adapter one, now fixed. A rerun of `tests/{platform,shell,play,home,learn}` (835 tests) has 0 failures.
  - 2 failures are environmental: `story-package` needs `art-sources/`, which the sparse checkout leaves out; `bout-reel-host` fails only under load and passes 9 of 9 on its own.
  - The TODO-marked failures are known and predate this change.
- **`npm run health`:** passes.
- **`npm run build`:** passes.
- **Still to add:** a test for the setup resume row once it is built.

## 6. End-to-end verification

The test script is `play-skip/verify/matrix.cjs` (Playwright). Results:

| Build | Cells | Result |
|---|---|---|
| Unpatched | 153 | 48 fail; 6 have no control (phone Quick Duel link hidden) |
| Unpatched, Dummy → Back → PLAY | 3 | 3 fail |
| Final patch | 156 | 156 pass |

What the matrix covered:
- **Saves:** fresh, level3 and veteran (`tools/saves.json`), each with and without a kept match.
- **Sizes:** phone 390×844 with touch, landscape 844×390, desktop 1440×900.
- **Controls and paths:**
  - PLAY tab
  - cold `#play` and `#play/tag-team`
  - in-app `#play`
  - Home's Quick Duel link (phone) or button (desktop)
  - Home lead
  - `#play/resume`
  - reload on the mat
  - mat → Home → PLAY
  - mat → look up a card → Return to match
  - Fight the Dummy → Back → PLAY

Also checked on the final build:
- The setup shows Quick Duel first with "Start here" and no "Recommended" (decision 173 / #220 hold), in both themes.
- Starting a new bout over a kept match still asks first. Cancel keeps the match; OK replaces it.

## 7. Shots required in the PR

Light and dark each, at 390×844, 844×390 and 1440×900:
1. Veteran save with a kept match: PLAY tab opens the setup (step 1 open on desktop; the ticket on phones).
2. The same save: Home lead "Resume the match" opens the mat.
3. Fresh save: Fight the Dummy → Back → PLAY opens the setup.
4. Reload on the mat stays on the mat.
5. Look up a card on the mat → Return to match opens the mat.
6. **New:** the setup resume row (desktop stepper and phone ticket), plus its focus state.
7. The replace prompt shown over a kept match.

Reference shots of the final build are in `play-skip/verify/shots-final/`: the light and dark set listed in `shots.json` there, plus one shot per matrix cell. Shots of the unpatched build are in `play-skip/verify/shots-unpatched/`.

## 8. Related controls (none need a change)

- **Named launches start a bout by design:** Fight the Dummy, Daily "Fight", Story, Ladder, Job and Kata bouts, Friends hotseat (`friends-page.tsx:63`), and the finished-result card (`auto-finished-card.tsx:64`). They go through the launch queue, which wins over the setup.
- **These now reach the setup:**
  - `foil-draw.tsx:66`
  - `collection-record.tsx:64`
  - `pack-counter.tsx:190`
  - `replay-page.tsx:191`
  - `card-forge-page.tsx:115`
  - `mode-gate.tsx:87`
  - `profile-save.tsx:195` "Back to Play"
  - `rivalry-notice.tsx:81`
  - Desk "Play now · Quick Duel" and "Start here"
  - desktop "PLAY QUICK DUEL"
- **A card Dossier on the mat** uses a transient route and does not unmount the mat, so it is unaffected.

## 9. If the owner still sees it after the fix

- He reloaded on the mat, or a restored tab still had the mat on screen.
- He pressed a named fight button, which starts a bout by design.
- He means that the phone ticket preselects the remembered mode ("Game: Quick Duel · Change") instead of showing a separate step 1. That is a separate design question (W2-11 / #160).

## Files

- Patch: `/tmp/claude-0/-home-user-dojo-deckbuilder-2b/c16cb258-74b6-594b-aa7b-7a76e58cecbb/scratchpad/play-skip/fix.patch`
- Test: `/tmp/claude-0/-home-user-dojo-deckbuilder-2b/c16cb258-74b6-594b-aa7b-7a76e58cecbb/scratchpad/play-skip/verify/play-opens-game-choice.test.mjs`
- Matrix results:
  - `/tmp/claude-0/-home-user-dojo-deckbuilder-2b/c16cb258-74b6-594b-aa7b-7a76e58cecbb/scratchpad/play-skip/verify/final.json`
  - `/tmp/claude-0/-home-user-dojo-deckbuilder-2b/c16cb258-74b6-594b-aa7b-7a76e58cecbb/scratchpad/play-skip/verify/unpatched.json`
  - `/tmp/claude-0/-home-user-dojo-deckbuilder-2b/c16cb258-74b6-594b-aa7b-7a76e58cecbb/scratchpad/play-skip/verify/unpatched-dummy.json`
- Scripts:
  - `/tmp/claude-0/-home-user-dojo-deckbuilder-2b/c16cb258-74b6-594b-aa7b-7a76e58cecbb/scratchpad/play-skip/verify/matrix.cjs`
  - `/tmp/claude-0/-home-user-dojo-deckbuilder-2b/c16cb258-74b6-594b-aa7b-7a76e58cecbb/scratchpad/play-skip/verify/shots.cjs`
  - `/tmp/claude-0/-home-user-dojo-deckbuilder-2b/c16cb258-74b6-594b-aa7b-7a76e58cecbb/scratchpad/play-skip/verify/replace.cjs`
- Shots: `/tmp/claude-0/-home-user-dojo-deckbuilder-2b/c16cb258-74b6-594b-aa7b-7a76e58cecbb/scratchpad/play-skip/verify/shots-final/`

Nothing was committed or pushed. The worktree `/home/user/ddb-playskip` has been removed.
