# Progression: Clearance Levels, mode unlocks, quarter milestones and Foil Sheets

Owner decisions of Dec 11, 2026 (these replace part 5 of `docs/platform-plan.md` and the foil economy of decisions
132 and 198). Everything below is data in `content/packs.json` (`levelTrack`, `boosterRules.foil`,
`earnRules.currencies`), `content/modes.json` and `content/cosmetics.json`; no level, reward or price is a code
constant. Rerun the numbers with `node scripts/measure/progression-measure.mjs`.

## The short version

- **A new player starts with four modes**: Quick Duel, Story Mode, the Corporate Ladder and the Fundamentals (open
  but optional). Every other mode opens at a Clearance Level, shown everywhere as a small "Lv N" seal and, on a
  direct link, a friendly page: what the mode is, "Unlocks at Clearance Level N", how far away that is, what else
  that level brings, and buttons back to the open modes. Never a dead end.
- **Some things never lock**: the Rules, the Glossary, Rulings, Backstory, Search, Settings, Saves, and any link to a
  single card. **A friend's link always opens** (a duel, a replay or a forged card), even for a brand-new player.
- **Nothing a player has already played ever locks** (grandfathered from their saves), and **nobody is ever
  demoted**: a player's level never drops below the highest level they have held.
- **The curve is much longer.** Level 2 after about 20 minutes, Level 5 after 2.5 hours, Level 10 after 9, Level 20
  after 40 and Level 30 after 100 hours of typical play, time away included (before: Level 30 in about 17 hours,
  Level 8 in under 2).
- **Playing yourself drives the level** (Dec 12). Every Merit is paid and kept, but only hand play counts in full
  toward the Clearance Level; Auto you watch counts 60% at 1x, 30% at 2x and 15% at 4x, and time away, Auto you skip, the Ladder's auto-battle and
  auto-continue and the Paid Time Off bonus count 10%. The rest is "Merit only": still yours, still in Petty Cash.
  The payroll says which is which. See "What counts toward your level".
- **Every level pays four times**: a Foil Sheet a quarter of the way there, something decent halfway (a Booster
  Ticket or a Gold Star), a keepsake at three quarters (a title, a card back or a mat frame) and then the level-up,
  the big moment: modes, fighters, Forge slots, Gold Stars, with a stamped, confetti celebration (a still version
  under reduced motion). The level meter shows the three quarter marks and the next reward.
- **Fighters are the main chase**: 25 of the 41 fighters are spread over Levels 2 to 29, 8 come from finishing a
  booster series and 8 are there from the start. **Level 30 releases the Fundamentals' four examiners** (the Dummy,
  Alice, Bob and the Formless) as playable fighters; their cards are still being written, so they show a "coming
  soon" silhouette until their data exists.
- **Foils have one pool and one currency, the Foil Sheet.** One sheet draws one foil from every card of both printings
  you do not yet hold in foil: seeded, never a repeat, and more likely a card you own or have played. Sheets come from
  quarter milestones, level-ups, events, finished series (collection-packs) and the Supply Cabinet, and are spent at
  the Collection's foil desk. Booster Tickets no longer buy foils, and a finished series sells no more packs. The surprise foil in a booster is now
  2% a card (about one foil every ten packs), and the Gold Seal stamp still files a card's foil for free. The foil
  preview (seeing a card you do not own in foil) is gone. Nobody loses a foil.

## Mode unlocks

| Clearance Level | Opens |
|---|---|
| 1 (from the start) | Quick Duel, Story Mode, The Corporate Ladder, The Fundamentals |
| 2 | Card Library (the browser) and Collection (its Pack Counter is where packs open) |
| 3 | Personnel Files |
| 4 | Daily Bout |
| 5 | Instant Replay |
| 6 | Kata Problems |
| 7 | The Card Forge (Forge slot 1; Gold Star fighter upgrades are bought there) |
| 8 | The Job Board (to be rethought later) |
| 10 | Case Files, Boss Blitz, and starting your own Fight a Friend duels |
| 12, 17, 22 | Forge slots 2, 3 and 4 (slot 5 at 27) |
| 15 | The Quarterly Review |
| 20 to 30 | Late-game prestige: fighters every level, Forge slots, Gold Stars, the four examiners at 30 |

How it works:

- The level is an `unlock-mode` reward on the level that opens the mode (`content/packs.json`); a mode with no such
  reward is open. `content/modes.json` names each mode, its pages and Play cards, whether a link with a code opens it
  (`invite`), and what in the saves shows it was played (`evidence`). `app/play/mode-unlocks.ts` is the pure rule;
  `app/play/mode-gate.tsx` the gate page, the seal and the route wrapper.
- **Grandfathering.** Opening a mode notes it on the career (`modesUsed`), so it stays open whatever a later table
  says. A career saved before this change gets the modes its saves show it played, once, as it moves to the new
  track: a mode's own record (the Ladder, Kata, Daily, Job Board, Quarterly Review, postcards, replays, Personnel
  Files, the Forge), a booster opened (Library and Collection), or Boss Blitz matches on the career.
- **Open Dojo and the unlock-everything switch open every mode**, as before; with no career (storage blocked) every
  mode is open, so a player is never locked out by a browser setting.
- **Where it shows.** The Index and the phone thumb bar keep every item, with a "Lv N" seal and "locked: unlocks at
  Clearance Level N" in the accessible name. Home's Today cards and links, the Today checklist and the Play page's
  formats and links show the same seal; a locked format cannot be picked. A direct link shows the gate page.

## The curve

The owner: "that level curve is NOT very steep right now... I want real incentive to push." The targets, for typical
play: Level 2 after about 20 minutes, 5 after 2 to 3 hours, 10 after 8 to 10 hours, 20 after about 40 hours, 30
after about 100 hours, and never steeper than that.

**How it was measured.** `scripts/measure/progression-measure.mjs` plays a simulated player through the real payout code
(`engine/economy/collection.mjs` reading `content/packs.json`): every match, Ladder run, Job Board contract and Quarterly
Review files a receipt exactly as the game does, including the auto-battle split (a match pays 75% to 100% of its
Merit by the share of turns played yourself). Only the time things take and the player's habits are assumptions, all
listed at the top of the script: a match takes about 9 minutes on a phone, a player wins 55% at the default
difficulty, hands a quarter of their turns to Auto (which plays at 2x), plays 45 minutes a day split between Quick
Duel, Story Mode and the Ladder, and does the Daily Bout, three Job Board contracts and the weekly Quarterly Review
once those open. Eight seeded players are averaged; the times below are their median.

Merit per hour, one mode only (first win of the day included), paid and counted toward the level (Dec 12):

| Mode | Merit paid an hour | Toward the level an hour |
|---|---|---|
| Quick Duel, played yourself | 646 | 646 |
| Quick Duel, a quarter of the turns on Auto (watched at 2x) | 686 | 593 |
| Quick Duel, every turn on Auto, watched at 1x | 488 | 295 |
| Quick Duel, every turn on Auto, watched at 2x | 917 | 273 |
| Quick Duel, every turn on Auto, watched at 4x | 1,720 | 255 |
| Story Mode bouts (owner, Dec 13: raised to just under the Ladder, effort ×1.9) | 986 | 849 |
| Corporate Ladder (bouts and run commendations) | 1,023 | 878 |
| Quick Duel handed to Auto at once, finishing in the background | 7,781 before the Timesheet; 1,000 now | 104 |

A typical player with time away earns about 510 Merit toward the level in the first hour and 800 an hour by 100 hours
(the daily modes add up).

The new totals were fitted to those targets (`node scripts/measure/progression-measure.mjs --fit`), smoothed so each level
costs at least as much as the one before, and Level 2 set to 175 so the median new player reaches it on their second
match (about 17 minutes; the fit's 200 needed a third match for half the players).

| Anchor | Target | Before Dec 11 (Merit total, typical time) | Dec 11, revision 2 | Dec 12, revision 3 (with time away) |
|---|---|---|---|---|
| Level 2 | about 20 min | 150, 6 min | 175, 17 min | 150, 18 min |
| Level 5 | 2 to 3 h | 750, 0.8 h | 1,550, 2.6 h | 1,400, 2.4 h |
| Level 8 | (owner: "15 minutes if I try hard") | 1,575, 1.7 h | 3,950, 6.1 h | 3,700, 5.9 h |
| Level 10 | 8 to 10 h | 2,250, 2.5 h | 6,450, 9.3 h | 6,000, 9.3 h |
| Level 20 | about 40 h | 7,125, 8.2 h | 32,100, 40.0 h | 30,600, 39.8 h |
| Level 30 | about 100 h | 14,500, 17.4 h | 84,000, 99.8 h | 80,400, 100.3 h |

After Level 30, every 6,500 Merit pays a Booster Ticket and a Foil Sheet (before: a ticket every 2,000).

**Warning: handing a match to Auto at once.** A match handed to Auto on its first turn pays 75% of its Merit and, if it
finishes in the background in about half a minute, earned over 7,700 Merit an hour: Level 30 in about 11 hours of
taps. The auto-battle rules had no daily cap by an earlier owner decision.

**Warning: skipping the Ladder's bout reel.** Measured in the browser on a phone (review, Dec 11): a Corporate Ladder
bout on Auto-battle is filed the moment it starts, and its reel has "Skip to the end", so a floor (bout, report, stop)
takes about eight seconds of taps. Three bouts in 25 seconds paid 135 Merit: roughly 6,000 to 12,000 Merit an hour,
Level 30 in 8 to 14 hours, without leaving the page. The measured table above assumes a Ladder bout takes as long as a
match.

**Closed by the Timesheet (merge of the progression branch, Dec 12).** Both holes now go through one daily ledger
(`engine/economy/timesheet.mjs`, `content/packs.json` `earnRules.timesheet`: 750 Merit a day for everything earned without the
player, unused days carried for up to 3 days). Every way a bout finishes without the player watching is charged to it:
Skip to result on the mat or in the floating pop-up, a hidden tab finished at once, a bout finished at launch after a
reload or a closed app (all through `EngineSession.runToEnd`, which marks those turns unwatched), the Ladder's
auto-battle (filed in full as `ladder-auto`, so its reel's Skip to the end pays nothing extra), auto-continue and
sparring reports. A bout watched in the pop-up or on the mat at its pace is never charged. Measured again with
`node scripts/measure/progression-measure.mjs`: handing every Quick Duel to Auto at once now earns about 1,800 Merit an hour
of a 45-minute day (the Timesheet plus the hand-played first turn and first-win bonus, which are never capped), down
from 7,781; the typical player's curve is unchanged (Level 30 at 99.8 hours). Open for the owner: the hand-played share
of a match handed off after one turn is uncapped by design, so a player who taps for hours a day still earns more than
by playing; option (a) of decision 257 (a reduced share for a hand-off after the first turn) would close it. **Closed on
Dec 12** (below): a bout finished unwatched before half of it was played by hand charges its hand turns to the
Timesheet too, and counts them as unwatched.

**Story Mode is exempt (owner, Dec 12).** Story Mode is finite chapter content, not farmable, so its bouts (event kinds
`story`, `story-mode` and `saga`, listed in `earnRules.timesheet.exempt`) always pay their Merit, however they were
played: by hand, handed to Auto on the mat or in the pop-up, or watched or quick-filed on Story v2's board (both now
file a receipt, `app/story/story-bout-play.ts` `autoReceipt`). They are never charged to the Timesheet and never capped by it;
the payroll says "Story Mode: not counted against your daily Timesheet". The Clearance weights still apply, so unwatched
Auto in Story counts 10% toward the level and watched Auto by its speed. The simulator now treats Story as finite (about
320 bouts on a first play-through, `SESSION.storyBouts`); the typical player is unchanged, and a player who hands every
bout to Auto reaches Level 30 in 243 hours instead of 267.

**Story pays just under the Ladder (owner, Dec 13).** Story's event kinds carry an effort bonus of ×1.9
(`earnRules.eventMeritMultipliers`), so Story Mode bouts pay 849 Merit an hour toward the level at the typical Auto mix
(Ladder 878) and 929 played by hand (Ladder 979). Because Story is never charged to the Timesheet, the effort bonus pays
for effort: an Auto turn finished unwatched earns none of it (`earnRules.autoPlay.unwatchedEffortShare` 0, for every
mode), so a bout skipped to its result pays about what it did before the raise and hand play still out-levels Auto at
every day length (tests/career/clearance.test.mjs).

**Replays pay less (owner, Dec 12: "maybe 1 replay for 50% and then subsequent replays gain no merit").** Because Story
is exempt from the Timesheet, replaying a finished chapter must not be a Merit farm. The career counts each chapter's
finishes (`storyFinishes`; a won chapter bout in the Classic boards, a won boss in Story v2), and a chapter bout's Merit is
paid at `earnRules.storyReplay.meritShares[finishes so far]`: the first finish in full, the first replay at half, every
later replay at nothing (`[1, 0.5, 0]`). Tickets and stamps are unchanged; the chapter stays playable, and its card says
"Replay: half Merit" or "Replay: no Merit". A chapter won before the count existed is known to its mode and starts at one
finish. Watched Story v2 bouts now record their Ringside speed (and any part skipped as unwatched), so the watched-by-speed
weights apply to Story too.

## What counts toward your level (Dec 12)

The owner, Dec 12: **"Stretch the curve we want online playing to be prioritized for level increases."** Online
playing means playing the game yourself, as opposed to time away, offline sparring and Auto.

**Two numbers on the career.** `merit` is the Merit that counted toward the Clearance Level; every level, quarter
milestone, unlock and reward reads it, as before. `meritOnly` is Merit that was paid but did not count. Both are the
player's: Petty Cash (`engine/economy/shop.mjs`) is filled by lifetime Merit, the two added together. A payroll line carries
`counted` beside `merit`, and a payroll its `counted` and `meritOnly` totals (`engine/economy/collection.mjs` `countLines`,
`tally`, `credit`).

**The weights are data** (`content/packs.json` `earnRules.clearance.weights`; every Timesheet source must have one, so
a new way to earn without the player cannot pay until it says how much it counts):

| Source | Counts toward the level |
|---|---|
| Hand-played turns (`hand`) | 100% |
| Auto turns you watched at 1x (`watched`, `watchedBySpeed` 1) | 60% |
| Auto turns you watched at 2x (`watchedBySpeed` 2) | 30% |
| Auto turns you watched at 4x (`watchedBySpeed` 4) | 15% |
| Auto turns you skipped, a hidden tab, a relaunch (`unwatched`) | 10% |
| The Ladder's auto-battle (`ladder-auto`), auto-continue (`auto-continue`) | 10% |
| Sparring reports while away (`offline`) | 10% |
| The Paid Time Off bonus (`paid-time-off`) | 10% |
| Job Board fees, Quarterly Review, Ladder run commendations you fought, event grants, tickets converted | 100% |

A match's Merit is split by who played each turn (a hand turn earns 1/turns of the full Merit, an Auto turn
`allAutoMeritShare`/turns), so each line's hand, watched and unwatched parts are known; the unwatched part is what the
Timesheet charged and paid.

**Why these weights (measured, `node scripts/measure/progression-measure.mjs --away`).**

- *Watched Auto by speed: 60% at 1x, 30% at 2x, 15% at 4x* (the lead's call, Dec 12, after the first build left 4x
  out-levelling hand play). Watching at 2x or 4x plays a bout in half or a quarter of the time, so a flat weight let
  watching out-level playing (4x counted about 1,040 an hour against 646). Each Auto decision now records the speed it
  was watched at (the mat and the floating pop-up share the device's auto-speed setting; `EngineSession.watchSpeed`),
  the turn ledger keeps `watchedSpeeds` ({ [speed]: turns }, each turn at its fastest) on the receipt, the saved match keeps each Auto decision's speed (and whether it was unwatched) so a reload replays it as it was seen, not at the speed set now, and each turn
  counts at its speed's weight (a speed between listed ones counts as the slower one). Measured, a Quick Duel wholly on
  Auto counts 295, 273 and 255 an hour at 1x, 2x and 4x: under half of playing it, at every speed. Merit paid is
  unchanged.
- *Unattended 10%.* The Timesheet pays at most 750 Merit a day without the player, so at 10% it adds at most 75 a day
  toward the level: less per minute than hand play for any day of 10 minutes or more (tested at 10 to 180). At 20% a
  10-minute day of hand-offs would out-level playing. With 10% for sparring and Paid Time Off, the fitted totals put the
  45-minute player with time away on the owner's 100 hours (99.9 h) without a curve revision.
- *The hand-off gap* (decisions 257 and 263): a bout finished unwatched before `handOffFullCreditShare` (half) of its
  turns were played by hand counts and charges those hand turns as unwatched. Tapping one turn and skipping the rest now
  counts 104 Merit an hour toward the level (it was the full hand share before) and its Merit goes on the Timesheet.

**The curve, refit with time away (revision 3).** `fitCurve` now fits over the typical player with Paid Time Off and
sparring reports on (`FIT_AWAY`), who hands a quarter of their turns to Auto watched at 2x. With the speed weights that
player counts about 5% less than before, so the track is refit as `curveRevision` 3: Level 2 at 150 (the median new
player's second match), 5 at 1,400, 10 at 6,000, 20 at 30,600 and 30 at 80,400 (before 175, 1,550, 6,450, 32,100 and
84,000). The rewards at every level, the quarter milestones and the mode unlock levels are unchanged. Measured, the
median of eight simulated players, hours of their own play at 45 minutes a day:

| Level | Before (Dec 12 morning): no time away | Before: with both | Now: no time away | Now: Paid Time Off | Now: sparring | **Now: with both (fitted)** | Now: all on Auto, never away |
|---|---|---|---|---|---|---|---|
| 5 | 2.6 h | 1.8 h | 2.6 h | 2.6 h | 2.6 h | **2.4 h** | 11.5 h |
| 10 | 9.3 h | 5.4 h | 9.9 h | 9.7 h | 9.4 h | **9.3 h** | 38.8 h |
| 20 | 40.0 h | 24.0 h | 42.2 h | 41.2 h | 41.0 h | **39.8 h** | 118.3 h |
| 30 | 99.8 h | 60.9 h | 106.5 h | 103.9 h | 102.7 h | **100.3 h** | 266.7 h |

So a 45-minutes-a-day player with time away reaches Level 30 in about 100 hours of play again (it was 61), one with no
time away about 6 hours later, and one who stays in the app handing every bout to Auto still climbs (the daily
contracts and the Quarterly Review count in full) but about 2.7 times slower per hour than playing.

**Saves.** A career saved before this has no `meritOnly`: it reads as 0. A career on revision 2 moves once to
revision 3 (see "Nobody is demoted"): the same level and the same share of the way to the next, and the Merit the new
totals do not need is kept as Merit only, so its lifetime Merit and Petty Cash do not change and no level ever drops
(`tests/career/clearance.test.mjs`). Save codes carry `meritOnly` as `mo`; merging two devices keeps the larger `merit` and the
larger `meritOnly`, so a merge never mints either.

**What the player sees.** The payroll slip lists each line as "+90 Merit (68 toward level)" when part of it did not
count, then a strip (brass: toward the level; hatched: Merit only) headed "113 toward your level · 73 Merit only" and the
reason in plain words: "Counted for less than playing yourself: Auto turns you watched at 2× (30%), the Paid Time Off
bonus (10%) and Auto turns you skipped (10%). Merit only is still yours (it fills Petty Cash); it just does not move your
Clearance Level." A hand-played match says "All 240 Merit counts toward your level". The slip's meter moves by the
counted Merit. The level meter reads "7,027 / 8,050 Merit toward level" and, under the bar, "+203 Merit only: yours to
spend, not counted toward your level" (shorter on the compact meter). The "While you were out" sheet adds "Sparring
reports count 10% toward your level; the rest is Merit only, still yours to spend." Words: `app/career/clearance-words.ts`.

## Nobody is demoted: moving an older career

`levelTrack.curveRevision` is 3 (Dec 12; 2 was the Dec 11 track); a career saved on an earlier revision (none: revision
1) moves once, the first time it loads or is imported (`engine/economy/collection.mjs migrateCurve`), and is written back so
the move happens once:

- **Same level, same share of the way to the next.** A career halfway from old Level 8 to 9 is halfway from Level 8
  to 9 on the new track. Past old Level 30, the Merit past it is scaled by the new bonus spacing. Where the new track
  needs less Merit for that (revision 2 to 3), the rest is kept as Merit only: lifetime Merit never drops.
- **A floor.** `levelFloor` remembers the highest level ever held; the level shown and used anywhere is never below
  it, whatever the Merit says, and merging two copies keeps the higher floor.
- **Fighters and Bosses kept.** Everyone the old track had unlocked for the career stays unlocked (`keptRoster`),
  even fighters the new table places later (El Pollo Rojo moved from 2 to 17) or that are no longer starting fighters.
- **What it is paid.** Nothing. Lifetime Merit (Merit plus Merit only) stays exactly the same: a costlier track takes
  the rise out of Merit only as far as it goes, and the floor holds the level. Every level and quarter it already held
  counts as claimed, unpaid (bug hunt, Dec 2026: the old back pay and quarter catch-up minted tickets, Foil Sheets and
  Petty Cash). A record with no revision is read as this track's, with the milestones it already holds marked claimed.
- **Foil orders converted.** Unspent foil-order progress (a card that had reached the "filed" stamp, the cheap foil
  order price, in a finished series, not yet foil) converts at one Foil Sheet per three such cards, rounded up.
  Foils bought with tickets are kept and nothing is given back or taken.

## Quarter milestones and the reward table

Each level from 1 to 29 has `quarters` with rewards at 25%, 50% and 75% of the way to the next level. They pay once
each, in Merit order with the level-ups (`claimedQuarters` on the career, carried by save codes, bundles and cloud
sync; merges keep the union, so a reload or an import never pays twice). The meter (`app/career/level-meter.tsx`) is on the
Collection, Home, the Field Agent menu, the gate page and the payroll slip: three marks, filled once paid, and the
next reward in words.

- **25%**: a Foil Sheet (a small, real thing to spend).
- **50%**: something decent: a Booster Ticket (two at Levels 4 and 29) or, at 9, 14, 19 and 24, a Gold Star.
- **75%**: a keepsake that shows: a title (worn on the mat, seen by opponents), a card back or a mat frame.
- **Level-up**: the big moment, celebrated on its own screen after the payroll slip (`app/career/level-up-ceremony.tsx`):
  modes first, each with an "Open it" button, then fighters, Forge slots and Gold Stars, then the rest. Reduced
  motion: no stamp slam, no confetti, the same content at once.

Cosmetics placed on a quarter carry that position as their `level` in `content/cosmetics.json` (7.75 means Level 7,
three quarters of the way to 8), and unlock by the career's track position.

### The table (typical time: the median of eight simulated players, with time away, Dec 12)

| Level | Merit | Typical time | Level-up | 25% | 50% | 75% |
|---|---|---|---|---|---|---|
| 1 | 0 | start | **Quick Duel**, **Story Mode**, **The Corporate Ladder**, **The Fundamentals**, a Starter Kit, series Iron Wall, series Pressure Point, series Flow State, series Back-Room Armory, 1 Booster Ticket | 1 Foil Sheet | 1 Booster Ticket | title "New Hire" |
| 2 | 150 | 18 min | **Card Library**, **Collection**, 1 Booster Ticket, fighter Some guy named Steve, 1 Foil Sheet | 1 Foil Sheet | 1 Booster Ticket | title "Filed in Triplicate" |
| 3 | 450 | 54 min | **Personnel Files**, 1 Booster Ticket, fighter Coach Karen, 1 Foil Sheet, card back "Carbon Copy" | 1 Foil Sheet | 1 Booster Ticket | mat frame "Gold Diploma Frame" |
| 4 | 900 | 1.7 h | **Daily Bout**, series Counter Culture, 1 Booster Ticket, fighter Three Squirrels in One Gi, 1 Foil Sheet | 1 Foil Sheet | 2 Booster Tickets | title "Mailroom Regular" |
| 5 | 1,400 | 2.4 h | **Instant Replay**, The First Printing opens, a Starter Kit, 1 Booster Ticket, fighter Flaming Monk Dude Broski, 2 Foil Sheets, board token "Push Pin" | 1 Foil Sheet | 1 Booster Ticket | card back "Interoffice Envelope" |
| 6 | 2,150 | 3.5 h | **Kata Problems**, series Stockroom Hustle, 1 Booster Ticket, fighter Knuckleton the Brawler, 1 Foil Sheet | 1 Foil Sheet | 1 Booster Ticket | title "Desk Warrior" |
| 7 | 2,900 | 4.9 h | **The Card Forge**, 1 Booster Ticket, Forge slot 1, 1 Gold Star, 1 Foil Sheet, mat frame "Orange Diploma Frame" | 1 Foil Sheet | 1 Booster Ticket | title "Break Room Legend" |
| 8 | 3,700 | 5.9 h | **The Job Board**, series Combo Theory, 1 Booster Ticket, fighter Disco Dojo Dan, 1 Foil Sheet | 1 Foil Sheet | 1 Booster Ticket | title "Copy Room Contender" |
| 9 | 4,850 | 7.5 h | a Starter Kit, 1 Booster Ticket, fighter Baron von Backflip, 1 Foil Sheet | 1 Foil Sheet | 1 Gold Star | mat frame "Green Diploma Frame" |
| 10 | 6,000 | 9.3 h | **Case Files**, **Boss Blitz**, **Fight a Friend**, series Red Tape Riot, 2 Booster Tickets, fighter Glitterpunch, Boss Director Clipwell and the Three Staplers of Doom, 2 Foil Sheets, title "Certified Field Agent" | 1 Foil Sheet | 1 Booster Ticket | title "Expense Report Survivor" |
| 11 | 7,550 | 11.1 h | 1 Booster Ticket, fighter Venue Val, 1 Foil Sheet, board token "Fountain Pen" | 1 Foil Sheet | 1 Booster Ticket | card back "Graph Paper" |
| 12 | 9,400 | 13.4 h | 1 Booster Ticket, fighter Master Mimen, Forge slot 2, 1 Gold Star, 1 Foil Sheet | 1 Foil Sheet | 1 Booster Ticket | mat frame "Purple Diploma Frame" |
| 13 | 11,300 | 15.9 h | 1 Booster Ticket, fighter Miss Direction, Boss Chief Inspector Buffer, 1 Foil Sheet | 1 Foil Sheet | 1 Booster Ticket | title "Middle Management Material" |
| 14 | 13,300 | 18.9 h | 1 Booster Ticket, fighter Honorable Trash Panda, 1 Foil Sheet | 1 Foil Sheet | 1 Gold Star | title "Stapler Sensei" |
| 15 | 15,600 | 21.9 h | **The Quarterly Review**, 2 Booster Tickets, 2 Foil Sheets, card back "Red Tape" | 1 Foil Sheet | 1 Booster Ticket | mat frame "Blue Diploma Frame" |
| 16 | 18,400 | 24.7 h | 1 Booster Ticket, fighter Sir Kixalot, Boss Chairman Foldwell, 1 Foil Sheet | 1 Foil Sheet | 1 Booster Ticket | title "Red Pen Ronin" |
| 17 | 21,200 | 28.3 h | 1 Booster Ticket, fighter El Pollo Rojo, Forge slot 3, 1 Gold Star, 1 Foil Sheet, board token "Hole Punch" | 1 Foil Sheet | 1 Booster Ticket | card back "Legal Pad" |
| 18 | 24,200 | 31.9 h | 1 Booster Ticket, fighter Ronin Reroll, 1 Foil Sheet | 1 Foil Sheet | 1 Booster Ticket | title "Water Cooler Champion" |
| 19 | 27,400 | 35.9 h | 1 Booster Ticket, fighter Librarian Lin, Boss Madam Misdemeanor, 1 Foil Sheet | 1 Foil Sheet | 1 Gold Star | mat frame "Red Diploma Frame" |
| 20 | 30,600 | 39.8 h | 2 Booster Tickets, fighter Boo-Fu, 2 Foil Sheets, card back "Brass Seal" | 1 Foil Sheet | 1 Booster Ticket | title "Quarterly Overachiever" |
| 21 | 34,700 | 44.6 h | 1 Booster Ticket, fighter Blurred Monk, 1 Foil Sheet | 1 Foil Sheet | 1 Booster Ticket | title "Senior Associate of Pain" |
| 22 | 38,900 | 49.8 h | 1 Booster Ticket, fighter Ink Fist, Forge slot 4, 1 Gold Star, 1 Foil Sheet | 1 Foil Sheet | 1 Booster Ticket | title "Notarised Menace" |
| 23 | 43,200 | 54.9 h | 1 Booster Ticket, fighter Margo Two-Forms, 1 Foil Sheet | 1 Foil Sheet | 1 Booster Ticket | mat frame "Brown Diploma Frame" |
| 24 | 47,900 | 60.4 h | 1 Booster Ticket, fighter Doodle Bopper, Boss Archive of Practical Fighting Wisdom, 1 Foil Sheet, board token "Gilt Crane" | 1 Foil Sheet | 1 Gold Star | title "Keeper of the Good Stapler" |
| 25 | 52,800 | 65.7 h | 2 Booster Tickets, 2 Foil Sheets, card back "Classified" | 1 Foil Sheet | 1 Booster Ticket | title "Regional Hero" |
| 26 | 57,700 | 71.8 h | 1 Booster Ticket, fighter Custodian Kwon, 1 Foil Sheet | 1 Foil Sheet | 1 Booster Ticket | title "Department Legend" |
| 27 | 63,000 | 79.3 h | 1 Booster Ticket, fighter Late Bell Lee, Forge slot 5, 1 Gold Star, 1 Foil Sheet | 1 Foil Sheet | 1 Booster Ticket | card back "Gilt Ledger" |
| 28 | 68,400 | 85.3 h | 1 Booster Ticket, fighter Janitor Joe, 1 Foil Sheet | 1 Foil Sheet | 1 Booster Ticket | title "Chairman of the Bored" |
| 29 | 74,300 | 93.0 h | 1 Booster Ticket, fighter Sensei Ducktape, 1 Foil Sheet | 1 Foil Sheet | 2 Booster Tickets | title "One Signature from Black" |
| 30 | 80,400 | 100.3 h | 3 Booster Tickets, fighter The Crash Test Dummy, Examiner (coming soon), fighter Alice, Examiner (coming soon), fighter Bob, Examiner (coming soon), fighter Formless, Examiner (coming soon), 2 Gold Stars, 3 Foil Sheets, mat frame "Black Diploma Frame", title "Licensed Black Diploma" | - | - | - |

## What players care about (the lead's view, asked by the owner)

Most players care little about cosmetics nobody else sees, and a lot about new fighters and cards, power they earned
(Gold Stars, Forge slots), new modes and story, and cosmetics that show an achievement to others. So the table leads
with fighters (a new one at most levels), modes and Forge power at the level-ups; the quarter keepsakes are the
visible kind (titles worn on the mat, card backs and mat frames opponents see). Victory poses from the fighter sprite
packs and foil treatments are the next visible collectibles to add when their art exists; the reward kinds are ready
(`cosmetic` with an id), so they are data-only additions.

## Audit: every progression reward, before and after

| Reward | Before (origin/main, Dec 11) | Now |
|---|---|---|
| Clearance Levels | 30; Level 30 at 14,500 Merit | 30; Level 30 at 80,400 Merit (84,000 on Dec 11) |
| Milestones | 30 level-ups | 30 level-ups and 87 quarter milestones |
| Mode unlocks | none (every mode open) | 16 modes: 4 from the start, 12 by level |
| Fighters (41) | 12 starting, 21 by level (2 to 22), 8 by finishing a series | 8 starting, 25 by level (2 to 29), 8 by series; 4 examiners reserved at 30 |
| Bosses (10) | 5 starting, 5 by level (3, 6, 9, 13, 17) | 5 starting, 5 by level (10, 13, 16, 19, 24) |
| Booster series | 8 (4 at the start, 4 by level) | the same |
| Starter Kit choices | 3 | 3 |
| Booster Tickets on the track | 36 | 36 at level-ups and 27 at the halfway marks |
| Foil Sheets | none (foils cost tickets) | 36 at level-ups and 29 at the quarter marks, plus events |
| Gold Stars | 6 (Levels 8, 12, 16, 22, 26, 30) | 11 (7 at level-ups, 4 at halfway marks) |
| Forge slots | 5 (Levels 1, 5, 10, 15, 20) | 5 (Levels 7, 12, 17, 22, 27) |
| Titles | 3 by level, 6 by other feats | 22 by level or quarter, 6 by other feats |
| Card backs | 5 by level, 3 by feats | 9 by level or quarter, 3 by feats |
| Mat frames | 3 by level, 2 by feats | 9 by level or quarter, 2 by feats |
| Board tokens | 10 (6 starting, 4 by level) | the same |
| Diplomas | 9 (by level) | the same |
| Foils | 8% a booster card; foil packs (5 foils, a ticket each) for a finished series; foil orders (3 tickets, 1 once stamped) | 2% a booster card; one Foil Sheet = one foil from the whole catalog; the Gold Seal stamp |
| Victory poses, foil treatments | none as rewards | none yet (see above) |

## Foil Sheets

- `boosterRules.foil.draw`: the currency (`foil-sheet`, named "Foil Sheet" / "Foil Sheets" in
  `earnRules.currencies`), the cost (1) and the weights (every card 1, plus 3 if owned, plus 2 if played in a match
  that pays). The pool is every collectible card of both printings not yet held in foil. The draw is rolled from the
  profile's seed and pack serial, so the same save always draws the same card, and is recorded in the pack history
  (`kind: "foil-draw"`) so merges keep it.
- One place to draw: the Collection's "Draw a foil" desk, with the sheet count and how many foils are still to find.
  The card flips and shines (a plain fade under reduced motion), then names itself, with "Draw another".
- A card's dossier says whether it is held in foil and how foils are earned now; there is no preview of a foil you
  do not own.
- **For other teams.** Foil Sheets are an ordinary wallet currency: a shop can sell them, and any mode can grant them
  through data with `careerStore.grantRewards({ receiptId, mode, rewards: [{ kind: "foil-sheet", count: 1 }] })`
  (once per receipt id; Booster Tickets, Ticket Stubs and Merit work the same way).

## Files

- Data: `content/packs.json` (`levelTrack.levels[].quarters`, `curveRevision`, `previousRevisions`, `foil.draw`),
  `content/modes.json`, `content/cosmetics.json`; checked by `scripts/check/check-packs.mjs`.
- Rules: `engine/economy/collection.mjs` (levels, floor, quarters, migration, the draw, grants), `app/play/mode-unlocks.ts`.
- Screens: `app/play/mode-gate.tsx`, `app/career/level-meter.tsx`, `app/career/level-up-ceremony.tsx`, `app/collection/foil-draw.tsx`, and the
  Collection, Home, Play, payroll and navigation.
- Tests: `tests/career/progression.test.mjs` (gates, grandfathering, no demotion, quarters paid once after a reload and an
  import, invite links, the table, the draw, the curve), with `tests/career/career.test.mjs` and `tests/collection/packs-data.test.mjs`.
