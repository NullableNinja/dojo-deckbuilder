# Auto battle in a floating bout-reel pop-up: plan

Status: **built** (Dec 11, branch `auto-reel`; see §10 for what changed while building). Builds on decision 249 (Auto battle and Take over on the real mat,
`docs/auto-battle-plan.md`), decision 247 (every save through `app/platform/save-store.ts`, listed in `app/platform/save-manifest.ts`)
and decision 250 (the Leave sheet, "Your match is waiting" on Home, HP words). The owner's request (Dec 11): *"I REALLY
like that pop-up dialogue that you have for corporate ladder, and i'd love to see auto battle go out of the battle
screen and open that up so that you can continue on with your other stuff and be able to resume right from that pop-up
display."*

Scope: only the auto-battle pop-up. Story Mode, platform progression, card faces, the Collection, Combos, the tutorial
and the Forge belong to other teams; this plan touches none of their files (`app/story-*`, `app/card-forge*`,
`app/collection*`, `content/editions`). Engine rules, card data and the bots do not change.

---

## 1. What you will see (for the owner)

### Today

When you hand a match to Auto and leave the mat ("Hand it to Auto and go" in the Leave sheet, the browser's Back
button, or tapping another page while Auto has your seat), the bout is finished **instantly**, filed, and a card waits
for you: "Your fighter finished the bout."

### After this change

The bout does **not** finish instantly. It keeps playing, at the speed you chose, inside the same kind of pop-up the
Corporate Ladder uses for its auto-battles: your fighter and the opponent facing each other on a little paper stage,
their HP bars, and a line under them telling what just happened ("Mira lands Iron Palm for 4."). The pop-up floats
above every page, so you can go to the Card Library, open packs, read the rules or look at Personnel while the bout
plays.

**On a phone, the pop-up open** (it opens like this when you leave the mat):

```
┌────────────────────────────────────────┐
│ DOJO DECKBUILDER       ⌕  ✦Play  (◉) ☰ │  the site header, as always
├────────────────────────────────────────┤
│                                        │
│   (the page you went to: Home, the     │
│    Card Library, your Collection…      │
│    it scrolls and works as usual)      │
│                                        │
│ ┌────────────────────────────────────┐ │
│ │ AUTO · BALANCED · QUICK DUEL  [ – ]│ │  [ – ] = make it small
│ │ Mira vs Gus             ROUND 3    │ │
│ │ ┌───────────────┐┌───────────────┐ │ │
│ │ │Mira   14/20   ││   9/20     Gus│ │ │  HP bars, with Steady /
│ │ │▓▓▓▓▓▓▓▓▓▓░░░░ ││ ▓▓▓▓▓▓░░░░░░░ │ │ │  Hurt / Critical words
│ │ │   (Mira) ─▶   ││  ◀─ (Gus)     │ │ │  the fighters face each other
│ │ │               ││     −4        │ │ │
│ │ └───────────────┘└───────────────┘ │ │
│ │ Mira lands Iron Palm for 4.        │ │  what just happened
│ │ [1×][2×][4×]      [Skip to result] │ │
│ │ [   Take over   ] [Watch on the mat]│ │
│ └────────────────────────────────────┘ │
├────────────────────────────────────────┤
│  Home    Run    Cards    Forge         │  the bottom bar, never covered
└────────────────────────────────────────┘
```

**Made small** (tap [ – ], or press Escape): it shrinks to a chip that sits just above the bottom bar, at the right.
The page makes room for it, so it never sits on top of the bottom bar or a page's main button.

```
│   … the page you are reading …         │
│   [ Open a pack ]  ← a page's main     │
│                      button stays clear │
│                    ┌──────────────────┐ │
│                    │(M)(G) AUTO · RD 3│ │  both fighters' faces
│                    │ 14 ▓▓▓▓  ▓▓░  9 ▴│ │  HP, and ▴ to open it again
│                    └──────────────────┘ │
├────────────────────────────────────────┤
│  Home    Run    Cards    Forge         │
└────────────────────────────────────────┘
```

Tap the chip and the pop-up opens again where the bout has got to.

**From the pop-up you can:**

- **Take over.** You are back on the real mat at exactly that point, with the seat yours: the same hand, the same HP,
  the same moment of the turn. Nothing restarts.
- **Watch on the mat.** You are back on the real mat with Auto still playing, as if you had never left.
- **1× · 2× · 4×** and **Skip to result**, as on the mat. The speed you pick is shared with the mat.

**When the bout ends** the pop-up shows the result, the same way the "Your fighter finished the bout" card does today:

```
│ ┌────────────────────────────────────┐ │
│ │ AUTO · BOUT OVER              [ – ]│ │
│ │ Your fighter finished the bout.    │ │
│ │ ┌──────┐ Round 7 · HP 6/20         │ │
│ │ │ WON  │ Paid 96 Merit             │ │
│ │ └──────┘ Split: Auto played 6 of 8 │ │
│ │          turns: 81% of Merit       │ │
│ │ [See the result]  [Watch it back]  │ │
│ │                          [ Done ]  │ │
│ └────────────────────────────────────┘ │
```

It is filed once, at the moment the bout ends: Merit, the Daily Bout score, a Corporate Ladder or Story Mode result, as
today. **Watch it back** replays the whole bout in the same pop-up. **Done** puts it away.

**One bout at a time.** While a bout plays in the pop-up, starting another match (Quick Duel, the Daily Bout, a Job
Board contract, a Story Mode bout, anything that opens the mat) first asks:

```
┌────────────────────────────────────────┐
│ ONE BOUT AT A TIME                     │
│ Your fighter is still in a bout.       │
│ Mira vs Gus · Auto · Round 5           │
│ [ Finish it now ]  Auto plays the rest │
│                    at once and files   │
│                    it, then your new   │
│                    match starts.       │
│ [ Take it over ]   Back to that bout   │
│                    on the mat.         │
│ [ Back ]                               │
└────────────────────────────────────────┘
```

**Switching apps or closing the game** works as it does today: if the page is hidden for 3 seconds or more, or the
game is closed, Auto finishes the bout at once and files it; when you come back, the pop-up is waiting with the result.
A quick glance at a notification (under 3 seconds) does not count.

**Tablet and desktop.** The pop-up floats in the bottom-right corner (notifications stay bottom-left), about 400 pixels
wide, and shrinks to a chip in the same corner. Everything else is the same.

**What does not change.** Auto, its five styles, Take over on the mat, the Merit split, the Leave sheet's other choices
("Keep it for later", "Abandon this match"), the Corporate Ladder's own one-tap auto-battle and its reel, and the
Quarterly Review.

---

## 2. What exists today (the map)

- **The seat controllers** (`engine/seat-control.mjs`, `app/mat/engine-session.ts`): each owned seat is played by a person
  or by an Auto style; `stepBots({ pace: "decision" })` makes one Auto decision or one computer step and stops at each
  visible beat; `runToEnd()` plays on at once; `allOnAuto()`, `turnSplit()`, `save()` / `restore()` with the control
  log. A policy never advances the RNG, so a match is setup + decisions, wherever it is played.
- **The mat's Auto** (`app/mat/auto-battle-controls.ts`, `app/mat/auto-battle-ui.tsx`): `useAutoSeat` paces Auto with
  `autoWait` (900 ms an Auto decision, 650 ms an opponent step, divided by 1× / 2× / 4×, never shorter than the beat on
  screen plus its gap), the AUTO button, the style sheet, the Take over bar, `LeaveMatSheet`, and the `AwayClock`
  (3-second grace) on `visibilitychange`.
- **The mat's host** (`QuickDuelMat` in `app/mat/match-table.tsx`) owns the `EngineSession` in React state and writes
  its save to `ddb-engine-duel` after every move. On "Hand it to Auto and go", and on unmount with Auto holding the seat,
  `handOffIfOnAuto` marks the save `unattended` and calls `finishSavedDuel` (`app/mat/auto-runner.ts`): the bout is played
  to its end at once and filed; the card's record goes to `auto-finished-v1` (`app/mat/auto-finished.ts`).
- **Filing** (`app/result/match-filing.ts`): `fileFinishedMatch(session)`, idempotent by result id (`matchId:decisions`) in
  memory and in `filed-matches-v1`.
- **The shell** (`app/shell/companion-app.tsx`): `AutoFinishedLane` (`app/mat/auto-finished-card.tsx`) sits under the header on
  every page except Play, finishes a save left to Auto at boot (loading the runner only then), and shows the card. The
  page itself is the keyed `view-stage`; the header, the lane, the thumb bar and the toast stack live outside it and
  survive every route change.
- **Play** (`app/play/play-setup.tsx`) opens the mat with `"resume"` whenever `ddb-engine-duel` exists, or with a queued launch
  (`app/play/launch-queue.ts`) or Play's own setup. Home's "Your match is waiting" (`app/mat/saved-match.ts`) reads the same save
  and already skips one marked `unattended`.
- **The pop-up the owner likes** (`app/mat/bout-reel-dialog.tsx`, `app/mat/bout-reel.ts`): a modal `<dialog>` that plays beats
  built from a **finished** bout (strikes, promotions, the finish; each with both fighters' HP), with poses from
  `app/mat/fighter-sprites.ts`, damage pops, a caption, 2× speed and Skip, Paper Foley, reduced motion. The Corporate Ladder
  (`app/ladder/ladder-page.tsx` `autoBattle`) plays the whole bout first, then opens the reel; Instant Replay and "Watch it
  back" build the same beats from a save (`app/replay/replay-reel.ts`, `app/mat/auto-reel.tsx`).

The gap: the reel only replays a finished bout, and the live session lives and dies with the mat.

---

## 3. The design

### 3.1 One live bout, held by the shell

A new framework-free module, **`app/mat/live-bout.ts`**, holds **the** live bout outside React: the same `EngineSession`
object the mat was playing, its Auto style, the speed, whether the pop-up is open or small, the reel so far, and the
filing once it ends. React reads it with `useSyncExternalStore` (`subscribe` / `snapshot`). There is at most one.

States: `idle` → `playing` → `finished` → `idle` (Done). `playing` can also go back to `idle` by **Take over** or
**Watch on the mat**, which hand the session back to the mat.

```ts
adoptLiveBout(session, { origin: "leave" | "back" | "boot" }): boolean   // false: not all on Auto, over, or one already live
releaseLiveBout(mode: "take-over" | "watch"): EngineSession | null       // stops pacing, hands the same object back
claimLiveBout(): EngineSession | null                                    // the mat takes what was released (once)
liveBout.skip() / setSpeed(speed) / minimise() / expand() / dismiss()
```

**How the session moves from the mat to the shell without restarting.** `QuickDuelMat` already keeps the session in a
ref (`live`). Where it calls `handOffIfOnAuto` today (the Leave sheet's hand-off, and its unmount check that waits a
tick so a development remount is not a leave), it calls `adoptLiveBout(live.current, …)` instead. The object is not
copied, saved and restored: the shell simply starts pacing the object the mat stopped pacing (the mat's timers are
cleared by its unmount). The decision count, the control log, the RNG state and any open window are exactly where they
were. If `adoptLiveBout` refuses (another bout is already live, which §3.6 prevents, or storage is blocked in a way that
matters), the mat falls back to today's `finishSavedDuel`, so a bout is never lost.

**And back again.** `releaseLiveBout` stops the pacer, writes the save (not `unattended`, not `reel`), keeps the object
in a one-shot slot, and navigates to Play. Play opens the mat with `"resume"` as it does today (the save exists);
`openingSession` in `QuickDuelMat` first calls `claimLiveBout()` and, when the claimed session's save matches the stored
one (same match id and decision count), uses that object as is; otherwise (a reload in between) it restores from the
save as today. Both give the same game; the first skips a replay. The mat's `useAutoSeat` already reads its starting
state from the session (Auto style, control log for the fight log's notes), so it picks up mid-bout with no new props.

### 3.2 The reel is a view of the live session

No second simulation. The pacer calls the same `stepPaced(session)` the mat calls (`stepBots({ pace: "decision" })`),
and after each step reads what happened from the session itself:

- the new events (`game.events.slice(before)`) and both fighters' HP after the step (one snapshot per step: a step
  stops at each visible beat, so it holds at most one strike or promotion);
- **`liveBeats(events, snapshot, start)`** in a new pure module **`app/mat/live-reel.ts`** turns them into `ReelBeat`s with
  the existing `reelBeats({ …, ongoing: true })` (dropping its trailing `break`), so a strike in the pop-up looks exactly
  like a strike in the Ladder's reel;
- a step with no strike (a purchase in Ascend, a Kata, a Defense, a Combo learned) gets a caption from the mat's own
  fight log (`fightLogEntries(game, -1)` from `app/mat/mat-view.ts`, so every fighter is named in the third person: "Gus
  buys Iron Palm at the Market."). A step with nothing to tell keeps the previous caption.

When the match ends, the last beat is the reel's `finish` beat (winner and reason from the game). Because the reel only
reads the session, the bout in the pop-up is the bout the mat would have played, decision for decision.

**Two seats or more.** One-on-one and Tag Team (two sides) show each side's current fighter on the stage; a tag swaps
the standee. With more than two seats (Free-for-All, Boss Blitz) the stage shows your fighter facing whoever you last
traded blows with, and a single line of the other fighters' HP sits under the stage. The choice is made from the number
of seats and the latest exchange in the event log, never from a card or fighter ID.

### 3.3 Pace and speed

The pop-up keeps the mat's pace, so a bout lasts as long wherever it is watched:

```
wait after a step = max( autoWait({ speed, beatLeft: 0, gap: BEAT_GAP_MS, autoToAct }),   // the mat's floor
                         beatMs(beat) / speed )                                          // the strike on screen
```

`beatMs` is the reel's own `BEAT_MS` (a strike 1050 ms at 1×, a promotion 900 ms), moved out of
`app/mat/bout-reel-dialog.tsx` into `app/mat/bout-reel.ts` so the dialog and the pacer share one table. The speed is the mat's
`auto-speed` setting (`readAutoSpeed` / `writeAutoSpeed`), so 4× on the mat is 4× in the pop-up and back. The reel's
strike animation is scaled by the same speed (the dialog's `is-fast` becomes a `--reel-speed` custom property).
**Skip to result** calls `skipToResult(session)` (= `runToEnd()`), then shows the finish beat.

The pacer is a small class with an injected clock (`schedule(fn, ms)`, `cancel`), so Node tests drive it without
timers. It waits while a step is not Auto's or the computer's to make (a person never acts in the pop-up: adoption
requires `allOnAuto()`).

### 3.4 Take over and Watch on the mat

- **Take over:** `releaseLiveBout("take-over")` sets the owned seat to a person (`takeSeatBack`, which only appends to
  the control log; no RNG), then hands the session back (§3.1). On the mat, focus goes to what needs you
  (`focusWhatNeedsYou`), and the mat's live region says "You have the seat." The pop-up's Take over is always "from
  here"; starting the bout over stays on the mat's own Take over choice.
- **Watch on the mat:** `releaseLiveBout("watch")` hands it back still on Auto; the mat's Take over bar has focus.
- Either way, the strike that was animating in the pop-up is not replayed: the mat's arena shows the position after it.
  The mat's fight log carries the whole bout, Auto's plays marked, so nothing is missed.

### 3.5 Open and small

- **Open** (the expanded pop-up) is the default when a bout moves to the shell: leaving the mat should visibly "open
  that up", as asked.
- **Small** (the chip): `[ – ]` or Escape. The chip shows both fighters' faces (the portrait pose from
  `resolveSprite`), both HP bars and "Auto · Round 3"; tapping it opens the pop-up again. The choice is remembered for
  this visit only (`visitStorage`, try/catch).
- **Staying out of the way.** While the chip or the pop-up is shown, the shell sets `--pf-dock-space` on `:root` (the
  chip's height plus a gap, or the pop-up's height on phones). Three existing rules add it: `.site-frame`'s bottom
  padding (so the end of every page can be scrolled clear of it), `.pf-pinned-cta`'s `bottom` (so a page's main button
  rides above it), and the toast stack's `bottom` on phones. One token, no per-page overrides. On Play's mat there is no
  pop-up (the bout is on the mat), so the mat's own layout is untouched.
- **Modals win.** A modal dialog (a pack opening, the Ladder's own reel, search) opens in the browser's top layer above
  the pop-up and makes it inert, as it does the page; the bout keeps playing underneath. The pop-up never opens itself
  over a modal.

### 3.6 One bout at a time

- `adoptLiveBout` refuses a second bout.
- **Starting another match while one is live:** `QuickDuelMat` receives every match that writes the duel slot (Play's
  setup, every queued launch, a rematch). When it is given a new start (not `"resume"`) and a bout is live, it shows
  the **One bout at a time** sheet before it builds its session: **Finish it now** (`liveBout.skip()`, which files it;
  then the new match starts and the pop-up keeps its result face), **Take it over** (the new launch is dropped, the
  live bout is claimed as in §3.4), or **Back** (the new launch is dropped, the pop-up stays). Kata Problems and friend
  matches, which have their own mats in `app/play/play-setup.tsx`, get the same sheet through one wrapper component placed
  around their two mat elements (presentation only: no rules or contracts in `playtest.tsx` change).
- **Play while a bout is live** opens Play's setup, not the mat: Play's opening check (`"resume"` when a duel save
  exists) skips a save marked `reel` (one helper, `duelSaveToResume()`, in `app/mat/saved-match.ts`). Home's "Your match is
  waiting" skips it too, as it already skips an `unattended` one. The Daily Bout page's "a game is in progress" check
  (`app/today/daily-bout-ui.tsx`) uses the same helper.
- The Corporate Ladder's one-tap auto-battle and the Quarterly Review never touch the duel slot and are not "another
  match" here; their reel is modal and simply sits above the pop-up.

### 3.7 Finish and filing, once

- When the pacer's step ends the match, the shell calls `fileFinishedMatch(session, browserDeps())`, the same call the
  runner makes today, then clears the duel save and keeps the finished record (`keepFinishedAway`, `auto-finished-v1`)
  so the result survives a reload until **Done**. The pop-up turns to its result face (the facts from `finishedFacts`,
  the split from `payrollSplitWords`), and fires `AUTO_FINISHED_EVENT`, which pages that show filed results (the Daily
  Bout board, the Ladder) can listen to.
- Filing stays idempotent by result id, so the mat, the pop-up, a hidden-tab timer and a boot finish can all try and the
  bout is still filed once. A test pins it (§5).
- **The finished card moves into the pop-up.** `AutoFinishedLane` becomes the pop-up's result face: the same
  `AutoFinishedCard` content (`placement: "reel"`), opened from `auto-finished-v1` on any page but Play. One place shows
  a bout Auto finished, whether it finished in the pop-up, in a hidden tab or at boot. On the mat, the card over the
  arena is unchanged.
- **Watch it back** plays `buildReel(saved)` (`app/replay/replay-reel.ts`, with banter and calls) on the pop-up's own stage
  instead of opening a second, modal dialog.

### 3.8 Hidden tab, closed app, reload

The pop-up keeps today's rules (decision 249) through the same `AwayClock`:

- **Hidden** (another app, another tab, the screen locked): the save is marked `unattended` at once. Back within
  3 seconds: unmarked, the bout carries on. Hidden 3 seconds or more: `runToEnd()` and filing at once (a hidden desktop
  tab's throttled 3-second timer does it without waiting to be shown); on return the pop-up shows the result.
- **Closed or reloaded:** the save on disk is `unattended` (the hide that precedes unloading marked it), so the shell's
  boot finish (today's `finishSavedDuel`) files it, and the pop-up opens on its result face.
- **A save marked `reel` but not `unattended`** (the mark failed, a crash): at boot the shell restores it and adopts it
  into the pop-up (`origin: "boot"`), still on Auto, and play goes on. A restore that fails is left for Play to resume
  as today.
- **Two tabs** can each pick up the same save, as with the mat today. Both play the same deterministic bout and filing is
  idempotent, so nothing is paid twice; a cross-tab lock is out of scope.

The save gains one optional flag, written by the shell while it holds the bout: `SavedSession.reel?: true` (type only in
`app/mat/engine-session.ts`; the engine never reads it, like `unattended`). It lives in the existing `ddb-engine-duel`
record, so `app/platform/save-manifest.ts` needs no new name; the visit-only "small or open" choice is a new `visit` record,
`live-bout-view`, added to the manifest (decision 247).

### 3.9 Accessibility

- **Region.** The pop-up is a non-modal dialog: `<section role="dialog" aria-modal="false" aria-labelledby>` (heading
  "Mira vs Gus, Auto"). The page behind stays usable; nothing is trapped. It is placed in the DOM right after the
  header, so it is reachable early in the tab order.
- **Focus.** When a bout moves to the pop-up from the mat, focus moves to the pop-up's heading (`tabindex="-1"`). Escape
  anywhere inside it makes it small, and focus goes to the chip. Opening the chip moves focus to the heading. Done moves
  focus to the page's main heading. Take over and Watch on the mat hand focus to the mat (§3.4). Focus is never moved
  while the player is typing or reading elsewhere: a bout ending while the pop-up is small does not grab focus.
- **The chip** is one button: "Auto bout, round 3: Mira 14 of 20 HP, Steady; Gus 9 of 20 HP, Hurt. Open",
  `aria-expanded="false"`, `aria-controls` the pop-up.
- **Announcements** (one polite live region, `role="status"`), key moments only, never every action: the bout moving
  to the pop-up ("Auto is playing your bout in the pop-up, Balanced style. Press Escape to make it small."), each new
  round with both HP, a Belt promotion, a fighter falling to Critical (once per fighter), the speed changing, and the
  result ("Won in round 7. 96 Merit filed."). The caption itself is not a live region in the pop-up (unlike the modal
  reel), so a screen reader is not flooded. `liveAnnouncements` in `app/mat/live-reel.ts` makes the list, and a test counts
  them over whole bouts (at most rounds + promotions + 4).
- **Targets.** Every control at least 44 × 44 px: minimise, the chip, the speed buttons, Skip, Take over, Watch on the
  mat, See the result, Watch it back, Done.
- **Reduced motion.** No lunges, shakes or floating pops (the stage's `is-still`), the chip and the pop-up appear
  without sliding, HP bars change without a transition. Pace, speed and Skip still work.
- **Sound** follows the player's Paper Foley settings and is quieter in the pop-up than in the modal reel (the player is
  doing something else). **Haptics:** a short guarded buzz only when the bout ends, never the only signal.
- **Themes.** New colours are tokens in `app/ui/globals.css` with light and dark values designed together: the chip's
  paper, the ink-blue AUTO tape, the dock shadow. Take over is ember, the speed and Skip are ghost paper, the result
  stamp is ink and brass. Never green (guard semantics only); the HP bars reuse the reel's existing health tokens and
  carry their word.

### 3.10 Where things live (phone first)

- **Phone (≤ 860 px, where the thumb bar shows):** the pop-up floats 12 px from each side, its bottom 8 px above the
  thumb bar, `max-height: min(64dvh, 520px)`; the stage is compact (standees `clamp(104px, 28vw, 150px)` tall), the
  header row holds the eyebrow, the title, the round and `[ – ]`. The chip sits at the right, 8 px above the thumb bar,
  48 px tall, at most 240 px wide. At 360 × 780 the speed row and Skip share a line; Take over and Watch on the mat each
  take half a line.
- **Tablet and desktop:** the pop-up floats bottom-right, `width: min(400px, 100vw - 32px)`, the chip in the same
  corner; the toast stack stays bottom-left.
- Landscape phones use the thumb bar's own breakpoint, so the pop-up never covers it.

---

## 4. Files to touch

New:

| File | What |
|---|---|
| `app/mat/live-bout.ts` | The one live bout: adopt, release, claim, the pacer (injected clock), skip, speed, small / open, finish and file, the save's `reel` flag, the away clock; `subscribe` / `snapshot`. Framework-free. |
| `app/mat/live-reel.ts` | Pure: beats for a step (`liveBeats`), the caption for a step without a strike, the chip's words, the key-moment announcements, the "stage pair" for crowds. |
| `app/mat/bout-reel-stage.tsx` | The stage, pulled out of `app/mat/bout-reel-dialog.tsx`: both fighters, poses, HP, pops, calls, caption. Used by the modal reel (unchanged on screen) and the pop-up. |
| `app/mat/live-bout-dock.tsx` | The pop-up, the chip, the result face and the One bout at a time sheet. Lazy-loaded by the shell only when a bout is live or a result waits. |
| `app/mat/live-bout.css` | Its layout, tokens only; reduced-motion rules. |

Changed:

| File | Change |
|---|---|
| `app/mat/match-table.tsx` | `QuickDuelMat`: hand-off and unmount adopt into the shell instead of finishing; `openingSession` claims a released bout; the One bout at a time sheet before a new start while a bout is live. |
| `app/mat/bout-reel-dialog.tsx`, `app/mat/bout-reel.ts` | Use `BoutReelStage`; `BEAT_MS` moves to `bout-reel.ts`; speed as a custom property. No visible change. |
| `app/mat/auto-finished-card.tsx` | `AutoFinishedLane` becomes the pop-up's result face (shared `AutoFinishedCard`, `placement: "reel"`). |
| `app/shell/companion-app.tsx` | Mount the dock once, outside the keyed view stage; boot adoption of a `reel` save. |
| `app/mat/auto-battle-controls.ts` | `AUTO_WORDS` for the pop-up (Take over, Watch on the mat, One bout at a time…). |
| `app/mat/auto-runner.ts`, `app/mat/auto-finished.ts` | `adoptableSave()` (a `reel` save not `unattended`); the finish path shared with the pop-up. |
| `app/mat/engine-session.ts` | `SavedSession.reel?: true` (type only). |
| `app/mat/saved-match.ts` | `duelSaveToResume()`: Play and Home skip a save playing in the pop-up. |
| `app/play/play-setup.tsx` | Two presentation-only lines: Play's opening check uses `duelSaveToResume()`, and the gate wrapper around the Kata and friend mats. No rules, engine calls or contracts change. |
| `app/today/daily-bout-ui.tsx` | Its "game in progress" check uses `duelSaveToResume()`. |
| `app/ui/globals.css` | `--pf-dock-space` in `.site-frame`, `.pf-pinned-cta` and the phone toast stack; the dock tokens, light and dark. |
| `app/platform/save-manifest.ts` | `live-bout-view` (visit). |
| `docs/auto-battle-plan.md` | A pointer from §3.7 to this plan. |

Not touched: `engine/` (no rule, bot or session-contract change), card data, `app/story-*`, `app/card-forge*`,
`app/ladder/ladder-page.tsx` (the Ladder keeps its own reel).

---

## 5. Tests

- **`tests/mat/live-bout.test.mjs`** (Node, fake clock):
  - *Determinism:* a seeded match handed to Auto at decision *k* and adopted by the shell, paced with speed changes,
    small / open toggles and a hidden-under-3-s blip, ends with the same decisions, events and RNG state as a restored
    copy run with `runToEnd()`; the same with Skip at a random step.
  - *No restart:* `releaseLiveBout` returns the very object adopted; `claimLiveBout` gives it once; the decision count
    and control log are unchanged by the trip; Take over appends exactly one control entry.
  - *Filing once:* a bout finished in the pop-up is filed once even when a hidden-tab finish, a boot
    `finishSavedDuel` and a second `finish` all run; the save is cleared and `auto-finished-v1` written.
  - *One at a time:* a second `adoptLiveBout` is refused; "Finish it now" files the live bout before the new start.
  - *Reload:* a `reel` save that is `unattended` is finished at boot; one that is not is adopted again on Auto.
  - *Pace:* the wait after a strike is `max(floor, BEAT_MS / speed)`; after a non-visible step, the mat's floor.
- **`tests/mat/live-reel.test.mjs`:** beats per step match `reelBeats` of the whole bout (the same strikes, the same HP);
  captions name fighters in the third person; announcements stay within rounds + promotions + 4 per bout; the crowd
  stage pair comes from seats and exchanges, never IDs (a check over the source, as the engine tests do).
- **`tests/saved-match.test.mjs`** (or `platform-ux`): Home and Play skip a `reel` save.
- **Existing tests must not move:** `replay-reel`, `auto-runner`, `auto-mat`, `auto-battle-controls`, `seat-control`,
  the 200-game fingerprint and the Ladder digest. All new test files join `npm test`.
- `npm test` and `npm run build` before every commit.

## 6. Browser checks

`npx vite build`, `npx vite preview --port <free 4790-4799> --strictPort` in the background, Playwright; screenshots
under the workflow scratchpad's `reel-shots/<step>/`; the server stopped and `dist` deleted afterwards.

At **390 × 844, 360 × 780, 430 × 932, 820 × 1180 and 1360 × 900**, in **light and dark**:

1. Hand a Quick Duel to Auto from the Leave sheet: the page changes, the pop-up opens on it with focus on its heading,
   the bout plays on (the decision count rises), no horizontal overflow.
2. Escape and `[ – ]` make it small: the chip's box does not intersect the thumb bar, any `.pf-pinned-cta` or the
   page's main button (bounding boxes), the end of a long page (Card Library, Collection) scrolls clear of it; the chip
   opens it again with focus on the heading.
3. Browser Back from the mat with Auto on: the same as step 1.
4. Speed 1× / 2× / 4× and Skip; the result face, its Merit and split; Done; Watch it back on the pop-up's stage.
5. Take over from the pop-up: the mat at the same decision count and HP, the seat a person's, focus on what needs you.
   Watch on the mat: Auto still playing, the Take over bar focused.
6. One bout at a time: start a Daily Bout and a Quick Duel while a bout is live; each of the three choices.
7. Hidden tab: `visibilitychange` with a stubbed `document.visibilityState`, under and over 3 s; a reload while the
   pop-up plays (the result waits).
8. Reduced motion (`emulateMedia({ reducedMotion: "reduce" })`): no transforms on the stage; the live region's messages
   over a whole bout are the key moments only.
9. Every control in the pop-up and the chip at least 44 × 44 px; Tab order reaches the pop-up after the header.
10. Checks from AGENTS.md: no green on the dock, no theme drift, no dead selectors, search, navigation, modals, toasts
    and the live field test unaffected.

## 7. Build steps

Each ends with `npm test` and `npm run build` green and a commit.

1. **The stage and the live reel.** `app/mat/bout-reel-stage.tsx` out of the dialog (the Ladder's and Instant Replay's reels
   unchanged, checked in the browser), `BEAT_MS` shared, `app/mat/live-reel.ts` with its tests.
2. **The live bout store.** `app/mat/live-bout.ts` with the pacer, adopt / release / claim, finish and file, the `reel`
   flag, the away clock; its tests. No UI.
3. **The pop-up and the chip.** `app/mat/live-bout-dock.tsx`, `app/mat/live-bout.css`, tokens, `--pf-dock-space`; mounted by the
   shell; the result face replaces the lane.
4. **The mat's side.** Adopt on hand-off and on leaving; claim on Take over and Watch on the mat; the One bout at a time
   sheet; Play, Home and the Daily Bout skip a `reel` save.
5. **Browser checks** (§6) and fixes; the owner-decision paragraph.

---

## 8. Decisions taken in this plan (proposed for the record)

- A bout handed to Auto and left keeps playing in a floating pop-up over every page, at the chosen pace; it no longer
  finishes instantly. Hidden 3 s or more, or closed, it still finishes at once (decision 249).
- The pop-up opens expanded when a bout moves into it; Escape or `[ – ]` makes it a chip above the bottom bar.
- Take over from the pop-up is always "from here". Watch on the mat keeps Auto playing.
- The pop-up keeps the mat's pace; the speed setting is shared between them.
- One bout at a time: starting another match asks Finish it now / Take it over / Back. Play's setup stays open while a
  bout plays in the pop-up.
- "Your fighter finished the bout" shows in the pop-up on every page but the mat; the header lane goes.
- The Corporate Ladder's one-tap auto-battle and the Quarterly Review are unchanged.

## 9. Questions for the owner

1. **Reload.** Today a reload or a closed tab with Auto playing finishes the bout at once. Keep that for the pop-up (the
   default), or should a reload pick the pop-up up where it was?
2. **Where "Hand it to Auto and go" takes you.** Default: the mode's home when it has one (the Story Mode board, the
   Corporate Ladder), else Home. Or always Home?
3. **Open or small.** Default: the pop-up opens expanded when you leave the mat. Would you rather it start as the chip?
4. **Crowds.** For Free-for-All and Boss Blitz the stage shows your fighter against whoever you last traded blows with,
   plus a line of the others' HP. Good enough, or should those matches keep finishing instantly?

---

## 10. As built (Dec 11)

Everything in §3 is on the branch, with these differences, each the simpler of two ways to the same result:

- **Watch it back** opens the Ladder's own modal reel (`AutoReelLayer`, with banter and the announcers' calls), as the
  finished card always did, instead of replaying on the pop-up's small stage. It is the dialog the owner asked for by
  name, so the result face sends you to it.
- **The stage's words and poses** (`posesFor`, `captionFor`) moved into `app/mat/bout-reel.ts`, which is pure, so Node tests
  read them; `app/mat/bout-reel-stage.tsx` holds one side of the stage (`ReelSide`), used by the modal reel and the pop-up.
  The modal reel looks exactly as before. The HP words (Steady, Hurt, Critical) moved from `app/mat/mat-parts.tsx` to
  `app/ui/hp-words.ts` for the same reason; the mat re-exports them.
- **The shell loads the pop-up lazily** through `app/mat/live-bout-mount.tsx`, which reads only the duel save and the waiting
  result (no engine). The engine-backed pop-up (`app/mat/live-bout-dock.tsx`) loads when a bout moves in
  (`LIVE_BOUT_EVENT`), when a save it was playing survives a reload, when a save left to Auto waits off Play, or when a
  result waits.
- **Any engine mat on screen hides the pop-up** (`liveBout().matShown`, counted by `QuickDuelTable`), not only Play's
  Quick Duel mat: Kata Problems and friend matches too. The bout cannot be playing then anyway, because of One bout at a
  time.
- **One bout at a time** is `OneBoutGate` (`app/mat/live-bout-gate.tsx`): the Quick Duel mat wraps itself in it, and Play
  wraps the Kata and friend mats in it (two presentation-only lines in `app/play/play-setup.tsx`).
- **"Hand it to Auto and go"** goes to the mode's home when it has one (the Story Mode board, the Ladder), else Home
  (question 2's default). The bout moves to the pop-up when the mat unmounts, the same path as Back or another page, so
  the mat's own Auto timers are gone before the pop-up paces the session.
- **Toasts** already sit at the top on phones, so only `.site-frame`'s padding, `.pf-pinned-cta` / `.play-ready` and the
  Top button take `--pf-dock-space`.
- **A step that cannot be played** (an engine fault) stops the pop-up's pacing with "Auto stopped here. Take over on the
  mat to carry on."; Take over and Watch on the mat still work.

- **Take over or Watch on the mat from Play's own setup page.** Play is already mounted there, and a navigation to the
  same page does not remount it, so the pop-up fires `LIVE_RETURN_EVENT` instead and Play opens the mat on the bout (one
  more presentation-only listener in `app/play/play-setup.tsx`, beside the launch listener).
- **`--pf-dock-space`** is measured from the dock's top down to the bottom bar's top (phones) or the window's bottom
  (wider screens), so the end of every page scrolls clear of the chip on desktop too, where the chip floats 22 px up.
- **The Top button steps aside on phones while the pop-up is open** (it would otherwise float over the page above it);
  with the chip it rides above the chip as before.
- **The Leave sheet's words** now say Auto plays on in a pop-up you can take over from, instead of "finishes the bout".

**Review fixes (Dec 11, after a phone walk-through):**

- **A page's own pinned bar** (the Forge's Save to Binder bar, fixed above the bottom bar) used to sit on top of the
  pop-up and hide the chip completely. The dock now stands on any short bar fixed to its floor (found by what is fixed
  just above the bottom bar, never by page name; `--live-dock-lift`), re-measured when the page changes. The Forge's
  notes, which keep above its bar, keep above the dock too.
- **Home** offered "Your match is waiting · Resume the match" behind the pop-up right after a hand-off: it read the save
  before the pop-up marked it as its own. Home re-reads the saved match on `LIVE_BOUT_EVENT` and `AUTO_FINISHED_EVENT`.
- **The result face** says "Auto played it out" when the bout ended before the player's eyes; "While you were away" only
  when it finished with the tab hidden or the app closed (`endedAway` in the snapshot). The buzz is for a live ending
  only, and never before the player has touched the page (Chrome logged a console error after a reload).
- **Short phones** (360 × 780): the result face's stage shrinks so See the result, Watch it back and Done are in view.
- **Tablets and phones on their side** keep the pop-up in the right corner (about 420 px wide) instead of full width; on
  a phone on its side it stays below the site header, so search, the profile and the Index stay in reach.

Browser checks (Dec 11, `vite preview`, Playwright): at 390 × 844, 360 × 780, 430 × 932, 820 × 1180 and 1360 × 900 in
light and dark, leaving the mat opens the pop-up with focus on its heading and the decision count keeps rising; no
horizontal overflow; every control at least 44 × 44 px; the pop-up and the chip never cover the bottom bar or a pinned
button; Escape gives focus to the chip and the chip gives it back to the heading; the end of the page scrolls clear of
the chip; 4× and Skip reach the result face, the duel save is cleared and Done closes it. The Leave sheet's hand-off and
the browser's Back both move the bout into the pop-up; Take over opens the mat at the same decision count with the seat
the player's (one `person` control entry) and focus on what needs them; Watch on the mat (from Play's setup) keeps Auto
playing with focus on Take over; the Daily Bout with a bout live asks One bout at a time (Back keeps it, Finish it now
files it and starts the new match, Take it over brings the live bout to the mat); hidden under 3 s carries on, a reload
picks the pop-up up on Auto, hidden 3 s or more finishes and files it and the result waits across a reload; with reduced
motion the stage is still and no node in the pop-up animates, and the live region spoke 15 times over a six-round bout
(moved in, speed, rounds, promotions, Critical, result).

Tests: `tests/mat/live-bout.test.mjs` (the same session decision for decision with speed changes, small / open and a
hidden blip; Skip; the beats are the session's own events; Take over and Watch on the mat hand back the very object
at the exact decision with one control entry; filing once against a second finish, a boot finish and the mat; hidden
3 s finishes and files once; one bout at a time; a match a person must play is never adopted; reload picks a `reel` save
up on Auto and shows the result of an unattended one; pace; crowds chosen from seats, never IDs) and
`tests/mat/live-reel.test.mjs` (every strike once, in order, with the game's damage; a step's last beat carries the real
HP; key moments only, within rounds + promotions + 4 over whole bouts, in the third person; the chip's name).

