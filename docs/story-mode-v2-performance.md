# Story Mode v2: performance baseline

Owner, Dec 7: "For story mode v2, I want to see at least a hundred measurable changes. This is not a fix or an update;
this is a true v2. It needs to have dramatically improved performance. It needs to be significantly better in every
aspect that's measurable."

This page is the speed and pacing half of that promise. It sets down today's Story Mode (v1) in numbers. The same
script measures v2 later, so "dramatically faster" becomes a before-and-after table and not an impression. The design
and fun half is `docs/story-mode-v2-scorecard.md` (baseline 32.3 / 100).

**Baseline: 2026-12-07, branch `story-mode-v2` at `ce955e6`. No v2 code yet: Story Mode is still the v1 code from
`ff5e58a`. Median of 5 runs.**

## How to re-run it

```sh
npm run measure:story                       # build to a temp folder, serve it, 5 runs, print the table
npm run measure:story -- --runs 3           # fewer runs while iterating
npm run measure:story -- --no-build --dist /tmp/story-dist   # reuse a build (built when the folder is empty)
npm run measure:story -- --base http://localhost:4800/dojo-deckbuilder/   # an already running server
npm run measure:story -- --out results.json --verbose        # every run's raw numbers, and every tap as it happens
```

- The script is `scripts/story/measure-story-mode.mjs`. It runs `npx vite build` into a temp folder, then serves it with
  `npx vite preview --port <first free port in 4800-4899> --strictPort`. It stops the server when it ends, even when a
  run fails.
- It needs the Playwright install that comes with the machine (`playwright` 1.63 and its Chromium). It looks for a
  local `playwright` package first, then the global one (`npm root -g`).
- Five runs take about 22 minutes. Each run is two fresh browser contexts, a journey and a board load, described below.
- The table goes to stdout. Every run's raw numbers, the per-file download list and the scripted path go to the
  `--out` JSON (by default a dated file in the system temp folder).
- Do not run builds or tests alongside it: CPU contention shows up in every timing.

### The profile

| Setting | Value |
|---|---|
| Device | Playwright `iPhone 13`: 390 × 664 CSS px, DPR 3, touch, mobile user agent; light theme, motion on |
| CPU | 4× slowdown (`Emulation.setCPUThrottlingRate`) |
| Network | DevTools "Fast 3G": 562.5 ms RTT, 1.44 Mbit/s down, 675 kbit/s up (`Network.emulateNetworkConditions`) |
| Browser | Playwright's headless Chromium |
| Service workers | Blocked. On a first visit the app's worker takes control and reloads the page once, so one load would be timed as two. Cold = empty HTTP cache; warm = a reload with the HTTP cache kept (the preview server sends `Cache-Control: no-cache`, so warm files are revalidated, 304). |
| Seed | `Math.random` is a fixed LCG (seed 7) from before any app code, re-seeded before every scripted tap. The run's seed, the board, the offers and the bots repeat run to run. Every scripted path in the 5 runs was identical. |

### The scripted path (the quickest a player can take)

Skip every scene; take the risky route at each fork; take the primary action on every space, the first choice of an
incident and the first card of a pick; give the quickest answer to every pop-up. The script counts each tap. A tap
counts as "off screen" when its target was outside the viewport and had to be scrolled into view first.

**Bouts are rigged for the harness only.** The mat's launch request (sessionStorage `paper-fu-launch-v1`) is rewritten
so the opponent starts at 1 HP and the player has a Baseball Bat equipped. One scripted attack (Proceed to Yell, pick
an attack, Declare Attack) then wins the bout, so the way back to the board can be timed. A real bout takes minutes;
the rig removes them from every number, the same way for v1 and v2. Rules, board and story are untouched.

**The journey** (one fresh context, empty storage). Load the site's front page (not timed). Then open Story Mode (one
tap, a link) → Begin Story Mode → Begin Act I → the board → the first bout's first playable turn. Win it, back to the
board. Then the **seeded mid-run walk**: 12 more spaces of the same run, fighting (rigged) the bouts on the way.

**The board load** (a second fresh context). The journey's save at the end of the walk (a seeded mid-run save: Act I,
page 2, 12 spaces in) goes into localStorage before the app starts. Load `#campaigns/story/i` cold, measure, reload warm,
measure. Then tap three spaces, open and close the run panel and the Deck drawer, and scroll the page down and up with a
synthetic touch gesture.

## Baseline (v1)

Median of 5 runs, with the range. KB = 1,024 bytes.

| Measure | v1 median | Range |
|---|---:|---|
| **Bytes loaded to reach the board (cold)** | | |
| JS, raw | 4,154.6 KB | identical |
| JS, gzip | 808.2 KB | identical |
| JS files | 28 | identical |
| CSS, raw | 672.6 KB | identical |
| CSS, gzip | 120.2 KB | identical |
| CSS files | 8 | identical |
| Images before the board is interactive | 69.8 KB | 0 to 69.8 (a portrait lands just before or just after) |
| Requests to the board | 41 | 40 to 41 |
| Bytes on the wire to the board | 1,061.5 KB | 991.4 to 1,061.5 |
| **Load to an interactive board (phone, 4× CPU, Fast 3G)** | | |
| Cold: first contentful paint | 6,220 ms | 6,196 to 6,560 |
| Cold: board interactive | **9,434 ms** | 9,260 to 10,070 |
| Cold: long tasks before the board | 4 | 4 to 8 |
| Cold: longest task | 281 ms | 233 to 338 |
| Cold: total blocking time | 74 ms | 31 to 185 |
| Warm: board interactive | **5,873 ms** | 5,831 to 6,796 |
| Warm: bytes on the wire | 7.1 KB | identical (41 revalidations) |
| Warm: long tasks before the board | 3 | 2 to 5 |
| Warm: total blocking time | 10 ms | 0 to 34 |
| **Interaction latency on the board** | | |
| Tap a board space: tap to visible response | 103 ms | 90 to 119 |
| Tap a board space: Event Timing duration (INP-style) | 136 ms | 120 to 152 |
| A space's own panel: open / close | none in v1 | a tapped space only rewrites the note under the board |
| Run panel ("The run" strip): open | 119 ms | 76 to 162 |
| Run panel: close | 130 ms | 115 to 166 |
| Deck drawer: open | 150 ms | 129 to 223 |
| Deck drawer: close | 112 ms | 88 to 191 |
| **Frames** | | |
| Board scroll (touch, down and up): frame rate | 53.2 fps | 52.3 to 59.6 |
| Board scroll: dropped frames | 17 | 1 to 19 |
| Board scroll: longest frame | 34 ms | 33 to 50 |
| Spin and hop (each Spin tap until the board settles): frame rate | 51.6 fps | 49.7 to 52.2 |
| Spin and hop: dropped frames (whole journey) | 88 | 81 to 111 |
| Spin and hop: longest frame | 117 ms | 100 to 150 |
| Scenes and pop-ups on Story Mode pages: frame rate | **30.0 fps** | 27.6 to 30.8 |
| Scenes and pop-ups: dropped frames | 172 | 167 to 206 |
| Board panels (every other board tap until it settles): frame rate | 41.3 fps | 40.7 to 42.2 |
| Board panels: dropped frames | 214 | 204 to 220 |
| **The board's weight** | | |
| DOM nodes on the board | 773 | identical |
| Page height on the phone | 2,300 px (3.5 screens) | identical |
| JS heap after a forced GC | 9.1 MB | 8.8 to 9.1 |
| Story Mode save in localStorage (mid-run) | 5.15 KB | identical |
| All localStorage (mid-run) | 11.12 KB | identical |
| **Pacing on the scripted quickest path** | | |
| Open Story Mode → first playable turn of a bout | **23.2 s** | 22.9 to 23.4 |
| Open Story Mode → first playable turn of a bout: taps | **17** | identical |
| … of which on a target that was off screen | 4 | 3 to 4 |
| … of which Story Mode opened → board on screen | 4.6 s | 4.5 to 4.6 |
| Won bout (the winning tap) → the board's next action | **12.4 s** | 11.8 to 15.6 |
| Won bout → the board's next action: taps | **4** | 3 to 4 |
| Seeded mid-run: spaces walked | 12 (4 of them bouts) | identical |
| Seeded mid-run: **seconds per board space** (rigged bouts included) | **10.15 s** | 9.90 to 10.35 |
| Seeded mid-run: taps per board space (bouts included) | 5.42 | 5.33 to 5.42 |
| Seeded mid-run: seconds per space, bouts excluded | 2.36 s | 2.31 to 2.46 |
| Seeded mid-run: taps per space, bouts excluded | 3.25 | identical |
| Seeded mid-run: board → a bout's first playable turn | 7.1 s, 3 taps | 6.9 to 7.3 s |
| Seeded mid-run: won bout → board | 11.1 s, 4 taps | 11.0 to 11.6 s; 3 to 4 taps |
| Seeded mid-run: taps on a target that was off screen | 8 | identical |
| Seeded mid-run: long tasks (mat included) | 120 | 116 to 138 |
| Seeded mid-run: total blocking (mat included) | 4,777 ms | 4,070 to 5,110 |
| **Harness health** | | |
| Steps that never settled | 0 | |
| Page errors | 0 | |

The scripted path in every run, for the record:

- **To the first playable turn (17 taps):** open Story Mode → Begin Story Mode → Begin Act I → Skip (act opener) →
  Turn the page → Spin → Read → Skip → Spin → risky → Take the risky route → Spin → Carry on (Office Incident) → Spin →
  Play chapter 1 → Skip (chapter intro, which starts the match) → "Got it. Back to the mat" (scene card).
- **Won bout back (4 taps):** See the result (K.O. comic) → See the result (payroll) → Skip (victory scene) → Back to
  the Story Mode board. A Carbon encounter skips the victory scene: 3 taps.
- **Mid-run walk:** 12 spaces after chapter 1: two chapters and two Carbon encounters (each fought, rigged), two forks,
  two Office Incidents, three offers (a vending trade and two card picks), two story stops.

## What the numbers say about v1

- **The board downloads the mat.** 67% of the JS to the board (2,777 KB raw, 464 KB gzip) is `playtest-*.js`, the
  match runtime, plus its 454 KB stylesheet. Story Mode's own chunks import shared modules that the bundler co-located
  in the mat's chunk, so the board cannot render until the whole mat has arrived. On Fast 3G that is most of the
  9.4 s cold load. Story Mode itself (`story-mode` and `story-mode-page`) is 214 KB raw, 63 KB gzip.
- **Warm loads are round trips.** A warm reload moves 7 KB but still takes 5.9 s: 41 files revalidated in a chain of
  module imports at 562.5 ms each.
- **Pacing is the largest cost.** From opening Story Mode, the first move on the mat takes 17 taps and 23 s, and 4 of
  those taps first have to scroll their target into view. Four of the 17 are Spin and six are Skip, Read, Turn the
  page or Got it; the real choices are the run fighter, the fork and one incident. Each won bout costs 4 taps and 11
  to 12 s to get back to the board, through the K.O. comic, the payroll and the victory scene one after the other.
  With bouts rigged to a single attack, a board space still averages 10 s and 5.4 taps.
- **Every space takes 3.25 taps and 2.4 s even without a bout.** Spin is a tap with no choice. Results show in a panel
  under the board, so the phone scrolls back and forth. Eight taps in the walk had a target off screen.
- **Animation frames suffer on the phone profile.** From the tap until the screen settles, scenes and pop-ups average
  30 fps (these windows include the board's first render under the act opener) and board panels 41 fps. Scrolling is
  near 60 fps. The hop holds 52 fps but has 100 to 150 ms hitches.
- **Interactions themselves are fast.** Tapping a space, the run panel and the Deck drawer all answer in 100 to
  150 ms under 4× CPU. The heap (9 MB), DOM (773 nodes) and save (5 KB) are small. v2 has room to add the paper map,
  pop-up cards and auto-battle, but must hold these numbers while doing it.

## When v2 lands

1. Update the `UI` block at the top of `scripts/story/measure-story-mode.mjs`, and only that block, to v2's screens: the
   home's start button, the board and its current action, the space pop-up, the run panel, the way into and out of a
   bout. Keep the scripted path the same in spirit: the quickest a player can take, choices taken by the same rules.
   If v2 gives a space a pop-up panel, fill in the "space panel open / close" rows (v1 has none).
2. If v2 changes the save key or format, update `UI.saveKey` and `UI.resolvedSpaces`. The seconds-per-space
   denominator comes from the save.
3. Run `npm run measure:story` on the same machine, with nothing else running. Put the v2 medians in a new column
   beside this table.
4. If v2 resolves bouts without the mat (auto-battle or Quick-file), time that path too. Keep the rigged mat bout, so
   "take over" is measured the same way as v1's hand-played bout.

## M1.5: the Saga (Dec 11)

**Branch `story-mode-v2`, the M1.5 commit (Parry's chapter 1 playable from `#campaigns/story`). Median of 3 runs,
`--base` on a `vite preview` of the commit's build.** The `UI` block of `scripts/story/measure-story-mode.mjs` now walks the
Saga: open Story Mode → Play (chapter picker) → Roll → keep the first die → the space's sheet or scene → ... → the first
bout's card → Fight it myself → the mat. The machine was shared with other agents' test runs during the measure (load
average about 20 at the start), so the frame rows and the long-task rows are noisier than the v1 baseline's; the byte,
tap, DOM, height and save rows are exact.

| Measure | v1 median | M1.5 median | Change |
|---|---:|---:|---|
| JS to the board, raw / gzip | 4,154.6 / 808.2 KB | 3,889.9 / 733.1 KB | −6% / −9% |
| JS files / requests to the board | 28 / 41 | 16 / 27 | −12 / −14 |
| Bytes on the wire to the board | 1,061.5 KB | 978.5 KB | −8% |
| Cold: board interactive | 9,434 ms | 8,502 ms | −10% |
| Warm: board interactive | 5,873 ms | 5,109 ms | −13% |
| Cold: total blocking time | 74 ms | 202 ms | worse (noisy: 64 to 306) |
| DOM nodes on the board | 773 | 380 | −51% |
| Page height on the phone | 2,300 px (3.5 screens) | 854 px (one screen) | the board is the screen |
| Story Mode save mid-run | 5.15 KB | 2.73 KB | −47% (seed + action log + snapshot) |
| Open Story Mode → first playable turn | 23.2 s, 17 taps | 35.6 s, 18 taps | slower: see below |
| … of which on a target off screen | 4 | 1 | −3 |
| Won bout → the board's next action | 12.4 s, 4 taps | 7.3 s, 1 tap | −41%, −3 taps |
| Seeded mid-run: seconds per board space (bouts included) | 10.15 s | 5.30 s | −48% |
| Seeded mid-run: taps per space (bouts included) | 5.42 | 4.42 | −1 |
| Seeded mid-run: seconds / taps per space, bouts excluded | 2.36 s / 3.25 | 3.76 s / 4.18 | slower: see below |
| Seeded mid-run: board → a bout's first turn | 7.1 s, 3 taps | 10.3 s, 3 taps | slower (face-off + scene card on the mat) |
| Seeded mid-run: won bout → board | 11.1 s, 4 taps | 9.2 s, 1 tap | −17%, −3 taps |
| Seeded mid-run: taps on a target off screen | 8 | 3 | −5 |
| Board scroll fps / roll and hop fps | 53.2 / 51.6 | 52.1 / 37.0 | hop slower (noisy: 29.5 to 44.4) |
| Scenes and pop-ups fps / board panels fps | 30.0 / 41.3 | 36.5 / 32.0 | pop-ups better, panels worse |
| Page errors / steps that never settled | 0 / 0 | 0 / 0 | |

**What the numbers say**

- **The board is one screen and the way back from a bout is one tap.** The page height fell from 3.5 screens to one,
  the DOM halved, off-screen taps fell from 8 to 3 in the walk, and every won bout returns to the board in one tap
  (v1: 4, through the K.O. comic, the payroll and the victory scene; they now wait behind buttons on the result).
  Seconds per board space, bouts included, halved.
- **The board still downloads the mat's shared chunk.** "Match runtime fetched before the board" is 3,433 KB: the
  `playtest-*.js` chunk that Rolldown fills with every module the app entry shares with the mat (card catalog, art,
  engine session). `main-*.js` itself imports it, so every page of the app loads it, not only Story Mode; the Saga's
  own chunk (`saga-home`, 226 KB raw, 58 KB gzip) only adds its own code. SM2-001 (board without the mat) needs the
  entry's shared modules split out of that chunk (`vite.config.ts` `codeSplitting.groups`), an app-wide change for its
  own step.
- **The quickest path to the first bout is longer because the board is a real board.** v1's first bout was four Spins
  away on a fixed act page; the Saga's first bout comes where the dice put it (seed 7: the third roll, after an event,
  a story stop with a choice beat and a level-up). Each space is now Roll + keep a die (2 taps, the keep showing both
  landings) plus the space's own sheet, so a space without a bout costs about one tap and 1.4 s more than v1's single
  Spin.
- **Interaction rows are n/a.** v2 has no tap-a-space panel, no Deck drawer and the run panel is the chapter menu
  sheet, which the harness's `UI` block does not open yet; fill these rows when M2b adds the space peek (SM2-129).

**Against the ledger's M1.5 targets** (docs/story-mode-v2-changes.md), three are not met yet:

| ID | Target | M1.5 | What is left |
|---|---|---|---|
| SM2-001 | 0 bytes of the mat before the board | 3,433 KB (the app-wide shared chunk, above) | split the entry's shared modules out of `playtest-*.js`; add `check:story-budget` |
| SM2-028 | won bout → board in ≤ 1 tap, ≤ 3 s | 1 tap, 7.3 s | the time is the mat's: the K.O. hit plays out (`lastBeatDone` in app/mat/match-table.tsx) and the result certificate enters before its button can be tapped; a quick-return event could shorten both |
| SM2-029 | ≤ 1.2 s and ≤ 1.3 taps per roll, bouts excluded | 3.76 s, 4.18 taps | Roll and keep are two taps, and most spaces then open a sheet that needs a choice; one-tap rolls (keep the only landing when both dice agree, roll from the sheet's close) |

Raw runs: `npm run measure:story -- --runs 3 --out <file>` reproduces them (the scripted path is identical in every run).
