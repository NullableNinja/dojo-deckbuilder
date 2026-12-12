# Great Cleanup study: one auto-play runtime

Read-only study of `origin/main` at `82be3f5f` (decision 325), plus `origin/ideas-10` (Ideas Lab) and `origin/ladder-design`.
Owner question (Dec 12): *"Take over: jump onto the mat mid-bout. How hard would it be to expand this to all auto play
logic so that all auto play is running from the same code instead of multiple different ways of doing it?"*

**Short answer.** It is a medium-sized job, not a rewrite. The hard part already exists. `app/mat/engine-session.ts`
(`EngineSession`) has seat controllers, a control log, per-decision marks, `stepBots`/`runToEnd` and save/restore as
setup + decisions, and the mat, the floating pop-up and Daily/Case Files/Story v1 all use it correctly. What makes it
"many ways" is the code around it. Five modes skip the controller system: they set `humanSeats: []`, wrap two bot
policies in a hand-written `seatPolicy` (five copies plus one in scripts), run their own `stepBots` loops (about nine),
make up their own Merit receipts (four shapes) and have their own take-over and hand-back paths (Story has two that
disagree). The work is to move the session into `engine/`, make every mode go through it, and delete the copies.

Estimate: about **30 old-style agent-hours (about 1 hour of real wall-clock at the team's 1/30 rate)** for the full
migration. The core (engine session, one policy table, Story, and deleting the copies) is about **16 agent-hours (about
30 min)**. Recommended order and the tests that guard it are in §4 and §5.

---

## 1. Every place a bout is played without the player

Key: **Policy** is how each seat decides. **Render** is how it is shown. **Save** is what is kept and whether it
replays. **Pay** is how Merit is filed. **TO/HB** is Take over and Hand back support.

| # | Where | Runner (code) | Policy | Render | Save / replay | Pay (reward accounting) | TO / HB |
|---|---|---|---|---|---|---|---|
| 1 | **Mat Auto** (Quick Duel, Tag Team, Free-for-All, Boss Blitz, Daily Bout, Case Files, old Story boards, Ladder "Fight it yourself", fought Job contracts) | `EngineSession.stepBots({pace:"decision"})` on a timer in `app/mat/match-table.tsx`. Skip is `runToEnd()`. | Owned seat: `{kind:"auto", style}` → `controllerPolicies` → `coachedPolicy("master", habits, {peeksAtHand:false})` (`content/auto-styles.json`). Computer: `difficultyPolicy(setup.difficulty)`. | The mat itself | `SavedSession {setup, decisions, control, watched}` in `ddb-engine-duel`. Replays exactly (control log keyed by decision number). | `fileFinishedMatch` → `matchReceipt` → control split from `marks` (`turnSplit`): `earnRules.autoPlay` 0.75 linear. Unwatched turns are charged to the Timesheet source `unwatched`. Clearance is weighted by watch speed. Daily marks it "Assisted". | **Native.** `setController(seat, person/auto)`. This is the reference implementation. |
| 2 | **Background play** (floating bout-reel pop-up) | `app/mat/live-bout.ts` `LiveBout` adopts the same `EngineSession` object and calls `stepPaced` with `autoWait` pacing. `AwayClock` grace leads to `runToEnd`. On boot, `auto-runner.ts finishSavedDuel` finishes `unattended` saves. | Same as #1 | `live-bout-dock.tsx` (`ReelSide` stage) from `live-reel.ts liveBeats` (computed per step) | Same save, flagged `reel:true` / `unattended:true`. "Watch it back" uses `auto-reel.tsx` → `replay-reel.buildReel`. | Same as #1 via `finishedAwayOf` + `fileFinishedMatch` (one filing per `resultId`) | Take over back to the mat (`release("take-over")`) and Watch on the mat |
| 3 | **Story v2 Ringside: Watch** | `app/story/story-bout-play.ts sagaBoutSession`: `humanSeats: []` + **`seatPolicy` copy #1** (master vs bout difficulty). Plays to the end at once (`playToEnd`) with HP and status snapshots. | Protagonist `difficultyPolicy("master")`, which **peeks at the hidden hand**. Opponent at the bout's difficulty. | `saga-watch.tsx` → `BoutReelDialog` (precomputed beats) | Archived as a replay code on close. The Highlight Binder keeps up to 10. | `autoReceipt` with a **fabricated** control split (`controlFor`: all turns Auto, Ringside speed, skipped share counted as unwatched). Event `saga` is exempt from the Timesheet. | **Take over:** `takeOverSave` finds the cut by **binary search over replays** (O(n log n) restores) and files the earlier decisions as Auto style **"balanced"**, although **master** played them. **Hand back, two paths that disagree:** (a) the mat's own Auto (balanced, no peeking) or (b) Ringside `handBackSession` (master, peeks; decision 323 makes (b) equal to watching to the end). |
| 3b | Story: **Quick-file** and **odds** | `app/story/story-odds.worker.ts` → `playSagaBout` / `quickFileSagaBout`. Odds use 8 fixed seeds (`engine/story/odds.mjs`). | Same as #3 | none / odds chip | none | Quick-file: `controlFor("quick")`, every turn unwatched | none |
| 4 | **Corporate Ladder one-tap auto-battle** | `app/ladder/ladder-bout.ts autoBattle`: `humanSeats: []` + **`seatPolicy` copy #2** with its own HP snapshot loop. Called from `field-test-page.tsx auto()`. | Yours: master (peeks), or a style + `ladderHabits`. Opponent: floor difficulty. | `BoutReelDialog` + `boutStory` text | Saved to Personnel only. The run records `recordBout(..., auto:true)`. | `matchReceipt(session, {auto:true})`: the **"auto-battle" table** (0.6, Merit only, no bonuses, Timesheet `ladder-auto`). Also `recordForgeMatch(auto)`. Filed **before** the reel plays. | **None mid-bout.** "Fight it yourself" only before the bout. |
| 5 | **Ladder auto-continue** (Standing Orders) | `use-auto-continue.ts` → `auto-continue.ts chainStep` → `autoBattle(style)` | Style + `ladderHabits` | `BoutReelDialog` in the Watch view, ticker in the Brief view | Run save after every step | `fileChainBout`: same receipt, Timesheet source `auto-continue`, optional "unpaid" | Hand back = stop the chain before the next fight. No take-over inside a bout. |
| 6 | **Quarterly Review** (watched auto-battle with coaching calls) | `app/today/quarterly-coaching.ts CoachedBout`: **`seatPolicy` copy #3** with a mutable `this.mine` swapped by `coach(planId)` and its own `playStretch` loop | `coachedPolicy("master", plan.habits)` (peeks) vs the review difficulty | `BoutReelDialog` with `break` beats between stretches | The coaching calls live only in `plans[]`, not in the control log, so **a save alone does not say which plan made a decision** | `matchReceipt(auto:true)` (auto-battle table) + `fileDamage` + `recordWeeklyBoss` | None. Coaching is a controller change that the session cannot express. |
| 7 | **Instant Replay** | `replay-reel.buildReel`: restore and re-apply each decision with one snapshot per decision. The same walk is written again in `incident-report.ts`, `sensei-review.ts` and the K.O. poster. | (recorded decisions) | `BoutReelDialog` + banter + calls | Replay code | Replay Merit words only (`replay-merit.ts`) | None ("Redo the Meeting" would add it) |
| 8 | **Away sparring reports** (Timesheet/PTO) | `app/career/away-sim.ts playReport` in `away.worker.ts`: `humanSeats: []` + **`sparringPolicy` copy #4**, `runToEnd` | Style habits on **Certified** (no peeking) vs Certified | Sheet facts. "Watch it back" uses `AutoReel` from the per-report save. | Per-report `SavedSession` | `recordSparringSheet`: Timesheet source `offline` | None |
| 9 | **Job Board "dispatch a team"** | `app/today/job-dispatch-panel.tsx sendCrew` (**engine play inside a React component**): **`seatPolicy` copy #5** with its own `stepBots(200)` loop | master vs tier difficulty | Text report only, **no reel** | **Only `won` and `rounds` are kept**: no save, it cannot be watched or replayed | `settleContract(..., dispatched=true)`: `dispatchShare` 0.5 of the fee, **no match receipt** | None. The crew is locked for N minutes. |
| 10 | Orientation Day | mat | Auto **off** (`match-events.ts` `auto:false`) + tour shield | mat | mat save | pays | Auto hidden |
| 11 | Daily Bout | mat (#1) | Auto allowed | mat | mat save | "Assisted" mark when Auto played a turn | native |
| 12 | Kata Problems + solver | Mat with Auto off. `kata-problems.ts solveProblem` walks every line via `EngineSession.restore` + its own `settle` loop. `scripts/probes/kata-forge.mjs` dev tool. | Certified answers | mat | position + decisions | pays nothing (shared puzzle) | n/a |
| 13 | Card Forge sparring | `forge-sparring.ts` in `forge-sparring.worker.ts`, its own loop | session computer policy (Certified both seats) | panel stats | none | none | n/a |
| 14 | **Simulators** | `engine/simulate.mjs`, `parallel-simulate/worker.mjs`, `second-printing-fingerprint.mjs`, `scripts/simulate-modes`, `balance-report`, `field-data`, `commendation-probe` use **`Game.run({policy})`**. `difficulty-benchmark.mjs` has **`seatedPolicy` (copy #6)**. `auto-styles-report.mjs` uses `stepBots({maxSteps:1})`. `ladder-measure.mjs` uses `autoBattle`. `measure-result.mjs` drives the browser. | baseline / difficulty / style | reports | `Game.run` decision shape (`{step, kind, choice}`) differs from the session's (`{kind, optionId}`) | none | n/a |
| 15 | Story sim | `engine/story/sim.mjs simBout` is a **dice stand-in, not the engine**. `autoPlayStep` plays the *board*, not bouts. Also used by `saga-dev.tsx`. | n/a | n/a | n/a | n/a | n/a |
| 16 | Ideas Lab (`ideas-10`) `app/ideas-lab/engine-bouts.ts` | Its own `playBout` (`runToEnd(4000)`) and `roundByRound` (`stepBots(1)` loop) | session default | prototypes | none | none | `redo-meeting.tsx` is **another take-over implementation** (walk + restore the cut with `humanSeats:[0]` + its own `settle`). The ideas doc says it pays nothing. "Temp Agency" ghosts would add yet another runner. |
| 17 | Legacy CLI | `engine/cli.mjs` → `Game.botTurn` (First Printing `bots.mjs` strategies, **outside the policy system**) | `bots.mjs` | terminal | none | none | n/a |

### What differs today, in one place

- **Seat policy wrappers:** `ladder-bout.ts`, `saga-bout-play.ts`, `quarterly-coaching.ts`, `away-sim.ts`,
  `job-dispatch-panel.tsx` and `scripts/probes/difficulty-benchmark.mjs` each define the same "seat 0 by one policy, seat 1 by
  another" function. The session already has the right idea (`controllerPolicies`), but only for `person`/`auto`
  controllers on owned seats.
- **Play-on loops:** `ladder-bout`, `saga-bout-play.playToEnd`, `CoachedBout.playStretch`, `sendCrew`, `forge-sparring`,
  `kata-problems.settle`, `redo-meeting.settle`, `engine-bouts.roundByRound` and `auto-styles-report`, plus
  `runToEnd` itself. Most of them also take hand-rolled HP snapshots for `reelBeats`.
- **"Who played it" for pay:** four shapes. (1) Real control log + marks (mat, pop-up). (2) `matchReceipt({auto:true})`,
  which hard-codes seat 0 and the auto-battle table (Ladder, Quarterly). (3) Fabricated `controlFor` /
  `handBackReceipt` (Story). (4) A `dispatched` flag (Job Board). Plus (5) the sparring sheet.
- **Your agent's judgement is not one thing:** the mat's Auto styles do not peek at the hidden hand. Ladder one-tap,
  Story Ringside, Quarterly and dispatch use **master, which peeks**. Away reports use the style on **Certified**. So
  Story's "Hand back" on the mat (a style) and "Hand back to Ringside" (master) continue the same bout differently, and
  a take-over files master's decisions as "balanced".
- **Renderers:** two. The precomputed modal `BoutReelDialog` is used by six callers. The live `LiveBoutDock` has its own
  stage, though both share `ReelSide`, `posesFor` and `captionFor`.
- **Bout workers:** three (`saga-odds.worker`, `away.worker`, `forge-sparring.worker`).
- **Dead or duplicate code seen:** `finishedFacts` / `finishedSummary` / `FinishedFacts` exist in both
  `auto-battle-controls.ts` (nothing imports these) and `auto-finished.ts`. `job-dispatch.ts` and `quarterly-review.ts`
  still read `FIRST_PRINTING_CHARACTERS` / `FIRST_PRINTING_CARDS`. `away-sim` defaults its edition to
  `"first-printing"`.

---

## 2. Proposed: one auto-play runtime

### 2.1 Engine side (`engine/bout/`, framework-free, seeded only)

1. **`session.mjs` `BoutSession`**: the core of today's `EngineSession` moved into `engine/`. The game is built by an
   injected `createGame(setup)`. `watchSpeed` and the clock are injected, so `readAutoSpeed` and localStorage stay in
   the app. It keeps: decisions, control log, marks, `act/choose`, `stepBots`, `runToEnd`, `save/restore`, and the
   `botMove` fallback. `app/mat/engine-session.ts` shrinks to the setup normaliser (card pool, career, editions, Care
   Package, Durability, table revision) plus a thin adapter.
2. **Every seat has a controller from decision 0.** `setup.controllers` (or control entries at `at:0`) replaces
   `humanSeats: []` + `seatPolicy`. Controller kinds:
   - `person`
   - `computer {spec}`
   - `auto {style}`
   - `auto {style, plan}`: a coaching call, logged as a control entry, so the Quarterly Review replays from its save alone

   The **owner** of a seat (who is paid) stays separate from its **controller**, as today.
3. **`policy.mjs`: one policy table.** A policy spec is `{level, habits?, peeksAtHand?}`, and Auto styles are named
   specs. `policyFor(spec)` is cached. This one function replaces the six wrappers. The Ladder one-tap and Story keep
   `{level:"master"}` at first, so the results stay **bit-identical**. Unifying "your agent" onto a style is a separate
   balance decision (§6).
4. **`tape.mjs`: the recorder.** One record per decision: `{seat, auto, eventsAfter, hp[], status?}`.
   - The bout reel (`reelBeats`), `liveBeats`, Incident Report, Sensei's Review, the K.O. poster and Redo all read it.
     That removes four replay walks and every snapshot loop.
   - **Take-over cut by beat** becomes a lookup: the first decision whose `eventsAfter > beat.at`. This replaces
     `takeOverSave`'s binary search over replays.
5. **`control.mjs` (today's `seat-control.mjs` + `turnSplit`)**:
   - `cutAt(saved, decision, seat)`: Take over. The seat goes to `person` from the cut on, and the real earlier
     controller stays in the log.
   - `handBack(session, seat)`: Hand back. The seat goes back to the **controller it had before the take-over**.
   - `controlSummary(marks, seat, watch?)`: the one shape the ledger reads. `watch` gives a precomputed tape its viewing
     speed and skipped share.
6. **`playOut(setup, controllers, {limit})`**: the one headless runner. It is used by the workers, `ladder-measure`,
   `auto-styles-report`, `field-data` and the Ideas Lab. `Game.run` stays as the raw high-throughput loop for
   `simulate.mjs` and the fingerprints. A test pins that `playOut` and `Game.run` make the same decisions for the same
   policy (decision shapes are normalised).

### 2.2 App side

7. **One `AutoBoutHost`**: `LiveBout` generalised. It holds the session, the pace, the speed, the grace clock and
   filing-once. A mode plugs in a small **`BoutMode` adapter**:
   `{label, place, event, allowTakeOver, allowHandBack, presentation: "dialog" | "pop-up", file(session, summary), onTakeOver(saved)}`.
   - Story Ringside, the Ladder reel, the Quarterly Review and the background pop-up are the same host with different
     adapters.
   - A precomputed bout is a tape played at speed. A live bout is stepped. Both run through the host.
8. **One `<BoutReel>` component**: merge `BoutReelDialog` and the `LiveBoutDock` stage. They already share `ReelSide`,
   `posesFor` and `captionFor`. Banter, calls, status strip, break beats, nudge, Take over and Hand back become props
   from the adapter. Light and dark modes, 44 px targets, reduced motion and the live region are kept as they are today.
9. **One take-over / hand-back contract**:
   - `takeOver(host, beat)` → `cutAt` → `queueLaunch` with the mode's own `event`, so the result files into the
     run/review/contract like a bout fought by hand.
   - `handBack(saved)` → `host.adopt(restore(saved) with the seat back on its earlier controller)`.
   - The mat's Auto button and "Hand back to Ringside" become the same call. `eventAllowsAuto` (Orientation, Exam,
     Kata) still gates it.
10. **One reward hook**: `fileAutoBout(session, {source, watch})` → `matchReceipt` built **only** from
    `controlSummary`. The rates stay data in `content/packs.json` (`autoPlay`, the `auto-battle` table, Timesheet
    sources, `exempt`, `dispatchShare`), chosen by `source` + event. Deleted:
    - `matchReceipt`'s `auto` branch
    - `autoReceipt`, `controlFor` and `handBackReceipt`
    - the receipt half of `fileChainBout`
    - dispatch's flag path

    Write-ahead filing (the Ladder files before the reel) becomes "file when the tape ends or is skipped". A reload
    mid-reel replays the same seeded tape, so this adds no exploit beyond what Take over already allows on purpose.
11. **One bout worker** (`bout.worker.ts` running `playOut`) replaces the three workers.

---

## 3. What gets deleted

- **Seat policy copies:** all six `seatPolicy`/`sparringPolicy`/`seatedPolicy` copies, and the HP snapshot loops in
  `ladder-bout`, `saga-bout-play`, `quarterly-coaching` and `saga-watch`.
- **Story:** `takeOverSave` (binary search), `handBackSession`, `handBackReceipt`, `controlFor`, `autoReceipt`,
  `WATCHED_STYLE`.
- **Quarterly Review:** `CoachedBout` (it becomes control entries + an adapter).
- **Ladder:** most of `ladder-bout.autoBattle` (it keeps the `boutStory` call). The `auto()` filing block in
  `field-test-page.tsx` folds into the reward hook.
- **Job Board:** `sendCrew` in `job-dispatch-panel.tsx`. If the dispatch study retires the feature, `job-dispatch.ts`,
  `job-dispatch-panel.tsx`, the `dispatches` store and `dispatchShare` go too.
- **Replay walks:** the copies in `replay-reel`, `incident-report`, `sensei-review` and `redo-meeting` (they read the
  tape instead).
- **Duplicates:** `finishedFacts` and friends in `auto-battle-controls.ts`, two of the three workers, and
  `engine-bouts.ts`'s own runners.
- **Legacy (repo-cleanup track):** `engine/cli.mjs` + `Game.botTurn` + the `bots.mjs` strategy bot. `cardScore` stays
  for `ladder-orders` and `difficulty`.
- **Docs:** fold `docs/auto-battle-plan.md` §2 and `docs/auto-battle-reel-plan.md` §2 (both describe today's split)
  into one `docs/auto-play.md`.

---

## 4. Migration order (mode by mode)

The agent-hour figures below are old-style estimates. Real wall-clock is about 1/30 of them.

| Step | What | Agent-h | Real |
|---|---|---:|---:|
| M0 | **Pin today.** Seeded digest tests for every runner as it stands: Ladder `autoBattle` (one-tap and each style), Story watch / quick-file / take-over / hand-back, Quarterly with a fixed call list, dispatch (pull `sendCrew` out of the component first), `playReport`, forge sparring, Ideas Lab `playBout`. Each records winner, reason, rounds, final HP, hash(decisions) and the receipt (Merit, tables, Timesheet source). | 2 | 4 min |
| M1 | **One policy table and seat controllers.** `policyFor(spec)`, `computer {spec}` controllers, `setup.controllers`; delete the six wrappers. All M0 digests must stay identical. | 3 | 6 min |
| M2 | **Session into `engine/bout/`** + tape + `controlSummary`; `app/mat/engine-session.ts` becomes the setup normaliser. `SavedSession format: 2` (§6 saves). | 5 | 10 min |
| M3 | **Story Ringside** on the host and tape. Take over by lookup. The control log records the real watcher spec, not "balanced". One Hand back. Quick-file and odds via `playOut` in the one worker. | 4 | 8 min |
| M4 | **Ladder** one-tap + auto-continue on the host and reward hook. Optional new **Take over mid-bout on the Ladder reel** (with the `field-test` event so the result files into the run): +2 h. | 4 (+2) | 8 (+4) min |
| M5 | **Quarterly Review**: coaching calls as control entries; delete `CoachedBout`. Take over here is an owner call (§6). | 3 | 6 min |
| M6 | **Away reports + Forge sparring** onto `playOut` + one bout worker. | 2 | 4 min |
| M7 | **Instant Replay / Incident / Sensei / K.O. poster** read the tape. **Redo the Meeting**, if shipped, is `cutAt` on a finished bout with a `redo` event that `pays:false` (+3 h for its UI). | 2 (+3) | 4 (+6) min |
| M8 | **Job Board dispatch**: retire per the Job Board case study (recommended). Migration pays any uncollected won dispatch once, then drops `dispatches`. If it is kept instead, it becomes "send on Auto" through the host (source `dispatch`) with a real save. | 1.5 | 3 min |
| M9 | **Delete and document**: everything in §3, scripts on `playOut`, the Ideas Lab on the runtime, and `docs/auto-play.md`. | 2 | 4 min |
| | **Core (M0-M3 + M9)** | **16** | **~32 min** |
| | **Full (all steps, incl. Ladder take-over and Redo UI)** | **~33.5** | **~67 min** |

The **one-pop-up `<BoutReel>` merge** (§2.2 item 8) runs alongside M3-M5. It is included above, about 3 h of the
total. Each step ends green on `npm test` and `npm run build` (bundle budgets included), and is checked in light and
dark modes at desktop and phone widths.

---

## 5. Tests

- **Seeded equivalence (the gate).** For each runner in M0, the same seed must give the same result before and after:
  winner, reason, rounds, HP, `hash(decisions)`, event count and the receipt. This is checked on 20 or more seeds per
  mode, and on 5 seeds × 3 cut points for take-over and hand-back. These checks run against the new code from M1 on and
  are deleted only with the old code.
- **Determinism contract (`docs/auto-battle-plan.md` §3.2), extended to every mode:**
  - (a) A seat on `auto {spec}` from decision 0 equals the old wrapper.
  - (b) Taking over at decision *k* and playing exactly what Auto would have played gives the same match, event for
    event and RNG state for RNG state.
  - (c) Save, reload and restore at any decision, with any switches (coaching calls included), gives the identical game.
  - (d) Take over then immediately Hand back gives the same result as watching to the end, for Story, the Ladder and
    the pop-up.
- **`playOut` ≡ `Game.run`:** the same decisions for the same policy on 200 Quick Duel seeds.
- **Fingerprints stay unchanged:** `engine/fingerprint.mjs`, the 200-game Quick Duel fingerprint and
  `npm run ladder:measure` / `auto:styles` reports.
- **Ledger:** `controlSummary` gives the same `{turns, autoTurns, unwatchedTurns, watchedSpeeds}` that today's receipts
  carried, for every mode. Pay is the same to the Merit (`tests/auto-pay`, `unwatched-paths`, `timesheet`).
- **Saves:** every fixture in `tests/fixtures/shipped-save-records.json` plus format-1 saves (`ddb-engine-duel` with
  `reel` / `unattended`, Story take-over saves, Highlight Binder replay codes, away sheets, Ladder runs mid-chain)
  restore to the same game after migration.

---

## 6. Risks, owner calls and dependencies

**Risks**

- **Hidden behaviour differences between runners.** Examples: the `botMove` fallback versus `Game.run` throwing,
  `advanceAutomaticEvents` ordering, `position` application. M0 digests catch these. Policies are replay-safe (seeded
  `chance()` from game state, `engine/bots/difficulty.mjs` §"Replay-safe randomness"), so caching specs is safe.
- **Saves.** Hard beta, so migrate freely but never lose anything. Format 2 adds `controllers`. A format-1 save with
  `humanSeats: []` maps to `computer` specs. The format-1 reader stays forever, because replay codes and the Highlight
  Binder hold old setups. Uncollected dispatches are paid before the store is dropped.
- **Reward drift.** Story take-over ledgers will name the real policy. Pay depends only on the counts, so the Merit is
  unchanged, and the M0 receipts pin it.
- **Bundle budgets.** The engine session must not pull app modules into the shell (250 KB) or past the Story Ringside
  budget (575 KB). Keep the host and reel lazy as today.
- **Cost.** Master look-ahead is expensive, which is why away reports use Certified. The one worker keeps that out of
  the main thread.

**Owner calls (none of them block the core)**

1. **Should "your agent" be one judgement everywhere?** Today the Ladder one-tap, Story and Quarterly use master, which
   **peeks** at the opponent's hand. The mat's Auto styles do not. Recommendation: move everything onto the player's
   Auto style after M1, re-run `ladder:measure` and the Story sim, and retune difficulty. That is a separate,
   measurable balance change.
2. **Take over on the Ladder reel and the Quarterly Review?** Recommendation: yes on the Ladder (pays pro rata, files
   into the run). On the Quarterly Review, either no, or the bout becomes hand-played for the week's score; the owner
   decides.
3. **Merge the Ladder's `auto-battle` table (0.6, Merit only) into `autoPlay` (0.75 linear)?** The mechanism is unified
   either way; this only changes the rates.
4. **Dispatch:** retire it, as the owner leans and the Job Board case study recommends.

**Dependencies**

- **Done:** First Printing retirement (decisions 321-325). The Second Printing fingerprint exists.
- **In flight:** the `story-v2-m3` branch (touches `saga-bout-play`, `saga-watch`, `bout-reel-dialog`). Merge it before
  M3 or rebase M3 on it. `ladder-design` balance sims should run after M1 and M4, so they measure the code that ships.
- **Job Board case study:** decides M8.
- **The one-time history rewrite** (rebase over v1, or a new repo): do it before M0, or freeze branches during M1-M2,
  because these steps touch many files.
- **This is the "clean the code" leg of the Great Cleanup.** Use the `martin-clean-code` skill: one reason to change
  per module, no duplicated policy code, ports for storage and the clock. The Clean Code pass (backlog 5) should follow
  this step, not run in parallel with it.
