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
| OPA-3 | **The Ladder pays by time.** On the Ladder time is the limit, so an hour (or half hour) of the auto-continue chain watched at 1× levels within −5%..0% of the Ladder by hand. | Yes: −4.5% in 30 minutes, −1.7% in 60 (#423). | `tests/career/owner-path-audit.test.mjs`; `tests/career/reel-seconds-credit.test.mjs` |
| OPA-4 | **Ladder Tickets stay hand-only** (owner row 145, kept by the lead): the auto-battle table pays Merit only, watched or not. | Yes, as decided | `tests/career/owner-path-audit.test.mjs` |

## Pinned day (lead, Dec 24)

The Ladder rows are dealt on a pinned day, `REEL_SAMPLE_DAY` (2027-01-01, the pacing measure's own first session day,
`scripts/measure/ladder-reels.mjs`), passed in as an input: `newRun` had read the clock, and the day's Building Notice
changes the reels, so OPA-3's test passed on Dec 23 and failed on Dec 24. The 5% band is unchanged. A test refuses any
clock read while the chain is measured (`tests/career/owner-path-audit.test.mjs`).

Across 30 real days (Dec 10, 2026 to Jan 8, 2027), the chain past the day's full pay against the Ladder by hand, by the
day's notice:

| Building Notice | Days | 30 min | 60 min |
|---|---|---|---|
| Casual Friday (the pinned day's) | 6 | 659 / 690 = 95.5% | 1,308 / 1,330 = 98.3% |
| Fire Drill | 6 | 656 / 690 = 95.1% | 1,292 / 1,330 = 97.1% |
| All-Hands | 6 | 656 / 690 = 95.1% | 1,292 / 1,330 = 97.1% |
| Quiet Floor | 5 | 656 / 690 = 95.1% | 1,284 / 1,330 = 96.5% |
| **Wellness Week** | 7 | **648 / 690 = 93.9%** | 1,284 / 1,330 = 96.5% |

**Open with the lead:** on Wellness Week days (7 of 30) half an hour of the chain past full pay levels 6.1% under the
Ladder by hand, outside OPA-3's −5%..0%. Its reels run longer than Casual Friday's (18.9 s mean against 18.6 s), so fewer
bouts fit the half hour; Quiet Floor's are as long on average and land just inside. An hour stays inside the band on
every day.

## Flagged

- **Tickets on the Ladder's watched auto-battle: deliberate, owner row 145.** 0 per 30 minutes against 4 by hand. docs/owner-decisions.md row 145 (owner, Dec 4) makes the `auto-battle` table "Merit only … no tickets, and no card stamps, since the computer played the cards" (`earnRules.tables` auto-battle `rewards: "merit-only"`), and the run commendation needs half its bouts fought yourself for its Tickets (`fieldTestRun.ticketsNeedFoughtShare`). The lead keeps it (Dec 22): it is the owner's own standing call for the Ladder, and Story, the subject of the owner's complaint, already pays Tickets in full per bout on Auto. The lead tells the owner it stands and that he can change it. Pinned in `tests/career/owner-path-audit.test.mjs`, so a change is a visible decision.
- **The audit's time model is an estimate:** 9 minutes a Story bout by hand comes from Quick Duel's measured pace; Story fights are often shorter (smaller opponents). A shorter hand bout narrows OPA-2's per-time gap, but per-bout parity (OPA-1) does not depend on it.
