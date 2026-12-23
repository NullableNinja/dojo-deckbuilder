# Auto full pay (December 2026)

The owner plays on Auto. He had two complaints:

- On the Ladder, "Auto earns Merit only, no tickets" "feels demeaning".
- Merit earned on Auto "only seems to go to petty cash" and doesn't move the level.

His standing principle is that Auto must not be penalized. The lead decided the rules below on Dec 22, after the Auto Rewards lane's report of how each mode paid Auto.

| # | Rule | Where |
|---|---|---|
| AFP-1 | **Watched Auto pays as by hand, per bout, at any speed.** This covers Auto on the mat watched at 1x, 2x or 4x, a Ladder reel watched to its end, and auto-continue you watch. Each pays every Merit line and bonus, Booster Tickets and Stubs, and full level credit. | `earnRules.fullPay.rules` (a hand-rate view of the earn rules); `engine/economy/full-pay.mjs` |
| AFP-2 | **Unwatched and offline play keeps its Timesheet rooms**, and pays hand-rate Merit inside them, counted in full toward the level, with no tickets. That covers Auto turns you skip, the Ladder's auto-battle when you skip its reel, auto-continue unwatched, Quarterly Review coaching and sparring reports. Story still pays a skipped bout's tickets, because it is bounded by its content. | same; `earnRules.timesheet` |
| AFP-3 | **Modes bounded by their content always pay Auto in full**: Story, the Daily Bout, the Weekly Incident, the Quarterly Review and the Job Board. | `fullPay.boundedEvents` |
| AFP-4 | **The open-ended modes get daily allowances** (the Corporate Ladder, Quick Duel, Boss Blitz). Auto's Merit draws on **6,000 Merit** a day, and its Tickets and Stubs draw on **16 tickets** a day, a Stub counting as its share of one. Past the ticket allowance, Auto's turns earn no tickets, but Merit and level stay at full pay. Past the Merit allowance, Auto pays the base rules by the minute: Merit and level go on, never zero, without tickets. Both allowances reset each day and merge across devices with the Timesheet ledger. | `fullPay.dayMerit`, `fullPay.dayTickets`, `fullPay.ticketsUsedUp` |
| AFP-5 | **Told positively.** No line says "Auto pays X%". Open-ended modes show "Full pay today: 4,170 Merit · 9 tickets left", and once it is used, "Bonus pay used up for today — still earning Merit." The Daily Bout and the Job Board say "Watch it and Auto pays the same as playing yourself". The Field Manual, the mat's Auto panel, the Ladder's stop note, Story's line and the References ticket all say the same. | `app/career/full-pay-meter.ts`, `auto-pay-words.ts`, `content/field-manual.json` |
| AFP-6 | **The level track is refit (revision 5)** so the typical player reaches the owner's targets with Auto paid in full: Levels 5, 10, 20 and 30 at 2.5, 8.8, 29.1 and 49.6 hours, against targets of 2.5, 9, 30 and 50. This is fitCurve's fit, with each step from Level 15 on set to 2,500 Merit (Level 30 at 58,600). A save on revision 4 keeps its level, never lower. A save without Spare Merit keeps its Merit as it was, so its next level comes later, because a track move never creates Merit. | `levelTrack` in `content/packs.json`; `tests/career/curve-migration-guards.test.mjs` |

## What it pays

One fresh 60-minute session from a Level 10 career, seeded, through the real payroll (`scripts/measure/auto-pacing-measure.mjs` sessionYield). Each cell is Merit paid / Merit counted toward the level / Tickets.

| Way | Before (main) | After |
|---|---|---|
| Ladder by hand | 1,330 / 1,330 / 8 | 1,330 / 1,330 / 8 |
| Ladder reel watched, 1x | 1,472 / 1,278 / 0 | 6,944 / 6,828 / 13 |
| Ladder auto-continue watched, 1x | 2,440 / 1,308 / 0 | 7,897 / 7,046 / 13 |
| Quick Duel by hand | 530 / 530 / 3 | 530 / 530 / 3 |
| Quick Duel watched, 1x | 992 / 992 / 0 | 1,240 / 1,240 / 9 |
| Quick Duel watched, 4x | 992 / 248 / 0 | 1,240 / 1,240 / 9 |
| Story by hand | 708 / 708 / 2 | 708 / 708 / 2 |
| Story watched, 2x | 1,594 / 912 / 6 | 1,594 / 1,594 / 6 |

The Ladder on watched Auto plays about 2.5 bouts a minute, so it reaches the 6,000-Merit allowance in about 16 minutes. After that it pays by the minute.

## Hours to a level, and tickets in a week

The fitted player (`scripts/measure/progression-measure.mjs`) plays 60 minutes a day, with time away (Paid Time Off and sparring). Median of the seeds. The tickets are the wallet's Booster Tickets after seven days.

| Player | L5 | L10 | L20 | L30 | Tickets after 7 days |
|---|---|---|---|---|---|
| Typical, before | 2.0 h | 7.5 h | 27.9 h | 48.2 h | 59 |
| Typical, after | 2.5 h | 8.8 h | 29.1 h | 49.6 h | 56 |
| All by hand, before | 2.0 h | 7.4 h | 27.4 h | 47.2 h | 56 |
| All by hand, after | 2.9 h | 9.6 h | 31.3 h | 54.2 h | 52 |
| All Auto, watched, before | 2.2 h | 8.9 h | 34.7 h | 60.4 h | 40 |
| All Auto, watched, after | 1.8 h | 6.0 h | 19.7 h | 33.9 h | 87 |

**Not equal.** The track is fitted to the typical player, who plays part of each bout on Auto.

- **All-Auto watched** now levels faster than all-hand: 33.9 against 54.2 hours to Level 30.
  - An Auto bout is shorter than a hand bout and now pays per bout as by hand.
  - The daily allowances bound it at 6,000 Merit and 16 tickets.
- **All-hand** runs about 8% behind the owner's Level 30 target (54.2 against 50 hours).
- To bring the two together, either the Merit allowance would have to be smaller, or the track would have to be fitted to all-hand play, which would make it faster for everyone. That is the lead's call.
