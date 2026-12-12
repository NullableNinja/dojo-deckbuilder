# Corporate Ladder on a phone (LP-1)

Owner (Dec 12, on a phone): "I was just looking at the corporate ladder and it's still not optimized yet for the
screensize, a lot of scrolling that I wish didn't have to happen". `docs/cleanup/plan.md` §2.1 #1: drop the hero and
Timesheet while a run is active, fold the floor row into the status strip, use the shared `RosterStrip` as the fighter
picker, keep the stop's choice on screen one.

Presentation only: no rule, number or data changed (`ladder:balance` replays the same runs bit for bit). Everything is
inside phone media queries (`max-width: 860px`, and phone landscape `max-height: 500px`), so tablet and desktop are as
before, except the fighter pick, which now uses `RosterStrip` (a grid of the same 150px tiles on wide screens).

## What changed

- **While a run is on (and on its result):** the hero and the Timesheet step aside (the title stays for focus and
  screen readers). The status strip carries the fighter, HP, the floor chip, the floor's name and a thin row of all 13
  floors (7 floors and the 6 half floors), so the map keeps only its path. The half floor's tall map is hidden on
  phones: the route cards at the fork carry every lane.
- **Folds:** the run kit folds under one line ("Your kit: 22/28 HP · 1 reroll · 1 Spare Uniform · 9 Petty Cash"), the
  bout card's two long notes fold under "How auto-continue and pay work", and the department references fold under one
  line on the pick and the result.
- **Stops:** slimmer offer rows (art beside the words), two merchant offers per row, smaller face-off portraits, and no
  second Building Notice at the run's first bout (the bout card names it).
- **Fighter pick:** the shared `RosterStrip` (one sideways row on a phone, swipe or arrow keys); the hero keeps its title,
  "How it works" and the Timesheet.
- **Result:** the report is the page; Try again / Run it back / Personnel Files stay pinned in reach.
- **Phone landscape (740x360):** the status strip is one row and the path steps aside; offers sit three across.
- **One way to say a stop:** the stage, the orders log, the auto-continue ticker and the screen-reader line all read "Floor 3 · Stop 3 of 7" (app/ladder/ladder-run.ts `placeWords`); log lines saved before keep their old "Stop 23".
- **Auto-continue:** Stop and "Fight the next bout myself" now sit above the log (the log grows a line a step and used
  to push them down the screen and under the bottom bar), the floor path steps aside while the ticker runs, scroll
  anchoring is off while it runs, and the Watch reel holds its caption's room so the reel's controls stop jumping.

## Measured (built site with the layer-order fix, 74ebf967, applied locally)

Saved runs injected at each kind of stop. "Page height": the page's scroll height in screens. "First choice starts at"
and "Choice ends at": where the stop's first and last choice button sit, in screens from the top (under 1 is on the first
screen; "pinned" means its buttons ride the sticky bar). Dialogs (reel, Standing Orders, grudge sheet) fit the screen
in both; their page height is the page behind them.

### 390x844

| Screen | Page height (screens) | First choice starts at | Choice ends at |
|---|---|---|---|
| Clock-in (fighter pick) | 6.59 → **1.26** | 0.98 → **0.62** | 1.29 → **0.87** |
| Bout | 2.84 → **1.62** | - → **-** | pinned → **pinned** |
| Office Incident | 2.15 → **1.19** | 1.05 → **0.64** | 1.23 → **0.81** |
| Lucky find | 2.52 → **1.41** | 0.97 → **0.55** | 1.62 → **1.04** |
| Supply Closet | 2.71 → **1.58** | 0.99 → **0.56** | 1.81 → **1.21** |
| Infirmary (rest) | 2.28 → **1.33** | 1.08 → **0.67** | 1.37 → **0.95** |
| Floor boss | 3.10 → **1.92** | - → **-** | pinned → **pinned** |
| Elite | 2.95 → **1.77** | - → **-** | pinned → **pinned** |
| Vending machine | 2.69 → **1.55** | 1.00 → **0.55** | 1.79 → **1.19** |
| Half-floor landing | 2.56 → **1.06** | 1.46 → **0.47** | 1.65 → **0.65** |
| Fork | 2.89 → **1.39** | 1.58 → **0.61** | 1.98 → **1.02** |
| Boss with a Case | 2.93 → **1.73** | - → **-** | pinned → **pinned** |
| Merchant (shop) | 3.03 → **1.34** | 1.45 → **0.46** | 2.12 → **0.97** |
| Grudge match (sheet) | 3.62 → **1.94** | - → **-** | - → **-** |
| Run result | 2.94 → **1.45** | - → **1.00** | pinned → **1.05** |
| Bout reel | 1.71 → **1.06** | - → **-** | - → **-** |
| Standing Orders sheet | 2.84 → **1.62** | - → **-** | - → **-** |

### 360x740

| Screen | Page height (screens) | First choice starts at | Choice ends at |
|---|---|---|---|
| Clock-in (fighter pick) | 7.06 → **1.43** | 1.15 → **0.70** | 1.46 → **0.98** |
| Bout | 3.37 → **1.87** | - → **-** | pinned → **pinned** |
| Office Incident | 2.47 → **1.36** | 1.20 → **0.72** | 1.40 → **0.92** |
| Lucky find | 2.96 → **1.65** | 1.16 → **0.67** | 1.92 → **1.24** |
| Supply Closet | 3.23 → **1.95** | 1.20 → **0.67** | 2.18 → **1.53** |
| Infirmary (rest) | 2.65 → **1.52** | 1.26 → **0.76** | 1.59 → **1.08** |
| Floor boss | 3.62 → **2.20** | - → **-** | pinned → **pinned** |
| Elite | 3.44 → **2.02** | - → **-** | pinned → **pinned** |
| Vending machine | 3.09 → **1.86** | 1.14 → **0.65** | 2.04 → **1.45** |
| Half-floor landing | 3.04 → **1.26** | 1.76 → **0.61** | 1.97 → **0.82** |
| Fork | 3.39 → **1.62** | 1.87 → **0.73** | 2.33 → **1.19** |
| Boss with a Case | 3.46 → **2.05** | - → **-** | pinned → **pinned** |
| Merchant (shop) | 3.64 → **1.61** | 1.78 → **0.55** | 2.57 → **1.18** |
| Grudge match (sheet) | 4.22 → **2.21** | - → **-** | - → **-** |
| Run result | 3.55 → **1.84** | - → **1.31** | pinned → **1.37** |
| Bout reel | 1.98 → **1.07** | - → **-** | - → **-** |
| Standing Orders sheet | 3.37 → **1.87** | - → **-** | - → **-** |

### 740x360

| Screen | Page height (screens) | First choice starts at | Choice ends at |
|---|---|---|---|
| Clock-in (fighter pick) | 8.87 → **2.23** | 1.96 → **0.75** | 2.63 → **1.34** |
| Bout | 5.86 → **2.54** | - → **-** | pinned → **pinned** |
| Office Incident | 4.34 → **1.96** | 2.18 → **0.90** | 2.37 → **1.09** |
| Lucky find | 5.35 → **2.24** | 2.07 → **0.76** | 3.43 → **1.42** |
| Supply Closet | 5.35 → **2.55** | 2.07 → **0.76** | 3.43 → **1.72** |
| Infirmary (rest) | 4.65 → **2.27** | 2.26 → **0.98** | 2.69 → **1.41** |
| Floor boss | 6.04 → **2.41** | - → **-** | pinned → **pinned** |
| Elite | 5.81 → **2.53** | - → **-** | pinned → **pinned** |
| Vending machine | 5.63 → **2.46** | 2.13 → **0.76** | 3.71 → **1.63** |
| Half-floor landing | 5.30 → **2.09** | 3.14 → **1.03** | 3.34 → **1.23** |
| Fork | 5.58 → **2.37** | 3.49 → **1.38** | 3.62 → **1.51** |
| Boss with a Case | 5.87 → **2.65** | - → **-** | pinned → **pinned** |
| Merchant (shop) | 5.88 → **2.61** | 3.04 → **0.88** | 3.91 → **1.75** |
| Grudge match (sheet) | 7.11 → **2.73** | - → **-** | - → **-** |
| Run result | 5.77 → **2.77** | - → **1.72** | pinned → **1.84** |
| Bout reel | 3.69 → **1.31** | - → **-** | - → **-** |
| Standing Orders sheet | 5.86 → **2.54** | - → **-** | - → **-** |
### Auto-continue controls (Stop, sampled every 100 ms for 12 s)

| | Before | After |
|---|---|---|
| Brief view, 390x844 | on screen throughout (scroll anchoring held it on the long page); with the slimmer page it slid down 401 → 813 px and off screen 47 of 120 samples | **one position (233 px) the whole run**; gone only when the run hands back at a stop |
| Brief view, 740x360 | scrolled off the top after 3 steps | **one position (83 px)** |
| Watch view (in the reel) | jumped 8 px about once a second (11 moves in 12 s) as the caption grew 1 → 2 lines | **steady** (the caption's room is held) |

Both themes measured: no sideways scroll, no target under 44 px (the Watch checkbox sits in a 44 px label), no page
errors.
