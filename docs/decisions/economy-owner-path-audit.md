# The owner-path pay audit (December 2026)

Owner priority B, proving it: "not penalized for Auto". On today's main (#404, #420, #423 with #411, #436), one
30-minute session is played four ways, seeded, through the real Story engine and the real payroll
(`scripts/measure/owner-path-audit.mjs`). Story plays the live chapters in order from a Level 10 career: the engine's autopilot
makes the board's choices, each bout is played out on the seeded bout engine from the run's own setup (its result,
won or lost, goes back to the run), and every bout files the receipt the game files for it. The same seeded bout gives
the same result on every way; by hand it is modelled as the result the computer reached. A bout by hand takes 9 minutes
(progression-measure's matchMinutes); on Auto it takes its own reel's seconds at the speed watched (timed as the reel
times itself). Every Story bout also takes 1.5 minutes of board play. The Ladder row is
auto-pacing-measure's chain way.

## One 30-minute session

| Way | Bouts | Merit | Level progress | Tickets | Gold Stars | The same bout by hand: Merit/Tickets apart, level apart |
|---|---|---|---|---|---|---|
| (a) Story on Auto, watched at 1× | 15 | 2,353 | 2,353 | 14 | 40 | 0, 0 |
| (b) Story on Auto, watched at 2× | 17 | 2,659 | 1,526 | 16 | 40 | 0, 87 |
| (c) Story by hand | 2 | 356 | 356 | 2 | 8 | — |
| (d) Ladder auto-continue, watched at 1× | 76 | 1,229 | 659 | 0 | 0 | — |
| Ladder by hand, for (d) | 4 | 690 | 690 | 4 | 0 | — |

## Rules, decided by the lead (Dec 22), and where each is pinned

| # | Rule | Holds | Pinned in |
|---|---|---|---|
| OPA-1 | **Story pays per bout.** Every Story bout on Auto, watched at 1×, pays exactly what the same bout pays by hand: Merit, level progress and Tickets. A chapter's Gold Stars do not depend on how its bouts were played. At 2× or 4× only level progress counts by the time watched (#404); everything else is in full. | Yes: 0 apart on every bout at 1×. At 2×, Merit and Tickets are 0 apart and level progress is lower. | `tests/career/owner-path-audit.test.mjs` |
| OPA-2 | **Story is bounded by its content, not by time.** Per 30 minutes, Story on Auto levels much faster than by hand (6.6× here): a bout on Auto is a half-minute reel, a bout by hand is 9 minutes. That is accepted. What bounds Story is its content: each fight pays its wins and its losses each in full once, then half once (#420). One docket play-through of the live chapters is 4,131 Merit counted (9.9% of the curve); the most Story can ever give is 72,765 (174.3%). Both are computed from the chapters and pinned, so content growth that moves them is seen. | Yes | `tests/career/owner-path-audit.test.mjs`; docs/decisions/story-slot-pay.md SSP-3 |
| OPA-3 | **The Ladder pays by time.** On the Ladder time is the limit, so an hour (or half hour) of the auto-continue chain watched at 1× levels within −5%..0% of the Ladder by hand, on every Building Notice (Dec 24). | Yes: on every notice, 95.7–96.8% in 30 minutes and 97.5–99.3% in 60, both sides counting the session's last partial bout by time (Jan 2; 95.1–96.7% / 98.0–99.8% on whole bouts, Dec 24; −4.5% / −1.7% on one day at #423). | `tests/career/ladder-notice-pacing.test.mjs`; `tests/career/owner-path-audit.test.mjs`; `tests/career/reel-seconds-credit.test.mjs` |
| OPA-4 | **Ladder Tickets stay hand-only** (owner row 145, kept by the lead): the auto-battle table pays Merit only, watched or not. | Yes, as decided | `tests/career/owner-path-audit.test.mjs` |

## Pinned day (lead, Dec 24)

The Ladder rows are dealt on a pinned day, `REEL_SAMPLE_DAY` (2027-01-01, the pacing measure's own first session day,
`scripts/measure/ladder-reels.mjs`), passed in as an input: `newRun` had read the clock, and the day's Building Notice
changes the reels, so OPA-3's test passed on Dec 23 and failed on Dec 24. The 5% band is unchanged. A test refuses any
clock read while the chain is measured (`tests/career/owner-path-audit.test.mjs`).

Across 30 real days (Dec 10, 2026 to Jan 8, 2027) the result depended only on the day's notice. Wellness Week's half
hour sat at 93.9%, outside OPA-3.

**Fixed (lead, Dec 24): OPA-3 holds on every Building Notice.** Two changes, no change to the band, the full-pay
amount or the by-hand rates:

- **Dithered watched credit.** A line weighted by a watched reel's time (`watchedSourceWeight`) counts whole Merit
  down or up, up with the chance of its fraction, drawn from the receipt's id by the seeded `textRng(credit:…)`
  (`engine/economy/watched-source.mjs` `ditheredMerit`). Plain rounding had moved a chain bout's credit 8.4 → 8, so the
  factor could only move credit in steps of about 10%, wider than the band. Hand play and every other line keep plain
  rounding (the equivalence digests are unchanged). Over 10,000 bouts the total is within 0.1% of exact, every
  75-bout session within 2·√75 Merit, with no bias (`tests/career/watched-credit-dither.test.mjs`).
- **One factor per way, centered across every notice.** `watchedReelShareFor` deals one pinned day per notice in the
  deck (`noticeDays`, read from the notice data, never a name) and takes the middle of the factors that put every
  notice's day inside the band: the chain at a half hour and an hour, the stop's reel at an hour (a half hour by hand is
  four whole bouts). Auto-continue 0.56 → 0.545, the stop's reel 0.89 → 0.884.

The chain past full pay, and the stop's reel, against the Ladder by hand (690 a half hour, 1,330 an hour):

| Building Notice | Chain 30 min, before → after | Chain 60 min, before → after | Stop's reel 60 min, before → after |
|---|---|---|---|
| Fire Drill | 95.1% → 96.2% | 97.1% → 98.6% | 95.1% → 97.3% |
| Casual Friday | 95.5% → 96.7% | 98.3% → 99.8% | 96.1% → 98.3% |
| All-Hands | 95.1% → 96.2% | 97.1% → 98.6% | 95.1% → 97.3% |
| **Wellness Week** | **93.9% → 95.1%** | 96.5% → 98.0% | 95.1% → 97.3% |
| Quiet Floor | 95.1% → 96.2% | 96.5% → 98.0% | 95.1% → 97.3% |

The notices' own spread (about 1.6 points between them, and about 2.5 between a half hour and an hour) fills most of
the 5-point band, so the margins are thin at both edges: Wellness Week's half hour at 95.1% and Casual Friday's hour
at 99.8%. `tests/career/ladder-notice-pacing.test.mjs` (slow tier) holds every notice inside the band and the data
as the calibration; a notice added to the deck is measured there automatically. The fast tier checks the pinned day
only: the chain at 30 and 60 minutes (`owner-path-audit`) and both ways at an hour (`reel-seconds-credit`).

**Known brittleness (lead, Dec 24: accepted for now; eased Jan 2, below).** For the chain, the window of factors that put every notice
inside the band is one thousandth wide: 0.544 leaves Wellness Week's half hour at 94.93%, 0.546 takes Casual Friday's
hour to 100.23%, and only 0.545 fits. The notices' own spread uses the whole band, so almost any change to the reels'
lengths (a new notice, a fighter, reel timing) or to the Ladder by hand can close it: the calibration then returns
null and the slow test fails. That test is the tripwire; the lead decides then. Averaging across notices was rejected
(Auto is never second-class on any day). Next: the 30-minute hand session counts its last, partial bout by time (a
measure accuracy fix, no pay change), which should narrow the 30-vs-60 gap and widen the window. The stop's reel has
room: 0.883 to 0.885 all land at 98.0-98.4% on the pinned day.

## Faithful hand reference (lead, Jan 2): watched Auto was about 11% slower to level than hand

**Decision (lead, Jan 2; the owner's "Auto is never second-class").** OPA-3's measures count each session's last,
partial bout by time, on both sides: that share of the next bout's level credit, priced, not filed
(`scripts/measure/auto-pacing-measure.mjs` `sessionYield({ partialBout })`, used by `watchedBandRatios` and the
OPA-3 tests). The hand reference had counted a half hour's four whole bouts (26.8 minutes) as the half hour, and
dropped the last 3.2 minutes (6.4 of the hour); by that faithful rate, watched Auto past full pay levelled about 11%
slower than hand on every notice. The factors are recalibrated to the band's centre: auto-continue 0.545 → **0.601**,
the stop's reel 0.884 → **0.981**. The band (−5%..0%) is unchanged.

Past the day's full pay, against the Ladder by hand (both sides counting the partial bout):

| Building Notice | Chain 30 min, before → after | Chain 60 min, before → after | Stop's reel 60 min, before → after |
|---|---|---|---|
| Fire Drill | 86.7% → 96.2% | 88.7% → 98.0% | 88.2% → 97.1% |
| Casual Friday | 87.3% → 96.8% | 89.7% → 99.3% | 89.1% → 98.2% |
| All-Hands | 86.7% → 96.1% | 88.5% → 97.9% | 87.8% → 96.7% |
| Wellness Week | 86.3% → 95.7% | 88.1% → 97.5% | 87.5% → 96.4% |
| Quiet Floor | 86.6% → 96.0% | 88.4% → 97.8% | 87.8% → 96.8% |

**For players:** past the day's full pay, an hour of watched auto-continue counts 1,469 toward the level instead of
1,328 (+10.6%), and an hour of watched stop reels 1,441 instead of 1,308 (+10.2%); an hour by hand counts 1,483 by
the same faithful rate. At 3,600 Merit a level (Level 15 on), a player levelling on watched auto-continue past full
pay gets there in about 2.45 hours instead of 2.71. Hand play, every Merit paid, every Ticket, and Auto inside the
day's full pay (which counts in full) are unchanged, byte for byte.

**The window widens.** The chain's factors that fit every notice now span about 0.596 to 0.606 (about ten
thousandths, against one): counting the hand's partial bout removes most of the 30-versus-60-minute gap, which had
used most of the band. The "Known brittleness" above is eased, not gone: the slow test stays the tripwire.

## Flagged

- **Tickets on the Ladder's watched auto-battle: deliberate, owner row 145.** 0 per 30 minutes against 4 by hand. docs/owner-decisions.md row 145 (owner, Dec 4) makes the `auto-battle` table "Merit only … no tickets, and no card stamps, since the computer played the cards" (`earnRules.tables` auto-battle `rewards: "merit-only"`), and the run commendation needs half its bouts fought yourself for its Tickets (`fieldTestRun.ticketsNeedFoughtShare`). The lead keeps it (Dec 22): it is the owner's own standing call for the Ladder, and Story, the subject of the owner's complaint, already pays Tickets in full per bout on Auto. The lead tells the owner it stands and that he can change it. Pinned in `tests/career/owner-path-audit.test.mjs`, so a change is a visible decision.
- **The audit's time model is an estimate:** 9 minutes a Story bout by hand comes from Quick Duel's measured pace; Story fights are often shorter (smaller opponents). A shorter hand bout narrows OPA-2's per-time gap, but per-bout parity (OPA-1) does not depend on it.
