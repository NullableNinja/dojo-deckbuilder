# A watched reel's level credit at phone pacing (economy lane, Dec 18)

> **Superseded (Dec 22)** by docs/decisions/ladder-reel-time-credit.md: a watched reel now counts the share of its own 1x
> length it played, times a factor per way of watching (`earnRules.clearance.watchedReelShare`), calibrated over seeded
> reels and each way's real gaps. `referenceReelSeconds` and `referenceBeatSeconds` are gone. Kept for the record.

The Mobile lane's W1-10 asks to cut the auto-battle reel's beats to about 650 ms, show about 10 strikes and merge blocked
runs. That would take a 1x Ladder reel from about 30 s to about 10 s. The rule at stake is in `earnRules.clearance`:
watching never out-levels playing per minute.

**Decided (lead, delegated by the owner, Dec 18): option B, built.** A watched reel's credit is keyed to its measured
seconds on screen against today's 30 s reel (`earnRules.clearance.referenceReelSeconds`), so no player's current pay
changes. Option C stays documented below as a future option.

All per-bout numbers are paid by the real economy (`applyMatchResult`, Certified, 2 promotions, the first-win-of-day
bonus left out). A typical player wins 55%.
- **A hand-played Ladder bout** counts 160 for a win and 70 for a loss, so 119.5 on average, in about 9 minutes of play
  (`progression-measure` SESSION).
- **A watched reel** files on the auto-battle table (15% of the match) under `ladder-watched`. It counts 15 for a win
  and 6 for a loss, so 10.95 on average at 1x. At 2x and 4x it counts half and a quarter (`watchedBySpeed`).

## (a) Is credit per minute binding?

Yes, and it already is today for a player who walks the Ladder's stops quickly. `ladder-watched` is a free Timesheet
source, never charged, so no daily room caps it. Only the reel's length and the time spent at the stops between bouts
limit it. Stops cost the same with either way to play.

Counted Merit per hour of Ladder play, with today's rule:

| Time at stops per bout | Hand play | 1x reel today (30 s) | 1x reel cut (10 s) | 2x cut (5 s) | 4x cut (2.5 s) |
|---|---|---|---|---|---|
| 60 s (the simulator's) | 717 | 438 | 563 | 318 | 179 |
| 20 s (a quick walker) | 768 | **788** | **1,314** | **828** | 496 |
| 0 s (reel time only) | 797 | **1,314** | **3,942** | **4,140** | **4,464** |

- With 60-second stops, the cut stays under hand play: the 1x reel earns 79% of hand play's rate.
- With 20-second stops, today's 1x reel is already at parity with hand play, and the cut puts watching at 1.7 times it.
- Per minute of reel alone, watching out-levels playing today, and far more so after the cut.

The rule holds today only because the stops dilute it. A speed label can't keep it: a shorter reel at the same label
earns the same credit in less time.

## (b) The cleanest rule

Key a watched reel's credit to how long it was actually on screen, not to its speed label. The reel already knows its
watched time (`reelWatch`), so the receipt carries `watchedSeconds` through the one reward door (`fileResult`), and the
engine resolves it generically from content. It branches on no mode and drops `watchedBySpeed`, because 2x simply
takes half the time. Two settings of the same mechanism:

- **C. Per-minute cap (recommended; it is the stated rule).** A watched reel counts at most the hand-play rate times
  its minutes on screen: `counted ≤ handMeritPerMinute × watchedSeconds / 60`. `handMeritPerMinute` (13.3 today) is
  pinned in `earnRules.clearance` from `progression-measure`, with a test, like the Job Board's premium. Watching then
  can't out-level playing per minute at any reel length, speed or stop time. **Cost:** today's 1x reel counts 6.35 a
  bout instead of 10.95 (−42%). That is a deliberate pay change, so it goes to the owner.
- **B. Length-neutral against today's reel.** Weight = `min(1, watchedSeconds / 30)`, with today's 1x reel length in
  content. Credit per second of reel stays exactly today's at any pacing, and the speed label becomes redundant. It
  isn't a pay change for today's reels, but it keeps today's breach for players who walk the stops quickly (788
  against 768 at 20-second stops), and it lowers the per-hour credit of anyone who watches the shorter reel at 1x.

## (c) The numbers at the new pacing (10 s at 1x)

Counted per bout and per hour, with 60-second stops (the simulator's typical Ladder session):

| Reel | Today's rule (label) | B (length) | C (cap) |
|---|---|---|---|
| 1x, 10 s | 10.95 a bout, 563 an hour | 3.65, 188 | 2.21, 114 |
| 2x, 5 s | 5.75, 318 | 1.82, 101 | 1.11, 61 |
| 4x, 2.5 s | 3.10, 179 | 0.91, 53 | 0.55, 32 |
| *Today's 1x reel, 30 s, for comparison* | *10.95, 438* | *10.95, 438* | *6.35, 254* |

**A typical Ladder session** (60-second stops, 1x):
- Today: 438 counted an hour, against hand play's 717.
- The cut under today's rule: 563 (+29%).
- The cut under B: 188 (−57%). The player gets the time back, and the stops still cost the same.
- The cut under C: 114 (−74%), and today's reel under C: 254.

## The choice

| | Keeps "never out-levels per minute"? | Pay change today? |
|---|---|---|
| Today's rule (label) | No, for quick walkers today, and broadly after the cut | none |
| B (length) | No, for quick walkers (today's breach stays) | none today; −57% an hour after the cut at 1x |
| C (cap) | Yes, always | −42% a bout today: owner decision |

**What was built (B).** The reel measures its seconds on screen, from its start to its last beat
(`app/ladder/ladder-reel-watch.ts`). The Ladder files them through the one reward door
(`fileResult(..., { watchedSeconds })`), and the receipt carries `timesheet.watchedSeconds`. The engine counts a free
watched source at its weight × `min(1, watchedSeconds / referenceReelSeconds)` (`engine/economy/watched-source.mjs`).
- A 30 s 1x reel files exactly today's credit, and today's 2x reel (15 s) files what the 2x label filed.
- A 10 s reel files a third.
- A receipt without the seconds keeps the speed rule.

Tests: `tests/career/reel-seconds-credit.test.mjs`.

**Future option (C), not built:** cap a watched reel at the hand-play rate per minute on screen (13.3 counted a minute
today). It is the only setting that holds "never out-levels playing per minute" at any stop time, at −42% a bout for
today's 1x reel. It would reuse the same `watchedSeconds`, with a different formula.

Not measured: real stop times on phones (60 s and 20 s are assumptions; 0 s is the bound), hand-play speed on a phone,
and the Mobile lane's exact reel length after merging blocked runs (10 s is their estimate).

## Dec 18 (later): the reference is per beat, and auto-continue's Watch view files as watched

Lead's call after the owner's "7 Merit / I'll never reach 30" report. Rates are unchanged: meritShare, bonuses, the
weights and the Timesheet rooms are as they were.

**Per beat, not 30 s.** A fixed 30 s reference counted any whole 1x reel shorter than 30 s at less than full credit.
That is about half of all bouts, and about −18% level credit, which broke "no player's current pay changes". The
reference is now the reel's own 1x length:
- `earnRules.clearance.referenceBeatSeconds` is 0.96 (fitted: seconds ≈ 0.961 × beats + 0.5).
- A watched reel counts its weight × `min(1, watchedSeconds / (reelBeats × 0.96))`, so a whole 1x reel counts in full at any length.
- 2x, or a faster pacing, counts its share; a reel left before its last beat does not count as watched at all.
- The receipt carries `timesheet.reelBeats`. A receipt without beats keeps the 30 s rule (`referenceReelSeconds`), and one without seconds keeps the speed rule.

**Auto-continue's Watch view.** The split stage (#337) played each bout's reel on screen but filed it as
`auto-continue`. That counts 0.346 and is charged to the Ladder's Timesheet room, so a second hour paid nothing.
- A Watch-view bout whose reel played on screen to its last beat, never skipped or hidden, now files through `ladderFiling` as `ladder-watched`, with its seconds and beats.
- The run marks that bout watched, so its commendation counts it like a watched reel.
- Brief view, Skip, a page hidden mid-reel and a reel closed early still file as `auto-continue`.

Tests: `tests/career/reel-seconds-credit.test.mjs` and `tests/ladder/ladder-chain-split-filing.test.mjs`.
