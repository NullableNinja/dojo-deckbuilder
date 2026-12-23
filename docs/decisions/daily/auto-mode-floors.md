# Decisions: Auto mode floors (owner priority B)

Folded into docs/owner-decisions.md by the lead at the end of the push. These are the lead's decisions 3 to 6 on the
Auto mode audit (docs/decisions/daily/auto-mode-audit.md), Dec 22–23. The Quarterly Review (decision 1) is
docs/decisions/daily/quarterly-milestones.md, and Boss Blitz (decision 2) went to the Bosses lane.

| # | Decision | Why |
| --- | --- | --- |
| 1 | Every Auto floor in the modes that had none lives in **one file**, content/auto-mode-floors.json, under **one ratchet**, content/auto-mode-floors-known.json, which may only shrink. | The lead: "every Auto floor in one file, under one ratchet". Story, the Job Board, the Daily Bout and the Quarterly Review keep their own floors. |
| 2 | **Cells**, each played as the mode launches: Quick Duel against Certified (default style at least 45%, every style at least 35%), against Student (default at least 55%), Tag Team against Certified (default 50%, styles 40%), Free-for-All with three seats (default 33%, a fair share; styles 25%), and the Weekly Incident (default 50% over its weeks, each table 45%, every style 40%). | The audit's proposed floors, adopted by the lead. Quick Duel's style floor raises the documented 25% (docs/auto-battle-plan.md). |
| 3 | Only the **default style** gates a pull request: about 3 minutes in the slow tier (tests/today/auto-mode-floor.test.mjs). The other styles are reported by `npm run modes:floor -- --styles` and by the nightly Auto soak at 200 bouts a cell, never gating. | Since the K=2 look-ahead, Auto bouts take about twice as long. Five styles in every cell would cost PR CI 5–11 minutes, and CI congestion is the bottleneck (lead, option c). |
| 4 | A rate **fails only when its whole 95% interval is under the floor**: two standard errors over its bouts, each bout with its own seed. One that is under the floor but whose interval still reaches it is reported as near the floor. | The Job Board floor's rule (#526), so one noisy cell can't turn main red. The Weekly Incident's tables have 50 weeks each in the gate: a single table can't show 45% to within 14 points. |
| 5 | The **Corporate Ladder's pass band** (52–64% on the default style) moves into the file (`runs.ladder`). scripts/measure/ladder-measure.mjs reads it from there, and it is measured nightly, not on pull requests. | A Ladder measure is about 60 whole runs, far beyond PR CI. Before this, only `npm run ladder:measure` held the band. |
| 6 | **Temp contracts** get an Auto floor: at least **28%** of contracts cleared (three hires) on Auto at the default style (`runs.temp-contract`). It is reported by `npm run modes:floor -- --runs` and the nightly soak. | Measured on 60 contracts (base seed 1): Auto cleared 20 (33.3%), the Certified hand stand-in 17 (28.3%). The floor is Auto's rate minus a 5-point margin, and never below the hand rate minus 10 (lead, Dec 23). The audit was wrong to say Temp had a band: its measure sizes hire pay, played by a Certified computer. |
| 7 | **The Auto pay line before Fight** on the Weekly Incident notice and on the Boss Blitz brief of a Case and of "Your ladder", worded the same as the Daily Bout and the Job Board (app/career/auto-pay-line.tsx). It is not shown on the Boss Preview, which pays nothing, or on the mat once the run is on. | These modes pay by the same Auto rule (80% Merit, tickets need half the turns played by hand) and said nothing about it before. |
| — | Combo hunter beats the default style in every cell. That goes to Economy as information; nothing changes here. | Lead, Dec 22. |

## Measured

All on main 898e513d (after the K=2 look-ahead), with base fighters (no upgrades, Forge Five or card pool) and your
agent in seat 0 against the mode's own computer:
- **Quick Duel, Tag Team and Free-for-All** deal from Play's table: tempo, Locations, a balanced Market, and the
  policy's printing. Their fighters are drawn by each bout's seed, the same for every style.
- **The Weekly Incident** plays one week's board per bout (app/home/bulletin.ts): its incident's table, its two
  fighters and its seed. It runs 250 consecutive weeks, 50 for each table.

| Cell | Bouts | Balanced | Offensive | Defensive | Initiative | Combo hunter | Floors (default / styles) |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Quick Duel vs Certified | 240 | 44.6% (near) | 40.0% | 42.5% | 44.6% | 54.6% | 45% / 35% |
| Quick Duel vs Student | 240 | 61.3% | — | — | — | — | 55% |
| Tag Team vs Certified | 160 | 60.6% | 58.1% | 48.1% | 50.0% | 66.3% | 50% / 40% |
| Free-for-All, 3 seats | 160 | 41.9% | 33.1% | 38.1% | 33.1% | 46.9% | 33% / 25% |
| Weekly Incident | 250 | 52.0% | 41.2% | 43.2% | 41.6% | 51.2% | 50% / 40% |

Weekly Incident on the default style, table by table (50 weeks each; floor 45%):

| Table | Open Market | No Tempo | Power Outage | Fast Belts | Market Scramble |
| --- | --- | --- | --- | --- | --- |
| Share won | 60% | 60% | 58% | 42% (near) | 40% (near) |

**Near the floor, not failed:**
- Quick Duel vs Certified: 44.6%, with a 95% interval of 38–51%.
- The Weekly Incident's Fast Belts table: 42%, interval 28–56%.
- The Weekly Incident's Market Scramble table: 40%, interval 26–54%.

The nightly soak plays these at 200 bouts, and the Incident at 500 weeks (100 a table). It says within a day whether
any of them is truly under. If one is, the lead's rule is to tune the mode through its own data (for the Incident, the
table's own numbers), never to add it to the known list. The known list starts empty.

**Since the audit:** Quick Duel vs Certified on the default style was 49.4% on main a3657496 (800 bouts, fighters drawn
from the card index). It is 44.6% here, on 240 bouts and a different draw, after the K=2 look-ahead. The two intervals
overlap. The nightly soak will show whether K=2 moved it.

Costs: the gate (the default style in all five cells) takes 195 s on three workers. The full per-style run takes about
16 minutes.

## Not verified

- The Ladder band wasn't re-measured here. It is unchanged, and ladder-measure reads the same numbers from the new place (its smoke test passes).
- Temp contracts were measured on one base seed (60 contracts). The floor's margin covers that spread, not a change of draft judgement.
