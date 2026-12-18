# Auto pacing: a case study

The owner (Dec 17): **"STOP PENALIZING AUTO."** Leveling on the Ladder with Auto must not take days. The target is
"a level-up on Auto in a reasonable single play session", but the owner wasn't sure what length that should be and
asked for a case study first (clarification, Dec 18).

This document measures today's numbers, compares them with how other games pace auto and idle play, proposes three
targets and recommends one. It changes no economy code: the Auto-and-economy lane builds the chosen target once the
lead has reviewed it.

Every number below comes from `node scripts/measure/auto-pacing-measure.mjs --all`. The script files every simulated
bout through the real payout code (`engine/economy/collection.mjs` reading `content/packs.json`), the same way the
mat, the Ladder's auto-battle, Story's Ringside and the run commendation do. Only bout lengths and win rates are
assumptions; they are listed in the script's `WAYS` with a source for each. The proposals are applied to a copy of
`packs.json` inside the script, so the game itself is untouched.

## The short version

- **Auto on the Ladder takes days today, whether you watch it or not.** At Level 10, one level-up takes about 67
  minutes by hand. On Auto it takes 21 daily sessions (about 20 hours of play). Two rules combine to cause this:
  - every Ladder auto-battle, watched or not, is charged to the 750-a-day Timesheet;
  - it counts only 10% toward the level.

  As a result, Auto can add at most 75 Merit a day toward your level. Watching the reel earns exactly what skipping
  it does.
- **Hand play on the Ladder is already fast.** At 1,330 Merit an hour toward the level, it is the quickest way to
  level. Even so, a single level-up costs more than one hour of it from Level 10 on, and 2.7 hours at Level 20. So
  "a level-up in one session" is out of reach after the early levels, even by hand, unless the back half of the curve
  gets cheaper.
- **The fix is one rule: Auto pays by the minute, and watched Auto counts in full.** A Ladder reel plays a bout in
  about a minute; a bout by hand takes about seven. So instead of paying 60% of a hand bout's Merit per bout and
  counting a tenth of it, Auto pays a fixed share of hand play's Merit per minute, and all of it counts. Skipping still
  pays, but less, and it runs on the clock.
- **Recommendation: Target B, "A level an evening".** With B:
  - watched Ladder Auto earns 78% of hand play's level progress per minute;
  - unwatched Auto earns 34%, up to one hand session's worth a day;
  - no level costs more than 1,800 Merit.

  A level-up on watched Auto then takes under 50 minutes through Level 5, and 93 to 105 minutes (one evening) at every
  level after that. Hand play stays about 1.3 times faster.

  The curve cap shortens the typical path to Level 30 from about 95 hours to about 48. That is the owner's call (see
  "Questions for the owner"). B's Auto changes can ship without it: the "B without the curve cap" column shows what
  that gives.

## 1. How Auto works today

### What a level costs (`content/packs.json` `levelTrack`, curve revision 3)

| Level-up | 1→2 | 5→6 | 10→11 | 20→21 | 29→30 | Past 30 (a ticket and a Foil Sheet) |
|---|---|---|---|---|---|---|
| Merit toward the level | 150 | 750 | 1,550 | 4,100 | 6,100 | 6,500 each |

The typical 45-minute-a-day player (`scripts/measure/progression-measure.mjs`, time away on) reaches Level 5 in 2.0
hours of play, Level 10 in 8.0, Level 20 in 37.4 and Level 30 in 95 (main after PR #62, whose Story ×1.9 effort
bonus made Story by hand faster; before it, 2.4 / 9.3 / 39.8 / 101).

### Every Auto cut, and its size

| Cut | Where | Size today |
|---|---|---|
| The Timesheet | `earnRules.timesheet`, `engine/economy/timesheet.mjs` | One shared allowance of 750 Merit a day for everything earned without the player: unwatched mat turns, the Ladder's auto-battle, auto-continue, Quarterly Review coaching, and sparring (at most a third of the allowance). Unused allowance banks for 3 days. **The Ladder's auto-battle is charged in full even when you watch its reel** (`app/ladder/ladder-auto-battle.ts`, `fileResult(receipt, "ladder-auto")`). Story is exempt. |
| Toward-the-level weights | `earnRules.clearance` | Hand play 100%. Auto you watch on the mat counts by speed: 60% at 1x, 30% at 2x, 15% at 4x. The Ladder's auto-battle, auto-continue, unwatched turns, sparring and the Paid Time Off bonus count 10%. The rest of what they pay is "Merit only". |
| Ladder auto-battle table | `earnRules.tables` `auto-battle` | Pays 60% of a bout's Merit, with no bonuses, no Ladder effort ×1.5, no tickets and no card stamps. A Certified win pays 60, of which 6 counts toward the level. |
| Auto on the mat | `earnRules.autoPlay` | A bout played wholly by Auto pays 75% (the rate scales in a straight line with turns played by hand). Tickets and stubs need at least half the turns played by hand. |
| The hand-off cap | `clearance.handOffFullCreditShare` 0.5 | If a bout finishes unwatched before half its turns were played by hand, those hand turns also count and charge as unwatched. |
| Effort bonus | `payroll.mjs`, `eventMeritMultipliers` | The Ladder's ×1.5 effort and the day's bonuses (first win, belt promotions) are dropped on the auto-battle table. Since PR #62 (decision 436), `autoPlay.unwatchedEffortShare` is 0: an unwatched Auto turn earns none of its share of the effort bonus anywhere, and Story's bouts carry an effort bonus of ×1.9. |
| Rivalry half credit | PR #62 (`content/scoring.json` `knockout-filed` `autoWeight` 0.5) | A K.O. from a match mostly played by Auto files as half a K.O. It is cosmetic: Rivalry pays no currency. |
| Job Board | `engine/economy/wallet.mjs` | The contract fee is scaled by the same Auto rate (75% to 100%), and its counted share uses the toward-the-level weights. The fee is **not** charged to the Timesheet. The bonus-clause stub pays only when played by hand. |
| Hiring Round | `earnRules.ideas` `hiring-round` | 85 Merit a hire. The first 3 runs a day pay in full, later runs at 50%. This is not an Auto cut; it applies to everyone. |
| Grudge matches | `ladder-auto-battle.ts` | Unpaid and unskippable, by design (the owner keeps this). |
| Offline sparring, Paid Time Off | `earnRules.timesheet.sources.offline`, `paidTimeOff` | Sparring takes at most a third of the Timesheet. Paid Time Off banks 10 Merit an hour away (up to 720), and its bonus counts 10%. |

### Minutes of play per level-up today (60-minute sessions, one a day)

"Sessions" is how many daily sessions the level-up spans. The last column shows Merit counted toward the level, then
Merit paid, in one fresh-day session at Level 10.

| Way | L1→2 (150) | L5→6 (750) | L10→11 (1,550) | L20→21 (4,100) | L30→bonus (6,500) | Counted / paid a session |
|---|---|---|---|---|---|---|
| Ladder, by hand | 7 min | 34 min | 67 min (2) | 2.7 h (3) | 4.0 h (5) | 1,330 / 1,330 |
| **Ladder, Auto watched** (reel at 1x) | 68 min (2) | 10.0 h (11) | **20.1 h (21)** | 54.9 h (55) | 87.9 h (88) | **75 / 750** |
| Ladder, Auto unwatched (auto-continue) | 2.0 h (3) | 10.0 h (11) | 20.0 h (21) | 55.0 h (55) | 88.0 h (88) | 75 / 750 |
| Story, by hand | 11 min | 53 min | 116 min (3) | 4.7 h (6) | 6.1 h (7) | 708 / 708 |
| Story, Auto watched (Ringside 2x) | 24 min | 2.0 h (2) | 4.4 h (5) | 12.3 h (13) | 18.9 h (19) | 357 / 1,204 |
| Story, Quick-file (unwatched) | 11 min | 53 min | 115 min (2) | 5.0 h (6) | 8.0 h (9) | 849 / 7,883 |
| Quick Duel, by hand | 9 min | 72 min (2) | 2.7 h (3) | 7.0 h (8) | 9.9 h (11) | 530 / 530 |
| Quick Duel, Auto watched at 2x | 32 min | 2.5 h (3) | 5.8 h (6) | 16.4 h (17) | 25.1 h (26) | 280 / 937 |
| Quick Duel, handed to Auto (background) | 66 min (2) | 9.0 h (10) | 19.0 h (20) | 52.0 h (52) | 82.0 h (82) | 80 / 750 |

What this shows:

1. **Watched Ladder Auto is the worst way to level, and watching changes nothing.** It is 18 times slower than the
   Ladder by hand. The 750-a-day Timesheet caps it, and watching the reel isn't exempt.
2. **The Ladder by hand is the fastest way to level** (1,330 an hour, 2.5 times Quick Duel). It sets the bar
   any Auto target is measured against.
3. **Story's Quick-file levels faster than Story by hand** (849 against 708 a session; before PR #62's Story
   effort bonus, the gap was wider). Story is exempt from the Timesheet, and a skipped bout takes seconds. What bounds it is that Story is finite: about 320 bouts, and
   a replay pays half once and then nothing. None of the proposals change this. It is flagged for the Story lane.
4. **Past Level 10, a level-up takes more than one session even by hand.** So "one session per level on Auto" at
   Level 20 or 30 requires cheaper late levels, not just better Auto.

## 2. How other games pace auto and idle play

General patterns from the genre, from general knowledge (no web research):

- **Auto pays in full, and something other than attention is the gate** (gacha RPGs such as Raid: Shadow Legends,
  Summoners War, Epic Seven). Auto-battle earns the same as manual play. The limit is energy or stamina per day, and
  manual play only wins when the fight is hard enough that Auto loses.
- **Sweep or skip once you've proven it** (Pokémon Masters EX, Honkai: Star Rail, Arknights). A stage you've
  cleared perfectly can be swept instantly for the full reward, still paid for with the same energy. Skipping the time
  is a reward for mastery, not a loophole.
- **Idle income is time-gated and capped** (AFK Arena, Melvor Idle, Cookie Clicker). Offline or idle progress
  accrues on the real clock at a lower rate than active play (often 10% to 50%), and the bank stops filling after 8
  to 24 hours. So checking in pays, but grinding a tap loop doesn't.
- **Active play gets a multiplier, not exclusivity** (RuneScape's active skilling against AFK methods). Engaged
  play earns about 1.5 to 3 times the AFK rate, and AFK still feels like progress.
- **Level pacing in mobile live ops.** A level-up lands in the first session. Mid-game there is a level-up every 1 to
  3 sessions, with smaller rewards in between (this game's quarter milestones). The late game slows down, but it is
  rarely "days of play for one level".

What carries over to Paper-Fu:

- **Pay by the minute.** A Ladder reel lasts about a minute and a hand bout about seven. Paying per bout makes Auto
  either a farm or worthless, and today's numbers swing between the two. A fixed share of hand play's rate per minute
  is fair at every speed.
- **Watching is engagement.** Charging a watched reel to the idle cap is the one rule no genre comparison supports.
- **Idle runs on the clock and is capped by the day,** not by tapping speed.
- **Hand play keeps a 1.3 to 3 times edge.** That is how "Auto feels good" and "hand play still wins" fit together.

## 3. Three targets

Each target is a rule, not a set of hand-picked weights. The script derives the exact data that delivers each one
from the real payout code (`calibrate`), so the economy lane gets numbers to put straight into `content/packs.json`.
The proposals share two rules:

- **Watched Auto counts in full; Auto pays by the minute.** A watched Ladder reel files under a new Timesheet-free
  source, `ladder-watched`, that counts 100% toward the level. The auto-battle table's pay share drops, so a minute of
  watching earns the target share of a minute of hand play. On the mat, watched Auto counts 100% at 1x, 50% at 2x and
  25% at 4x: equal per minute at every speed.
- **Unwatched Auto runs on the clock.** A background or auto-continue bout files when its reel would have finished at
  1x (about 0.7 minutes on the Ladder and 1.2 minutes for a Quick Duel), instead of at once. It counts the target share
  per minute, up to one hand session's worth a day. The Timesheet stays as that daily cap, raised, with a share per
  source. Story's Quick-file stays a skip at today's 10% (Story is finite and exempt).

| | Today | A. No more days | **B. A level an evening** | B without the curve cap | C. A level a sitting |
|---|---|---|---|---|---|
| Watched Auto, level progress per minute, % of hand | Ladder 6%, mat 53% (2x) | 50% | **80%** | 80% | 90% |
| Unwatched Auto, % of hand per minute | about 5% | 20% | **35%** | 35% | 50% |
| Auto-battle table pay share (Ladder reel) | 0.6 | 0.10 | **0.15** | 0.15 | 0.17 |
| `ladder-watched` weight (new source, not on the Timesheet) | (charged as ladder-auto at 0.1) | 1 | **1** | 1 | 1 |
| `ladder-auto` / `auto-continue` weight | 0.1 | 0.297 | **0.346** | 0.346 | 0.436 |
| Mat all-Auto pay share (`allAutoMeritShare`) | 0.75 | 0.5 | **0.8** | 0.8 | 0.9 |
| Mat `watchedBySpeed` 1x / 2x / 4x | 0.6 / 0.3 / 0.15 | 1 / 0.5 / 0.25 | **1 / 0.5 / 0.25** | 1 / 0.5 / 0.25 | 1 / 0.5 / 0.25 |
| Mat `unwatched` weight | 0.1 | 0.047 | **0.052** | 0.052 | 0.066 |
| Timesheet a day: Ladder unwatched / mat unwatched (Merit paid) | 750 shared | 900 / 2,250 | **1,350 / 3,550** | 1,350 / 3,550 | 2,300 / 6,000 |
| Unwatched Auto runs on the clock | no (finishes at once) | yes | **yes** | yes | yes |
| Most Merit any level costs | 6,100 (6,500 past 30) | unchanged | **1,800** | unchanged | 1,200 |
| Level 30 at | 80,400 | 80,400 | **41,750** | 80,400 | 30,000 |
| Typical player to Level 5 / 10 / 20 / 30 (hours) | 2.0 / 8.0 / 37.4 / 95 | 2.0 / 8.0 / 37.6 / 96 | **2.0 / 7.6 / 27.8 / 48** | 2.0 / 7.6 / 36.0 / 92 | 1.9 / 7.6 / 21.0 / 34 |

The mat's unwatched weight drops in every proposal, and the bout now runs on the clock, but the daily room grows three
to eight times, so Merit per day rises while the share counted per Merit falls. A Quick Duel handed to Auto levels
about as fast as today under A (19.9 h at Level 10 against 19.0), twice as fast under B (10.0 h) and four times as
fast under C (4.6 h).
The typical player's hours barely move under A or B without the cap: that simulated player hands only a quarter of
their turns to Auto, and only on the mat.

### Minutes per level-up under each target (60-minute sessions)

**A. No more days** (curve unchanged):

| Way | L1→2 | L5→6 | L10→11 | L20→21 | L30→bonus | Counted / paid a session |
|---|---|---|---|---|---|---|
| Ladder, by hand | 7 min | 34 min | 67 min | 2.7 h | 4.0 h | 1,330 / 1,330 |
| Ladder, Auto watched | 14 min | 68 min | 2.3 h | 5.9 h | 9.5 h | 687 / 687 |
| Ladder, Auto unwatched | 34 min | 2.8 h | 5.7 h | 15.2 h | 24.3 h | 267 / 897 |
| Quick Duel, Auto watched at 2x | 27 min | 2.3 h | 5.0 h | 14.3 h | 22.1 h | 317 / 620 |

**B. A level an evening** (recommended):

| Way | L1→2 (150) | L5→6 (750) | L10→11 (1,550) | L20→21 (1,800) | L30→bonus (1,800) | Counted / paid a session |
|---|---|---|---|---|---|---|
| Ladder, by hand | 7 min | 34 min | 67 min | 80 min | 74 min | 1,330 / 1,330 |
| **Ladder, Auto watched** | **10 min** | **46 min** | **93 min** | **105 min** | **103 min** | **1,031 / 1,031** |
| Ladder, Auto unwatched | 18 min | 98 min | 3.4 h | 4.0 h | 4.0 h | 449 / 1,346 |
| Story, by hand | 11 min | 53 min | 116 min | 116 min | 105 min | 708 / 708 |
| Story, Auto watched (2x) | 12 min | 66 min | 2.5 h | 3.1 h | 2.4 h | 640 / 1,276 |
| Story, Quick-file | 11 min | 53 min | 115 min | 2.3 h | 2.2 h | 849 / 8,344 |
| Quick Duel, by hand | 9 min | 72 min | 2.7 h | 3.1 h | 2.5 h | 530 / 530 |
| Quick Duel, Auto watched at 2x | 14 min | 90 min | 3.2 h | 4.0 h | 3.5 h | 496 / 992 |
| Quick Duel, handed to Auto | 54 min | 4.7 h | 10.0 h | 11.5 h | 11.6 h | 165 / 3,550 |

**B without the curve cap** (B's Auto changes on today's curve):

| Way | L1→2 | L5→6 | L10→11 | L20→21 | L30→bonus |
|---|---|---|---|---|---|
| Ladder, by hand | 7 min | 34 min | 67 min | 2.7 h | 4.0 h |
| Ladder, Auto watched | 10 min | 46 min | 93 min | 3.8 h | 6.2 h |
| Ladder, Auto unwatched | 18 min | 98 min | 3.4 h | 9.0 h | 14.4 h |

**C. A level a sitting:**

| Way | L1→2 | L5→6 | L10→11 (1,200) | L20→21 (1,200) | L30→bonus (1,200) | Counted / paid a session |
|---|---|---|---|---|---|---|
| Ladder, by hand | 7 min | 34 min | 54 min | 54 min | 54 min | 1,330 / 1,330 |
| Ladder, Auto watched | 9 min | 42 min | 66 min | 64 min | 59 min | 1,169 / 1,169 |
| Ladder, Auto unwatched | 16 min | 69 min | 109 min | 109 min | 110 min | 634 / 1,527 |

### The hand-versus-Auto gap

Minutes per level-up at Level 10, and the multiple by which hand play is faster:

| | Today | A | **B** | C |
|---|---|---|---|---|
| Ladder by hand | 67 min | 67 min | 67 min | 54 min |
| Ladder Auto watched | 20.1 h (18× slower) | 2.3 h (2.0×) | **93 min (1.4×)** | 66 min (1.2×) |
| Ladder Auto unwatched | 20.0 h (18×) | 5.7 h (5.1×) | **3.4 h (3.0×)** | 109 min (2.0×) |
| Quick Duel by hand vs Auto watched at 2x | 2.7 h vs 5.8 h (2.1×) | 2.7 h vs 5.0 h (1.9×) | **2.7 h vs 3.2 h (1.2×)** | 2.3 h vs 2.3 h (1.0×) |

## 4. Recommendation: B, "A level an evening"

- **It meets the owner's ask as stated.** A level-up on watched Ladder Auto takes under an hour through Level 5, and
  93 to 105 minutes (one evening) from Level 10 to past Level 30. It never takes days. A takes 3 to 10 sessions
  from Level 10 up, which is still "days".
- **Hand play still wins, clearly.** On the Ladder it levels about 1.3 to 1.4 times faster than watched Auto (1.2 times on Quick Duel) and 3 times faster
  than unwatched. C closes the watched gap to 1.1 to 1.2 times, which makes hand play feel optional. That cuts against
  decision 268 ("online playing prioritized").
- **The payroll gets simpler.** Watched Auto shows "all of it counts toward your level", with no hatched "Merit only"
  strip. The split remains only for Auto you didn't watch.
- **It closes the remaining farms by design.** Unwatched Auto runs on the clock and is capped by the day. Once it
  does, the hand-off cap (`handOffFullCreditShare`) can probably be retired: tapping one turn and skipping no longer
  finishes a bout faster than a minute. The economy lane should confirm that with this script before removing it.
- **It keeps the first ten levels exactly as they are.** The cap only touches levels that cost more than 1,800 Merit
  (the step from Level 11 to 12 and every one after), so mode unlocks, the first-session level-up and the early reward rhythm are unchanged.

### Old versus new numbers (B), for the economy lane

| Data (`content/packs.json`) | Old | New |
|---|---|---|
| `earnRules.timesheet` daily room | 750 a day, shared by every source | a room per source (`dayShare` of a 5,150 `dailyMerit`): `ladder-auto` and `auto-continue` share 1,350, `unwatched` 3,550, `offline` keeps today's 250 |
| New Timesheet-free source for a watched Ladder reel | (charged as `ladder-auto`) | `ladder-watched`, weight 1, not charged |
| `earnRules.tables` `auto-battle` `meritShare` | 0.6 | 0.15 (all counted when watched) |
| `earnRules.clearance.weights` `ladder-auto`, `auto-continue` | 0.1 | 0.346 |
| `earnRules.clearance.weights` `unwatched` | 0.1 | 0.052 (Story's Quick-file keeps 0.1) |
| `earnRules.clearance.watchedBySpeed` 1x / 2x / 4x | 0.6 / 0.3 / 0.15 | 1 / 0.5 / 0.25 |
| `earnRules.autoPlay.allAutoMeritShare` | 0.75 | 0.8 |
| Level costs (`levelTrack.levels[].meritTotal`) | the steps from Level 11 up cost 1,850 to 6,100 each | no level costs more than 1,800; Level 30 at 41,750 |
| `levelTrack.afterFinalLevel.meritPerReward` | 6,500 | 1,800 |
| Unwatched Auto | files at once | files on the clock (its reel's length at 1x) |
| Rivalry half credit (PR #62) | half a K.O. | keep: cosmetic, pays nothing, and the owner asked for Auto to feel good, not for Rivalry to change |
| Job Board on Auto | fee × Auto rate | unchanged (the fee follows the new `allAutoMeritShare`, so an all-Auto contract pays 80% instead of 75%) |
| Hiring Round daily cap | 3 full-pay runs, then half | unchanged: it is not an Auto cut (the economy lane owns it) |
| The hand-off cap | 0.5 | keep until the economy lane re-measures with on-the-clock filing, then retire if the sim agrees |

Per-bout Merit on the Ladder's reel drops from 60 to 15. Per hour, a watched Ladder run pays about 1,030 Merit, all of
it counted, against today's 750 a day with 75 counted. The reel's payroll line should say so in words ("Auto pays by
the minute: 15 Merit, all toward your level") so the smaller per-bout number doesn't read as a nerf.

## What this study did not verify

- **Bout lengths on the mat are assumptions.** Quick Duel at 9 minutes by hand and Auto at 1x taking as long as hand
  play both come from `progression-measure.mjs` `SESSION`; neither has been timed in a browser. The Ladder numbers
  rest on the measured reel length (41 beats, about 40 s at 1x, from 952 seeded bouts over 40 runs) and on
  `docs/ladder-balance.md`'s seven minutes for a hand bout. If mat Auto at 1x is really about 3 minutes a bout, the
  mat weights by speed still hold, because they are relative, but `allAutoMeritShare` should be re-derived.
- **Mixed play and the daily modes** (the Daily Bout, Job Board contracts, the Quarterly Review) aren't in the
  per-level-up tables, which play one way at a time. The typical-player row covers them.
- **PR #62 merged while this study was open.** Every table here is re-measured on main after it. Its Story ×1.9
  effort moved the Story rows and the typical player's hours (Level 30 from 101 h to 95 h). The Ladder and Quick Duel
  rows, which drive the recommendation, did not move.
- **On-the-clock filing for unwatched Auto is a design**, not something the game does today. The numbers model a
  background bout that takes its reel's length.

## Questions for the owner

1. **The curve cap.** Target B makes no level cost more than 1,800 Merit, which brings Level 30 from about 95 hours
   of typical play to about 48. It is the only way a level-up at Level 20+ fits in an evening, by hand or on Auto.
   Without the cap, B's Auto changes still end "days" on Auto: 93 minutes at Level 10, but 3.8 hours at Level 20 and
   6.2 at 30. Conservative default if unanswered: ship B's Auto changes now and hold the cap.
2. **What a "session" is.** These tables use 60 minutes. At 30-minute sessions, B's watched Ladder level-up at Level
   10 takes four sessions. Hitting one 30-minute session per level would need C's 1,200 cap or lower, which shortens
   Level 30 to about 36 hours.
