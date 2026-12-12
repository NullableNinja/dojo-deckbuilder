# Offline play: sparring reports, Paid Time Off and "Before you go"

As built for milestones M3 and M6 of `docs/proposals/progression-plan.md` (section 3.2), with the owner's answer that
offline sparring runs **one bout per hour away** instead of one every four hours.

## The rules (all data)

| Setting | Value | Where |
|---|---|---|
| Sparring reports | 1 per whole hour away, at most 24 waiting (a full day) | `content/away.json` |
| Sparring difficulty | Certified partner; your fighter plays your Auto style's habits at Certified judgement | `content/away.json` |
| Sparring printing | the Corporate Ladder's printing (the other mode played without you) | `content/edition-policy.json` `field-test` |
| Report pay | a bout's result at the auto-battle table's 60%, no bonuses | `content/packs.json` `earnRules.tables` |
| **Daily cap on offline pay** | **250 Merit a day**: the Timesheet's offline share (a third of 750) | `content/packs.json` `earnRules.timesheet.sources.offline.dayShare` |
| Paid Time Off | 10 per hour away, bank 720 (three days), +50% on hand-played Merit | `content/packs.json` `earnRules.paidTimeOff` |
| **Toward the Clearance Level** (Dec 12) | sparring reports and the Paid Time Off bonus count **10%**; the rest is paid as Merit only (kept, fills Petty Cash) | `content/packs.json` `earnRules.clearance`, `docs/progression.md` "What counts toward your level" |
| Sparring's mode | the Corporate Ladder (open from the start): reports accrue and play only while it is open; Paid Time Off accrues either way | `content/away.json` `mode`, `content/modes.json` |

**Why 250 a day.** At one bout an hour, a day away plays 24 bouts. At the unattended rate that would be worth about
1,000 Merit, more than the whole Timesheet. The offline share keeps time away at a third of the day's unattended
allowance, as the plan set it, so playing by hand stays the best use of attention. A sheet's pay is spread over its
reports in proportion to what each earned, so every report shows its share. About five hours away fills the share;
longer absences still play every report (watch any of them), and Paid Time Off keeps building to its three-day bank.

**Never paid offline:** Booster Tickets, Ticket Stubs, card stamps, Gold Stars, Grading passes, Personnel Seals, the
match record or the win streak. Sparring never spends Paid Time Off; only hand-played matches do.

## How it works

- **The away clock** (`engine/economy/away.mjs`) counts whole hours with the app closed or hidden. While the app is on screen
  it stamps "here" every minute and as it hides (whatever the career is doing, Open Dojo included), so time spent
  playing is not time away. The part of an hour already away is kept across a visit, so 90 minutes away, a visit, and
  30 more minutes away make two reports.
- **Clock honesty.** The away clock only moves forward. A clock set back accrues nothing and the clock keeps the latest
  moment it has seen (at most one window ahead of now), so time "spent" in a borrowed future is waited out before
  anything accrues again. A clock jumped forward gains at most one window (24 reports, 72 hours of Paid Time Off), once:
  jumping forward and back again does not refill it. (The plan said "the baseline resets"; resetting it to now let
  forward-back-forward cycles refill Paid Time Off without limit, so the baseline stays put instead.) The Timesheet
  still caps what reports pay. A slip or sheet read from a save is checked field by field and capped at 24 reports.
- **Seeds, not clocks.** Each report is a seeded Quick Duel, `away:<sheetId>:<n>`. The sheet fixes the fighter, Auto
  style and printing when it starts, so a report always replays as the same bout, in the sheet and in the bout reel.
  The wall clock only decides how many reports there are.
- **Write-ahead filing.** Reports are played in workers (one per spare core, up to four) after the page has painted.
  The moment the last one is played, the sheet is filed to the career once (`away:<sheetId>`) and its slip is kept. A
  sheet the player ignores has already been paid; Collect only puts the slip away. A sheet interrupted by closing the
  app is played again from the same seeds next time.
- **"While you were out"** shows a headline, the totals, the Timesheet meter, Paid Time Off, the two or three best
  moments (each from a different report) and every report in an expandable list, each with Watch.
- **"Before you go"** (Field Agent menu, or the sheet) picks the fighter who trains. Left alone, the last fighter
  played trains. A drilled fighter is never locked.

## Speed

The mat's Auto looks ahead at Master judgement and costs several times more to play than a Certified bot, and the
Second Printing costs about three times the First. Played that way, 24 Second Printing reports took about 11 s on one
desktop core, so a phone at a quarter of the speed would wait most of a minute. Sparring therefore plays your style's
habits at Certified judgement, on the Ladder's printing, across up to four workers (one per spare core). First paint
never waits: the lane loads lazily and starts on an idle callback.

Measured with Playwright on the production build (4-core container, shared with other jobs), 24 reports:

| Run | First paint | Sheet played and filed | Page load to sheet ready |
|---|---|---|---|
| 390x844, CPU throttled 4x | 0.49 s | 1.5 s | 2.3 s |
| 1440x900, CPU throttled 4x | 0.50 s | 2.1 s | 2.9 s |
| 390x844, no throttle | 0.28 s | 1.1 s | 1.9 s |
| 1440x900, no throttle | 0.32 s | 1.8 s | 2.5 s |

Chrome's CPU throttling applies to the page only ("Operation is only supported for pages, not workers"), so the
reports themselves ran at full speed. If every worker were also four times slower, the sheet would take about four
times its own time: 6 to 8.5 s, inside the 10 s target.

## Records

`paper-fu-away-v1` (progress): the clock, the drilled fighter, reports waiting, the sheet in play and the last slip.
The Paid Time Off bank lives on the career record (`pto`), merged across devices as the smaller bank.

## After the merge with main (Dec 12)

- **Mode unlocks.** Sparring belongs to the Corporate Ladder (`content/away.json` `mode`), which is open from the
  start; if that ever changes, a player whose Ladder is sealed banks Paid Time Off but no reports. Auto-continue lives
  on the Ladder page, which the mode gate already guards.
- **The floating pop-up (decision 258).** A bout watched in the pop-up at its pace is watched. Skip to result in the
  pop-up, a hidden tab finished at once and a bout finished at launch after a reload or a closed app all go through
  `EngineSession.runToEnd`, so their Auto turns are unwatched and charged to the Timesheet
  (`tests/mat/unwatched-paths.test.mjs`).
- **The curve (decision 257)** was fitted without Paid Time Off and sparring; their effect is measured in
  `docs/progression.md` ("Time away and the curve").
- **Field Agent menu.** "Before you go" sits beside the platform's "Change your name" and the locked-mode seals.

