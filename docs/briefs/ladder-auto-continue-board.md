# BUILD BRIEF: Ladder auto-continue keeps the board on screen

Owner request: "For corporate ladder, I'd love to still see the game board for auto continue, seeing only the battle screen and log kinda kills the experience."

Base: /home/user/dojo-deckbuilder at origin/main cb404f59. Presentation only.

## 0. Verdict

Scores are 1 to 5, where 5 is best.

| Criterion | Split stage | Board-first | Cutaway |
|---|---|---|---|
| Owner intent: the board is the experience | **5**. The whole board is visible in every frame. | **5**. Same as Split. | 3. A modal covers about 60% of the screen; at 360px only the top ~170px of the board shows during a bout. |
| Mobile feel | 4. One screen, fixed slots, big reel. | **5**. Fixed dock, tidy inset. | 4 |
| Clarity of each bout | **5**. The full reel plays inline at a useful size. | 4. The inset is small, and the full reel is one tap away. | 3. Highlights skip beats, so the player sees less of the fight. |
| Pacing | 4. Today's timing; speed is chosen per reel. | 4. Today's timing plus a Speed button, but it lengthens non-bout steps (+2 to 4s per floor). | **5**. A bout takes 3.5 to 5s. |
| Build cost and risk | **4**. One opt-in `host` prop on `BoutReelDialog` and one layout file. | 2. Moves the reel's timer engine into `useReelTape` and keeps two surfaces for one bout in sync. Touches every reel host. | 3. Highlight selection, a new Take over "from beat N" rule, and a reshaped modal. |
| Performance | 4. No mat chunk. Only CSS and about 80 lines of TSX are added. | 4 | **5**. Fewer reel renders. |
| Accessibility | 4. Non-modal on purpose. Needs gated autofocus and a hand-written Escape handler. | 4. Two surfaces, plus Escape changes meaning in the expanded reel. | 4. Keeps the modal, but the board is inert during bouts. |
| Both themes | 4 | 4 | 4 |
| **Total** | **34** | 32 | 31 |

**Winner: Split stage.** It is the only design that shows the whole board during every bout without a second reel surface or a change to what a bout shows. It reuses the existing reel as it is, so the work is mostly layout.

**Ideas grafted in from the other designs:**
- From Board-first:
  - fixed-height board window and pane with `contain: layout paint`;
  - Take over and Skip stay in place (`aria-disabled`) between bouts, so the controls never shift;
  - a brass "live" ring on the bout node;
  - the "+N Merit" run tally chip;
  - an instant `scrollIntoView` on desktop when the chain starts;
  - the speed choice carries over to the next bout;
  - a capture test that asserts the control boxes stay put.
- From Cutaway:
  - node pay stamps stay for the whole floor, and older ones shrink to a small seal;
  - the post-bout spoken line includes the Merit;
  - desktop and tablet layout is scoped under one run-view class, so the non-auto layout cannot drift.

**Ideas rejected for this PR:**
- **Highlights reel.** It changes what is shown of a bout, and it complicates Take over. Logged as a follow-up.
- **Expanded inset and `useReelTape`.** Too much churn in a component other features share.
- **A new Pause state.** Stop plus the stop card's Resume already do the job.
- **Longer `STEP_MS`.** Pacing must stay fast. The "Just now" card (section 2) gives the player time to read a non-bout result, without slowing the chain.

## 1. Goal (one line)

While auto-continue runs, the Ladder run view becomes one fixed-height screen with three parts: the live board on top (path, token, pay stamps), the bout reel playing inline under it, and one control bar that never moves. Rules, rewards, seeds, outcomes and the single reward door do not change.

## 2. Exact behaviour, moment by moment (Watch view)

The chain loop in `useAutoContinue` (`step`, `fileStep`, `reelDone`, `halt`) and `STEP_MS` (700 / 160) stay exactly as they are. Only what renders changes.

| Moment | Board | Pane | Control bar |
|---|---|---|---|
| **Chain starts** (`running` becomes true) | Stays mounted and visible at every size. The `display:none` rule is removed. The phone fold (`<details>`) is forced open (not folded) while running. | Shows the between-bouts card (below). | Mounts. Focus goes once to the split's sr-only `h2` ("Auto-continue: {fighter}, Floor N") with `preventScroll`. At ≥861px the split is then scrolled into view once with `scrollIntoView({block:"start", behavior:"auto"})`. |
| **Between steps, next stop is a fight** (bout, elite, boss, rival) | The token sits on that node. The node shows a brass `is-live` ring, which pulses unless reduced motion is on. | Matchup card: two 96px portraits, "vs", HP under each and the difficulty. Uses the `FieldVersus` component extracted from `ladder-stop-panel.tsx:164`. Under it, the "Just now" line: the latest `orderLog` entry, shown with `LogLine`. | Every slot is present. Take over and Skip are `aria-disabled`. Speed is live and sets the next reel's speed. |
| **Between steps, next stop is not a fight** (incident, find, supply, vending, infirmary, merchant, corridor, fork) | Token on the node. | Stop slip with three parts: `StopIcon`, then `stopLabel` and "Orders deciding…", then the same "Just now" line. | As above. |
| **Non-bout step resolves** (`fileStep` straight away, unchanged) | `run.stop` advances, and `useTokenHop` arcs the token to the next node. That function already exists. The path follows the token (see Motion). At a fork, the chosen lane uses the existing `chosen` styling. | The "Just now" line becomes the new entry (e.g. "Fifteen Minutes Due: Cover the belt."). The "Next" part re-renders for the new stop. | Unchanged. |
| **Bout step prepared** (`pendingStep` + `setReel`, unchanged) | Token stays on the bout node with the live ring. | The between card is swapped for `BoutReelDialog host="inline"`: the same `fastStart`, `closeAfterMs={1400}`, `onTakeOver`, eyebrow and finish label as today. Its face-off opening continues the matchup card's composition. The `logBeforeReel` rule still holds: no spoiler line. | Take over and Skip become live. Their buttons are the reel's own footer controls, placed in the control bar (see section 5). |
| **Beats play** | Static. Nothing on the board moves during a bout, which saves frame budget. | Today's playback: beats, impact, HP plates, caption, progress bar, Paper Foley. | Speed (Step / 1× / 2× / 4× via the existing `speed` / `onSpeed` props) applies now and to the next bouts. The choice lives in a session-only state in the slot and is not persisted. |
| **Bout finishes** | — | The Won / Lost stamp shows, as today. After 1400ms `onClose` calls `chain.reelDone`, which calls `fileStep`, then `fileChainBout`, then `careerStore.fileResult(..., "auto-continue")`. This is the one reward door, and there are no new call sites. | No finish-button autofocus inline (see section 7). |
| **After filing** (the run is saved with `orderLog.at(-1).merit` set) | The cleared node gets its ✓ and a pay stamp read from `orderLog`: brass "+N" when paid, danger-ink "Lost", dashed muted "Unpaid", nothing for a grudge match, a torn "Spare used" mark when the Spare Uniform was spent. The status strip's HP bar and the "+N Merit" tally (`chainTally(run).merit`) update. The token hops to the next stop. | Goes back to the between card. "Just now" shows the bout's line. | If the reel closed while focus was on Skip, `reelDone`'s existing fallback sends focus to `chain.ticker`. That ref now points at the control-bar group. |
| **Floor change** | The path swaps to the new floor, and the token plays its existing `dropIn`. The floor strip fills one segment. The quiet-tier floor confetti plays through `useFx({autopilot})`, as today. Stamps from the old floor leave with it. | Unchanged. | Unchanged. |
| **Stop reason fires** (`halt`) | Stays where it is, with the token on the stop that handed back. | Replaced by the existing `StopCard`, which may grow; it carries `RouteCards` at a fork. Focus goes to `stopHeading`, as today. | Unmounts. `running` is false, so `StopPanel`, `AbandonButton`, objectives and `HiringReturn` come back exactly as today. |
| **Run over** | Unchanged from today: the RunReport. On phones `.field-page--ended .ladder-map{display:none}` still applies (out of scope). | — | — |

**Brief view.** Same split and same board behaviour. The pane never hosts a reel. It hosts the `OrdersLog` in a fixed-height box that scrolls inside itself (`overscroll-behavior: contain`), newest line at the bottom. The control bar has a single row: Stop, Fight the next bout myself, Log. The page no longer scrolls away from the board (today's scrollY was 190 to 313).

## 3. Layouts per size

**How the layout works**
- The split is `.field-board.is-chain-split`, applied only while `chain.running`.
- Heights come from `100dvh` minus the shell header and the tab bar, so no step can reflow the page.
- The path's floor-to-floor height changes stay inside the board window.
- A half floor's vertical path scrolls inside the same window and stays centred on the token.

**390x844 and 412x915 (primary)**

Room available: header 56 and tab bar 64 leave 724px; 412x915 leaves about 795px.

1. **Board card**, about 230px, 8px padding:
   - status row, 44px: portrait 34, name, "· Floor N", HP bar "23/28 HP", and the brass "+N Merit" tally on the right;
   - 7-segment floor strip, 16px; it replaces `.ladder-rungs` below 860px;
   - path window, 142px fixed, with the floor-name plate at top left and the 44px Key chip at top right.
2. **Pane**, `flex: 1`, about 330px (about 400px at 412): reel header 36, HP plates 44, the stage takes the rest (standees capped at 200px), caption held at 2 lines, then a 4px progress bar.
3. **Control bar**, about 144px:
   - tape line "Standing orders in control · Watch view";
   - row A: [Stop (ember)] [Fight the next bout myself] [Log · n];
   - row B: [Speed] [Take over] [Skip to end];
   - every target is 44 to 52px.
4. 16px side gutters. Bottom padding clears the raised PLAY tab.

**360x800**
- Same stack.
- Path 128px. The stage gets about 160px.
- Plates use the existing ≤380 rule. The caption holds 3 lines (the existing ≤379 rule).
- Control columns: `1fr 1.5fr 56px`.
- No horizontal scroll.

**Short portrait (≤440 wide and ≤660 tall, e.g. 360x640)**
- The status row and floor strip stay.
- The path drops to 112px. Node labels hide except the current stop's.
- The control bar collapses to one row of six 52px buttons:
  - short visible labels: Stop, Me next, Log, 2×, Take over, Skip;
  - each `aria-label` carries the full name;
  - the tape line is hidden.
- The pane keeps about 250px.

**Landscape phone (844x390)**
- Header 44 and tab bar 44 leave about 300px.
- Two columns:
  - left, 330px: status row, floor strip, and the path filling the rest;
  - right: the reel, using the existing landscape treatments (no eyebrow, one-line caption), with one control row under it: [Stop][Me next][Log] | [2×][Take over][Skip].
- The tab bar stays. Hiding it is an owner decision; see section 9.

**Tablet portrait (768x1024, uses the ≤860 rules)**
- Phone stack.
- Board about 300px: path 180px, full labels.
- Pane about 520px, standees at full size (250).
- Control bar is one row of six labelled buttons.

**Tablet landscape (1024x768) and desktop (1440x900)**
- Two columns inside the page frame, under `.field-board.is-chain-split` only:
  - left: the full `LadderMap` with its rungs column, `position: sticky; top: header + 12px`; 420px wide on a tablet, 560px on desktop;
  - right: the pane (max 760px) with the control bar under it.
- The non-auto layout is untouched.
- The one-time instant `scrollIntoView` on chain start fixes today's map sitting at top -374px.

## 4. Motion, and its reduced-motion version

Reduced motion means any of: `prefers-reduced-motion`, `data-motion="reduced"`, or `cardMotionDisabled`.

| Element | Normal | Reduced motion |
|---|---|---|
| Token move | Existing `useTokenHop` arc, 340 to 720ms by distance, with a landing squash. | Appears in place (already the case). |
| Path follow | The existing `scrollLeft` centring effect gets `behavior: "smooth"` (about 360ms), plus the same effect for the half floor's vertical path. Auto-follow pauses for 4s after the player drags the path. | Instant. |
| Live ring on the bout node | Brass ring with a slow 1.6s opacity pulse. | Static ring. |
| Pay stamp | Presses on in 240ms: scale 1.15 to 1, rotate -5°. When the token hops past, older stamps shrink to a 20px seal over 200ms. | Appears at its final tilt; the shrink is instant. |
| HP bar and Merit tally | Width transition 300ms; the tally rolls over 300ms. | Values change in one step. |
| Pane swap (between card and reel) | 160ms cross-fade (opacity plus a 6px rise). | Instant swap. |
| Reel | Today's motion. | Today's `.is-still`. Poses and numbers still change beat by beat; nothing lunges or shakes; Foley off. |
| Floor change | Existing `dropIn` 450ms and quiet-tier confetti. | Static tier. |
| Desktop entry scroll | `behavior: "auto"` (instant) in both modes. No smooth-scroll theatrics. | Same. |

All of this is transform and opacity, except the path scroll. Decorative layers (ring, stamps) are children of their `.ladder-node`, so they move with it.

## 5. Controls

All targets are ≥44px and keep the same slot whatever the state.

**The bar.** `role="group"`, `aria-label="Auto-continue controls"`, holding the `chain.ticker` ref.
- **Stop** (ember primary): `chain.stopNow`, then `StopCard`.
- **Fight the next bout myself** (`aria-pressed`): `chain.toggleHandBack`.
- **Log · n**: opens a non-modal `<details>` drawer over the pane, never over the board, showing `OrdersLog`: last 20 lines, max 40dvh, internal scroll.
  - `n` is the number of lines added since the drawer was last opened.
  - Escape closes it and returns focus to Log. This is the `MapKey` pattern.
- **Speed**: the reel's existing speed control, carried over to the next bout.
- **Take over**: the reel's `onTakeOver`, which calls `chain.takeOver`, then `takeOverOnMat`. This is the only path that loads the mat chunk, as today.
- **Skip to end**: the reel's existing skip.

**How the reel's controls get into the bar.**
- With `host="inline"`, `BoutReelDialog` renders its `footer.bout-reel__controls` and `ticker` as the last children of the section.
- `ladder-chain-split.tsx` lays out the pane and the bar with a single CSS grid. The inline reel section uses `display: contents` for its footer, or `grid-template-areas` on a wrapper that includes it, so its buttons sit in row B.
- Between bouts the slot renders placeholder buttons with the same labels and `aria-disabled="true"`.
- No duplicate Stop or Fight-myself buttons: `ChainReel` stops passing the compact `ChainTicker` into the reel when it is inline.

**Board while running.** The Key chip and dragging the path stay live. Stops are not clickable while the chain runs (as today, they are not actions).

**Leave.** The header back button or the tab bar. `ladder-page.tsx:71` already calls `stopNow`.

## 6. Files and components

**Change**
- `app/mat/bout-reel-dialog.tsx`: add `host?: "modal" | "inline"`, defaulting to `"modal"`.
  - Inline renders `<section className="bout-reel bout-reel--inline" aria-labelledby={id}>`.
  - Inline skips `openModal` / `closeModal`.
  - The `onCancel` body moves into one `onEscape()`. The dialog calls it from `onCancel`; inline exposes it through `onKeyDown` on the section.
  - Finish-button autofocus runs inline only when `document.activeElement` is inside the reel or is `body`.
  - Use `useId()` for the title id inline, so it cannot clash with a modal reel.
  - Story, Instant Replay, Quarterly Review, the office pool, `auto-reel.tsx` and the hand-started Ladder `BoutReel` keep the default and do not change.
- `app/mat/bout-reel-dialog.css`: selectors written as `dialog.bout-reel …` or `.bout-reel[open]` that matter for layout become `.bout-reel:is(dialog, .bout-reel--inline)`. Add an inline base: no `::backdrop`, no margins, height 100% of the pane.
- `app/ladder/ladder-reel-slot.tsx`: `ChainReel` passes `host="inline"`, drops the `ticker` prop, and holds the session speed (`speed` / `onSpeed`). `BoutReel` (hand-started) is unchanged.
- `app/ladder/ladder-run-view.tsx`: while `chain.running`, render `<ChainSplit>` in place of the stage's `ChainTicker` + `ChainReel`. `FloorMap` gets `running`. Add `is-chain-split` to `.field-board`. The sr-only polite `liveLine` region stays exactly where it is, with the same rule (muted while a reel plays).
- `app/ladder/ladder-floor-map.tsx`: `FloorMap({ running })` means no fold. `RunStatusStrip` gets the "+N Merit" tally chip when `run.orders` exists.
- `app/ladder/ladder-map.tsx`, `LadderMap({ liveStop, stamps })`:
  - adds `.is-live`;
  - draws a `NodeStamp` inside the existing `.ladder-node`;
  - adds smooth follow and half-floor follow to the existing scroll effect, gated on motion;
  - extends the node sr text with ", cleared, won, 11 Merit" or ", in play". This text is not live.
- `app/ladder/ladder-stop-panel.tsx`: extract `.field-versus` (line 164) into `FieldVersus`, which the stop panel and the pane share. Markup and CSS unchanged.
- `app/ladder/ladder.css`:
  - delete the `display:none` line at 298-304; keep `overflow-anchor: none`;
  - add a comment pointing to the split.
- `app/ladder/ladder-orders.css`: scope the phone `100dvh` reel rules (98-123) to `dialog.bout-reel` (no effect today, but it future-proofs them). Add the split, pane, bar, stamp and live-ring CSS. Use Paper-Fu tokens only: brass for Merit, ember for Stop, danger for Lost. No new green.

**New**
- `app/ladder/ladder-chain-split.tsx`, about 100 to 140 lines:
  - `ChainSplit` lays out the pane, bar and Log drawer;
  - `BetweenCard` shows the matchup or the stop slip, plus "Just now";
  - `chainStamps(run)` is a pure helper that turns `orderLog` into node stamps for the current floor, keyed by `entry.stop`.
- `LOG_LIMIT` is 132, so the stamps for a floor are always available.

**Keep (no change)**
- `engine/ladder/*`
- `app/mat/auto-continue.ts`
- the step, filing and halting logic in `use-auto-continue.ts`
- `STEP_MS`
- `useAutoBattle`, `ladder-auto-battle.ts`
- `ladder-chain-after.tsx`
- run seeds, `careerStore`

**Imports**
- `ladder-chain-split.tsx` must not import from `app/mat` except types and what is already in the ladder chunk (`BoutReelDialog`, `use-auto-continue` types).
- Never import `live-bout-dock.tsx` or anything that pulls in the engine.

## 7. Presentation-only guarantees and tests

**Guarantees** (each item also goes in the PR description):
1. No diff under `engine/`, `app/mat/auto-continue.ts`, generated data, canonical JSON or `app/playtest.tsx`.
2. `use-auto-continue.ts` has no change to `step`, `fileStep`, `reelDone`, `halt` or `STEP_MS`. Only a ref target or comment may change.
3. `careerStore.fileResult` has the same call sites as before (grep-asserted in a test).
4. The mat chunk is not requested until Take over.

**Tests to add** (in `tests/ladder/` and `tests/mat/`, run under `npm test`)
- **Board stays mounted.** Render `RunView` with `chain.running` true, in Watch with a reel, in Watch between steps, and in Brief:
  - `.ladder-map` is present;
  - `.field-map-fold` is not collapsed;
  - `.field-board` has `is-chain-split`.
  - Source check: the ladder.css rule `:has(.field-stage > .chain-ticker) … display: none` is gone.
- **Every bout files once.**
  - Drive the hook with a fake `careerStore.fileResult` through a seeded floor in Watch (reel closes by `onClose`) and in Brief.
  - Assert one `fileResult(…, "auto-continue")` per fight entry in `orderLog`.
  - Assert `reelDone` called twice files once.
  - Assert an unmount mid-reel files nothing, and the remount's re-run step produces the identical bout (`played.reel.beats`, `won`, `hpAfter`) and files it once. The non-modal reel makes leaving mid-bout reachable, so this test matters.
- **Outcomes unchanged against seeded runs.** For 3 fixed seeds × (Watch, Brief), the final run (`stop`, `hp`, `status`, `orderLog` text, won and merit) equals the output of a headless `chainStep` / `fileStep` loop with no UI. Snapshot it against the values on origin/main.
- **`BoutReelDialog` host parity.**
  - Modal default: still `showModal`. Escape skips, then closes. The finish button takes focus.
  - Inline:
    - no `showModal`;
    - Escape on the section skips mid-bout, closes when finished, and does nothing on a break;
    - the finish button does not steal focus from a control outside the reel;
    - `closeAfterMs` still fires `onClose` once.
  - The existing Story, Replay and Review reel tests stay green unchanged.
- **Focus and Escape on the split.**
  - Chain start focuses the sr-only `h2`.
  - Reel close with focus inside goes to the control group.
  - Halt focuses `stopHeading`.
  - With the Log drawer open, Escape closes it and returns focus to Log.
  - Between bouts, Escape does nothing and never stops the chain.
- **Reduced motion.** With `matchMedia('(prefers-reduced-motion: reduce)')`:
  - no `behavior: "smooth"` calls;
  - the token-hop animation is not started;
  - the reel has `.is-still`;
  - stamps and the live ring carry their static classes (no `animation-name` in computed style).
- **Stamps.** `chainStamps` unit tests cover paid, unpaid, lost, grudge (no stamp), spare-used, and a floor change (old stamps dropped).
- **Layout stability, in the capture script.** Extend `ladder-auto-scripts/capture.mjs`: at 360, 390, 412, 844x390, 768x1024 and 1440x900, record the bounding boxes of the six control slots and of `.ladder-map`. This covers:
  - the first between step;
  - mid-bout;
  - the next between step;
  - after a floor change;
  - on a half floor.

  Assert ≤1px movement of the control boxes, a map height > 0, and the map inside the viewport.

**Verification before handoff**
- `npm run build`, which includes `check-bundle-budget` and the layer-order check.
- `npm test`.
- Report the ladder chunk delta (target ≤ +3 KB gzip) and confirm the mat chunk is unchanged.
- Check for accidental green, dead selectors and theme drift in both themes.

## 8. Shots required

Save to `…/scratchpad/ladder-auto/after/`, named `{size}-{light|dark}-NN-*.png`.

**Sizes:** 360x800, 390x844, 412x915, 844x390, 768x1024 and 1440x900, each in light and dark.

**States per size:**
- 01: board before auto (the "before" baseline; reuse `current/` where it exists);
- 02: mid-bout, Watch;
- 03: between bouts, next stop a fight (matchup card);
- 04: between bouts at a non-bout stop (slip);
- 05: after a bout files (stamp and tally visible);
- 06: a half-floor / fork step;
- 07: halted, with the stop card and board;
- 08: Brief view running.

**Extras:**
- 360x640, short portrait: states 02 and 04, light and dark;
- one reduced-motion pass at 390: states 02 and 05, light and dark.

**Before / after pairs:** put today's `current/` shots next to the new ones for 02, 03, 04 and 06 at 390 and 1440 in a contact sheet (`after/compare-*.png`).

Each shot records `.ladder-map` and control boxes, `scrollY` and the focused element in `after-measures.json`.

## 9. Out of scope (follow-ups, owner calls)

- **Highlights reel** (Cutaway's 5-beat cut) and any change to `STEP_MS` or `closeAfterMs`.
- **Pause state;** expanding the reel to the old modal from the split; `useReelTape` extraction.
- **Hiding the shell tab bar** on landscape phones while split. This changes the shell and needs owner sign-off.
- **Green HP bars.** The reel plates and status strip use `--pf-health-high` (green) against the guard-only rule. They are more visible now. This needs a separate token decision; do not change it here.
- **Delta chips** (HP, Petty Cash, item, die) on the stop slip; a forecast "+N Merit" on the reel.
- **Counting watched chain bouts** toward commendation (`watchedShare`).
- **Run-over layout on phones** (`.field-page--ended .ladder-map{display:none}`).
- **The hand-started auto-battle reel** (`BoutReel` / `useAutoBattle`). It stays modal.

## 10. One PR, or two

This is buildable as **one PR** (about 400 to 600 changed lines, mostly CSS and one new file). If review wants a smaller first step, split it at the shared component:
- **PR A:** the `BoutReelDialog` `host="inline"` prop, the `onEscape` refactor, the selector scoping and the parity tests. There is no visible change, because nothing uses `inline` yet.
- **PR B:** the Ladder split, stamps, `FieldVersus` extraction, CSS deletion, the ladder tests and the shots.
