# Auto full pay and the Hands-on bonus (December 2026)

The owner plays on Auto. He had two complaints:

- On the Ladder, "Auto earns Merit only, no tickets" "feels demeaning".
- Merit earned on Auto "only seems to go to petty cash" and doesn't move the level.

His standing principle is that Auto must not be penalized. His earlier rule was that playing by hand drives the level. The lead decided the rules below on Dec 22, in four rounds, after the Auto Rewards lane's report of how each mode paid Auto. The one rule they serve: playing by hand is never the slow way, and watching Auto is never second-class.

| # | Rule | Where |
|---|---|---|
| AFP-1 | **Watched Auto earns a bout's full pay, per bout, at any speed.** This covers Auto on the mat watched at 1x, 2x or 4x, a Ladder reel watched to its end, and auto-continue you watch. Each pays every Merit line and bonus, Booster Tickets and Stubs, and full level credit. | `earnRules.fullPay.rules` (a hand-rate view of the earn rules); `engine/economy/full-pay.mjs` |
| AFP-2 | **Unwatched and offline play keeps its Timesheet rooms**, and pays hand-rate Merit inside them, with no tickets. That covers Auto turns you skip, the Ladder's auto-battle when you skip its reel, auto-continue unwatched, Quarterly Review coaching and sparring reports. Coaching and sparring count in full toward the level. **Skipped Auto counts its everyday weight** (10% for skipped turns, 34.6% for a skipped Ladder reel or auto-continue), and the rest is Spare Merit, so the skip button never out-levels playing (the lead's option B, kept). Story still pays a skipped bout's Merit and tickets, because it is bounded by its content; its level credit counts the time watched. | same; `earnRules.timesheet`, `fullPay.rules.clearance.weights` |
| AFP-3 | **Modes bounded by their content always pay Auto in full**: Story, the Daily Bout, the Weekly Incident, the Quarterly Review and the Job Board. | `fullPay.boundedEvents` |
| AFP-4 | **The open-ended modes get daily allowances** (the Corporate Ladder, Quick Duel, Boss Blitz). Auto's Merit draws on **6,000 Merit** a day, and its Tickets and Stubs draw on **2 tickets** a day, a Stub counting as its share of one. Past the ticket allowance, Auto's turns earn no tickets, but Merit and level stay at full pay. Past the Merit allowance, Auto pays the base rules by the minute: Merit and level go on, never zero, without tickets. A bout draws on them by its Auto share of what the bout itself paid, never of its Hands-on or Paid Time Off bonus, which only hand play earns. The meter's tickets left round up, so while any of the allowance is left it says so and Auto still pays it. Both allowances reset each day and merge across devices with the Timesheet ledger. | `fullPay.dayMerit`, `fullPay.dayTickets`, `fullPay.ticketsUsedUp` |
| AFP-5 | **The Hands-on bonus.** Every bout pays extra for the turns you played yourself, pro rata; a take-over counts from the turn you took it. The bonus is **+90%** of the bout's own Merit, counted in full toward the level, plus **15%** of its tickets' worth as Ticket Stubs. It is never charged to the Timesheet, and a run commendation does not pay it. It is sized so that an hour by hand levels about as fast as an hour of Auto watched at 2x. Its ticket share and the ticket allowance are sized so the typical player's packs a week stay within 15% of before (lead, Dec 23), with hand and Auto at 2x within 15% of each other. | `earnRules.handsOn`; `engine/economy/hands-on.mjs` |
| AFP-6 | **Told positively.** No line says "Auto pays X%". Open-ended modes show "Full pay today: 4,170 Merit · 5 tickets left", and once it is used, "Bonus pay used up for today — still earning Merit." The result slip shows "Hands-on bonus +N Merit". The Daily Bout and the Job Board say "Watch it and Auto earns the bout's full pay … Play it yourself for a Hands-on bonus on top". The Field Manual, the mat's Auto panel, the Ladder's stop note, Story's line and the References ticket all say the same. | `app/career/full-pay-meter.ts`, `auto-pay-words.ts`, `career-payroll.tsx`, `content/field-manual.json` |
| AFP-7 | **The level track is refit (revision 5) to the typical player**, with Auto paid in full and the Hands-on bonus paid: Level 30 is at 85,000, every level from 15 on costs 3,600, and a post-30 bonus comes every 3,600. All-hand play and all-Auto watched at 2x must stay within 15% of typical play, and of each other, on hours to Level 30 and on a week's tickets. A save on revision 4 keeps its level and its share of the way through it (lead, code review of #544). Level progress is a measure, not spendable Merit: it moves to the same place on revision 5, and lifetime Merit and the wallet stay as they were. Spare Merit pays for the rise as far as it goes; what is still short is booked as `trackCredit`, level progress that pays nothing, so Petty Cash is never minted. The payroll slip's meter reads the level floor as every other meter does. | `levelTrack`; `tests/career/hand-auto-parity.test.mjs`; `tests/career/curve-migration-guards.test.mjs` |

## Hours to a level, and tickets in a week

The fitted player (`scripts/measure/progression-measure.mjs`) plays 60 minutes a day, with time away (Paid Time Off and sparring). Median of the seeds. The tickets are the wallet's Booster Tickets after seven days.

| Player | L5 | L10 | L20 | L30 | Tickets after 7 days |
|---|---|---|---|---|---|
| Typical, before (main) | 2.0 h | 7.5 h | 27.9 h | 48.2 h | 59 |
| **Typical, after** | 2.5 h | 8.9 h | 29.3 h | 50.1 h | 57 |
| All by hand, before | 2.0 h | 7.4 h | 27.4 h | 47.2 h | 56 |
| **All by hand, after** | 2.6 h | 9.1 h | 29.1 h | 50.3 h | 56 |
| All Auto watched at 2x, before | 2.2 h | 8.9 h | 34.7 h | 60.4 h | 40 |
| **All Auto watched at 2x, after** | 2.6 h | 9.2 h | 29.1 h | 49.9 h | 62 |
| **All Auto watched at 4x, after** | 1.6 h | 5.6 h | 18.0 h | 31.0 h | 77 |

The owner's targets are 2.5 / 9 / 30 / 50 hours.

- **Auto at 2x against hand:** 0.99 on hours and 1.11 on tickets.
- **Against typical play:** hand is 1.00 on hours and 0.98 on tickets; Auto at 2x is 1.00 on hours and 1.09 on tickets.
- **4x is about 40% faster: accepted** (lead, Dec 23). The open-ended modes are bounded by the daily allowances and Story is finite, so watching fast is a fair reward.
- **Skipping every bout on Auto** (handed off at once, never away) reaches Level 30 in 226 h. Its Merit is paid in full inside the rooms, but it counts its everyday weight toward the level (AFP-2). Counted in full, it reached Level 30 in 19.6 h, so this weight is the guard.

## What one session pays

One fresh 60-minute session from a Level 10 career, seeded, through the real payroll (`scripts/measure/auto-pacing-measure.mjs` sessionYield). Each cell is Merit paid / counted toward the level / Tickets.

| Way | Before (main) | After |
|---|---|---|
| Ladder by hand | 1,330 / 1,330 / 8 | 2,527 / 2,527 / 8 |
| Ladder reel watched, 1x | 1,472 / 1,278 / 0 | 6,944 / 6,828 / 2 |
| Ladder auto-continue watched, 1x | 2,440 / 1,308 / 0 | 7,897 / 7,046 / 2 |
| Quick Duel by hand | 530 / 530 / 3 | 1,007 / 1,007 / 3 |
| Quick Duel watched, 1x or 4x | 992 / 992 or 248 / 0 | 1,240 / 1,240 / 2 |
| Story by hand | 708 / 708 / 2 | 1,344 / 1,344 / 2 |
| Story watched, 2x | 1,594 / 912 / 6 | 1,594 / 1,594 / 6 |

The hand-play tickets here are Booster Tickets alone; the Hands-on bonus pays its share as Ticket Stubs, which three at a time become a Ticket.

Within one session on the Ladder, watched Auto still out-earns hand play until the 6,000-Merit allowance binds. The chain reaches it in about 16 minutes. Over a week of the fitted mix, the two are level (the table above).

## Shop pacing (prices not changed)

The shop sells a pack for 300 Petty Cash and a Foil Sheet for 500. Petty Cash grows with lifetime Merit.

A week's packs are the Booster Tickets earned plus the packs that week's Petty Cash buys.

| Player, a week | Merit | Booster Tickets | Packs Petty Cash buys | Packs in all |
|---|---|---|---|---|
| Typical, before (main) | 9,227 | 59 | 30 | 89 |
| **Typical, after** | 13,406 | 57 | 44 | **101 (+13.5%)** |
| All by hand, before | 8,728 | 56 | 29 | 85 |
| All by hand, after | 14,192 | 56 | 47 | 103 |
| All Auto at 2x, before | 10,281 | 40 | 34 | 74 |
| All Auto at 2x, after | 11,504 | 62 | 38 | 100 |

The lead's rule (Dec 23) is that typical packs a week stay within +15% of main, with shop prices unchanged and Merit and level untouched. Merit alone buys 47% more packs, so the tickets carry the cut. The Hands-on bonus pays 15% of a bout's tickets' worth as Stubs (it was 50%), and Auto's full pay covers 2 tickets a day (it was 6). Typical lands at +13.5%, and hand and Auto at 2x stay within 0.85–1.15 of each other and of typical. The collection is 449 cards in 5-card packs, about 90 packs without repeats.

## Knock-ons

- **The Hiring Round** pays 135 Merit a hire, as `scripts/measure/earn-rules-measure.mjs` measures. Its rule is to lift a run to the Ladder's Merit per minute, and that rate rose. `temp-contract-measure` gives 112.
- **Story's content bound** (docs/decisions/story-slot-pay.md SSP-3): one play-through by hand is 8,730 (10.3% of the new track), and the ceiling is 153,855.

## Possible follow-up (not scheduled)

**A take-over-only Hands-on bonus.** The bonus follows the hand-off rule (`earnRules.clearance.handOffFullCreditShare`, decision 257 option a). When fewer than half a bout's turns are played by hand and the rest go unwatched, the hand turns count as unwatched, and the bout pays no Hands-on bonus. The lead kept this (Codex review of #544, decision a): the bonus follows the same rule as the turns it pays for, and base pay is full either way.

It costs an honest player something. A player who comes back after unwatched Auto and plays the rest of the bout by hand gets no bonus when that rest is under half. Paying the bonus on the actual hand turns would weaken the hand-off guard, for a player who taps one turn and skips the rest:

| Level credit an hour, handed off | Now | Bonus on actual hand turns |
|---|---|---|
| Corporate Ladder | 458 | 595 |
| Quick Duel | 185 | 324 |
| Story Mode | 452 | 781 |
| Level 30, every bout skipped | 226 h | 160 h |

A middle way would pay the bonus only on hand turns that come after the Auto ones (a take-over), never before them (a hand-off). The match receipt would then need the order of its turns, which it does not carry today.
