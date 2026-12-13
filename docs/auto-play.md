# Auto play: one runtime

Lane 02 of the Great Cleanup drafted this doc and lane 37 finished it once every mode had moved on. It is the one
description of auto play. The old maps in `docs/auto-battle-plan.md` §2 and `docs/auto-battle-reel-plan.md` §2 are folded
into §9 below. The study behind it is `docs/cleanup/autoplay.md`, and the plan's decisions are in `docs/cleanup/plan.md` §2.4.

The owner's words: *"One shared auto-play system, with Take over everywhere"* and *"all auto play from the same code"*.

## The pieces

| Piece | Where | What it is for |
|---|---|---|
| Policy table | `engine/bout/policy.mjs` | `policyFor(spec)`: every judgement a seat can play with, built once |
| Seat controllers | `engine/seat-control.mjs` | who decides for a seat, from decision 0 |
| Bout session | `engine/bout/session.mjs` | setup + decisions + control log + marks; stepping; save and restore |
| Recorder | `engine/bout/tape.mjs` | one record per decision; the take-over cut is a lookup |
| Take over, hand back, ledger | `engine/bout/control.mjs` | `cutAt`, `handBack`, `controlSummary` |
| Headless runner | `engine/bout/play-out.mjs` | `playOut()`: a bout played to its end with nobody watching |
| App session | `app/mat/engine-session.ts` | the setup normaliser around the engine session (same public API as before) |
| App runner | `app/mat/play-out.ts` | `playOut(setup, { computer, limit })`: the headless runner through the normaliser |
| Bout worker | `app/mat/bout.worker.ts` | the one worker: sparring reports, Forge sparring, Story odds and Quick-file |
| Host | `app/mat/live-bout.ts` (`AutoBoutHost`) | holds the session, the pace, the speed, the grace clock and filing-once |
| Mode adapter | `app/mat/auto-bout-host.ts` (`BoutMode`) | what each mode plugs into the host |
| Reel | `app/mat/bout-reel-stage.tsx` (`<BoutReel>`) | the one stage the modal reel and the pop-up both draw |
| Reward hook | `app/mat/auto-bout-filing.ts` (`fileAutoBout`) | the receipt of an auto bout, built only from `controlSummary` |

The engine pieces are framework-free and deterministic: seeded RNG only, no clock, no storage. The game is built by an
injected `createGame(setup)`, and the watch speed is read through an injected function.

## 1. Policy specs

A spec is plain data:

```js
{ level: "student" | "certified" | "master" }            // a difficulty (engine/bots/difficulty.mjs)
{ level, habits?, peeksAtHand? }                          // the level following a game plan
```

- `policyFor(spec)` returns the same policy object for the same spec (habit order does not matter). A bare level is
  exactly `difficultyPolicy(level)`; habits or a peeking rule make it `coachedPolicy(level, habits, { peeksAtHand })`.
- Auto styles are named specs: `styleSpec(styles, id, extraHabits)` (the Ladder lays its `ladderHabits` over a style).
- Policies are replay-safe (their randomness is seeded from the game state), so one policy can serve every session.
- `seatedPolicy(bySeat)` is for raw `Game.run` loops (simulators, probes) that take one policy. A session never needs
  it: it seats its controllers itself.

## 2. Seat controllers

| Controller | Meaning |
|---|---|
| `{ kind: "person" }` | a person decides (the mat's hand and windows) |
| `{ kind: "auto", style }` | an Auto style plays the seat for its person |
| `{ kind: "auto", style, plan }` | an Auto style following a coaching call (`plans(id)` resolves the spec) |
| `{ kind: "computer" }` | the match's own computer (the setup's difficulty, or the policy handed in) |
| `{ kind: "computer", spec }` | the computer on a named judgement |

- `setup.controllers` (one per seat, `null` for the default) gives each seat its controller **from decision 0**. Left
  out, an owned seat (`setup.humanSeats`) starts with its person and every other seat with the match's computer.
- The **owner** of a seat (who is paid: `humanSeats`) stays separate from its **controller**.
- Changing hands is bookkeeping only: an entry in the control log `{ at, seat, controller }`. The game and its RNG are
  never touched, so a bout is still setup + decisions.
- `setController(seat, person | auto)` is the mat's switch (owned seats only, where the match allows Auto).
  `steer(seat, controller)` is for the runtime itself: a coaching call, a hand back to the computer.

## 3. Saves

- **Format 1** is read forever (replay codes, the Highlight Binder, away reports and every save made before this).
- **Format 2** is written only when a save needs it: it carries `setup.controllers`, a coaching call, or a hand back
  to the computer. Every other save is still written as format 1, record for record, so nothing stored changes shape.
- A restore keeps only the hand-offs the session could have made (a save is data from storage): a person or Auto on an
  owned seat where Auto is allowed, a hand back to the judgement the seat started with, or a coaching call on a seat
  nobody owns. Never a person in the computer's chair.
- No storage key is renamed.

## 4. Take over and hand back (one contract)

- **Take over** = `cutAt(saved, cut, seat)`: the save cut at decision `cut`, the seat owned by its person and played by
  them from there. The real earlier controllers stay in the log, so the ledger names who actually played.
  - With a tape, the cut for the beat on screen is `cutForEvent(tape, beat.at)`: the decision after which that event
    first exists. No more replaying prefixes.
  - App side: `takeOverAt(session, { tape, eventIndex, event })` → the mode opens the mat on the save with its own
    `event`, so the result files into the run, review or contract like a bout fought by hand.
- **Hand back** = `handBack(session, seat)`: the seat goes back to the controller it had **before** the take-over (an
  Auto style, a coaching plan, the judgement it was watched with). App side: `handBackSaved(saved)`.
- **The mat's Auto button and every Hand back are the same call:** `handToAuto(session, seat, style?)`
  (`app/mat/auto-battle-controls.ts`). With a style, Auto plays the seat in that style. With none, the seat goes back to
  its judgement from before the take-over (`handBack`). Story's "Hand back to Ringside" is `handBackSaved`, and
  `handBackSaved` is `handToAuto` with no style. Both mats (`match-table`, `phone-mat`) reach it through lane 07's
  `useAutoSeat` hook.
- Taking over and handing straight back gives the same bout as watching to the end (tested).
- A hand back keeps the mat's control and watch log on the session, and a second Take over never cuts before the hand
  back (gameplay-notes (a)): what was played by hand stays the player's.

## 5. The ledger and the reward hook

- `controlSummary(session, seat, watch?)` → `{ turns, autoTurns, unwatchedTurns?, watchedSpeeds? }`. A turn is an
  Auto turn when anyone but a person decided in it. A decision's own mark agrees: on a seat a person owns, the computer
  playing it (a watched seat taken over from, or handed back to) marks it Auto, as an Auto style does. For a mat bout it is exactly the turn split the mat filed before.
- `watch = { speed, skippedShare }` describes a precomputed tape watched in a reel (the fastest speed, the share of
  beats skipped past).
- `fileAutoBout(session, { source, watch })` files the receipt once per match id. `source` (`mat`, `pop-up`, `story`,
  `ladder`, `quarterly`) only picks the table and whether cards are stamped; **the rates stay data in
  `content/packs.json`** (`earnRules.autoPlay`, the `auto-battle` table, Timesheet sources and exemptions).
- Tested equal to today's receipts: the Ladder one-tap, Story's watched bout, and the mat's part-Auto bout.

## 6. The host and the `BoutMode` adapter

`AutoBoutHost` (the pop-up's `LiveBout`, generalised; `LiveBout` remains its name in the shell) holds the session, the
pace, the speed, the grace clock and filing-once. A mode plugs in:

```ts
type BoutMode = {
  id: string;
  label: string;
  place?: string;
  event?: SessionSetup["event"];          // what a taken-over bout files under
  allowTakeOver: boolean;                 // the host refuses release("take-over") without it
  allowHandBack: boolean;
  presentation: "dialog" | "pop-up";      // a precomputed tape played at speed, or a live bout stepped
  file(session, summary): FiledMatch | null;   // filed once; summary is controlSummary of the owner's seat
  onTakeOver?(saved): void;               // the mode opens the mat on the cut save
};
```

- `popUpMode(file)` is the shell pop-up's adapter (today's only user).
- `<BoutReel>` is the one stage: both fighters, whatever the stage carries (announcer calls) and the finish stamp. The
  modal reel and the pop-up both draw it. Light and dark, 44 px targets, reduced motion and the live regions stay with
  their hosts, unchanged.

## 7. The headless runner

`playOut({ setup, controllers, createGame, computer, limit })` plays a bout to its end with nobody watching and returns
the finished session. `Game.run` stays the raw loop for the simulators; a test pins that `playOut` and `Game.run` make
the same decisions for the same judgement (200 Quick Duel seeds in the slow tier, 20 in the fast tier).

In the browser, every unwatched bout runs in the one bout worker (`app/mat/bout.worker.ts`, M6). Each request names its
job:
- `away`: the sparring reports;
- `forge-sparring`: the Card Forge's sparring study;
- `story-odds` and `story-play`: the Story odds and Quick-file;
- `escalation-odds`: the Escalate odds.

The app plays through `playOut` (`app/mat/play-out.ts`). On the mat, Skip to result and a bout finished while its player
was away go through the mat's one door, `skipToResult` (`playsToEnd` in `app/mat/auto-runner.ts` wraps it for a fault).

The measuring scripts play on the same runner. Their output did not change in the move (byte-identical on a seeded sample):

| Script | How it plays |
|---|---|
| `scripts/measure/simulate-modes.mjs` | engine `playOut`, every seat on `baselinePolicy` |
| `scripts/measure/field-data.mjs` | app `playOut` (the player's Quick Duel table), Certified on both seats |
| `scripts/measure/temp-contract-measure.mjs` | app `playOut` with `computer {level}` controllers |
| `scripts/measure/escalate-measure.mjs` | engine `playOut`, the engine's own moves plus seat 0's Escalate habit as a policy |
| `scripts/probes/difficulty-benchmark.mjs` | engine `playOut`, one `computer {level}` controller per seat |
| `scripts/measure/ladder-measure.mjs` | `autoBattle` (`app/ladder/ladder-bout.ts`), the runtime the Ladder itself plays on |
| `scripts/measure/auto-styles-report.mjs` | the app session stepped one decision at a time (`stepBots`): it reads the table between decisions (Focus left at each Ascend, Defense windows), which a played-out bout no longer shows |

**The code-health rule.** `npm run health` counts *play-on loops outside `engine/bout/`*: a `runToEnd` call in app or
script code, or an `advanceAutomaticEvents` call in a file that also applies moves by hand. Only the app's two doors onto
the runtime may do it: `app/mat/play-out.ts` and the mat's `skipToResult` (`app/mat/auto-battle-controls.ts`). It is a
ratchet, so a new loop fails. The ones left when lane 37 landed are listed under Follow-ups below. Tests are not counted,
because they drive the engine on purpose.

## 8. Moving a mode onto the runtime (for lanes 16, 18, 19, 20, 23)

1. Seat the bout with `setup.controllers` (or `policyFor` specs); delete any hand-written seat wrapper.
2. Play it through the host with the mode's `BoutMode`; record a tape for the reel.
3. Take over with `takeOverAt` + the mode's `event`; hand back with `handBackSaved`.
4. File with `fileAutoBout(session, { source, watch })`; delete the mode's own receipt code.
5. Prove it: the mode's equivalence digests stay byte-identical (tests/equivalence), or the change is a declared balance
   change with before/after numbers.

## 9. Where every auto bout plays (the map)

This replaces the "what exists today" maps of `docs/auto-battle-plan.md` §2 and `docs/auto-battle-reel-plan.md` §2. Every
row below is the same `BoutSession` with different controllers.

| Where | Plays through | Take over / Hand back | Files through |
|---|---|---|---|
| The mat's Auto (phone and desktop) | `useAutoSeat` paces `stepBots({ pace: "decision" })`; Skip is `skipToResult` | `takeSeatBack` / `handToAuto` | `fileFinishedMatch` |
| Left to Auto (hidden tab, closed app) | `finishSavedDuel` → `playsToEnd` | the card's "Watch it back" | `fileFinishedMatch`, card in `auto-finished-v1` |
| The shell pop-up | `AutoBoutHost` (`app/mat/live-bout.ts`) with `popUpMode` | `release("take-over")` back to the mat | `popUpMode.file` |
| Story Ringside | `playOnTape` (the tape); odds and Quick-file in the worker | `takeOverAtBeat` / `handBackToRingside` | `storyReceipt` (`fileAutoBout`, source `story`) |
| Corporate Ladder one-tap and auto-continue | `autoBattle` (`app/ladder/ladder-bout.ts`) | mid-bout Take over (`cutAt`) | the reward hook, source `ladder` |
| Quarterly Review | coaching calls as controller entries (`app/today/quarterly-coaching.ts`) | Take over | source `quarterly` |
| Sparring reports, Forge sparring | the bout worker, `playOut` | none (nobody is watching) | their own report records |
| Instant Replay, Incident, Sensei, K.O. poster | read the tape (`app/replay/replay-tape.ts`) | Redo is `cutAt` with `pays: false` | nothing |

The browser behaviour the old maps described still holds: the 900 ms Auto beat and 650 ms opponent floor divided by
1×/2×/4×, the 3-second away grace (`AwayClock`), the `ddb-engine-duel` save, and filing once per result id
(`filed-matches-v1`).

## 10. What was deleted

The copies listed in `docs/cleanup/autoplay.md` §3 are gone: the six seat-policy wrappers (M1), Story's binary-search
take-over and its own hand-back and receipt (M3), `CoachedBout` (M5), the two extra workers (M6), the replay walks (M7),
Job Board dispatch (M8), and in lane 37 the mat's inline `runToEnd`, the scripts' own play loops and the separate
hand-back call. `finishedFacts` (`app/mat/auto-finished.ts`) is now the only place that words a finished bout's card.
The Ideas Lab runners (`engine-bouts.ts`) never reached `main`.

## Follow-ups

- Two play-on loops are still in other lanes' files and are kept in the health baseline: `playOutSaga` in
  `app/story/story-bout-play.ts` could call `playOut`, and `scripts/probes/measure-result.mjs` runs `runToEnd` inside a
  browser page.
- `<BoutReel>` has no `"dialog"` presentation on the host yet, so Story's reel still opens in `BoutReelDialog`.
- "Your agent" as the player's own Auto style everywhere is a measured balance change (plan §2.4), not a cleanup.
