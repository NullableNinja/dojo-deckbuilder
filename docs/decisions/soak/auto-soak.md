# Nightly Auto soak: decisions

Rows to fold into docs/owner-decisions.md at the end of the push (lane: nightly Auto soak). The owner plays mostly on Auto, so a stuck screen on the Auto path should be caught by a nightly run before he finds it.

What it is: `.github/workflows/auto-soak.yml` runs `npm run soak:auto` (`scripts/check/auto-soak.mjs`) once a night and by hand. It builds the site and plays it through the real UI with Playwright on a 390x844 phone, on Auto: every live Story chapter with Auto-continue on, one Ladder run on auto-continue, one Daily Bout, one Job Board contract and one Quick Duel. The player (`scripts/check/auto-soak-driver.mjs`) answers only the stops Auto leaves to a person, by keyboard. What it plays and how it answers is `scripts/check/auto-soak-scenarios.mjs`.

| Decision | Reason | Who | Status |
|---|---|---|---|
| Its own workflow, on a schedule (08:07 UTC) and `workflow_dispatch` only | Never on a pull request or a push, so it can't be a required check and the deploy never waits for it. A few minutes past the hour, as GitHub delays runs queued on the hour. Pinned by `tests/build/ci-auto-soak.test.mjs`. | Lead's brief | Done |
| It fails on four things only: a page error, no visible progress for more than 60 s, focus on `<body>` at a stop, a stop that never resolves | The brief. "Progress" is the page's words or its focus changing; a stop is the page unchanged for 2.5 s. "Never resolves" is the same answer given five times with the page's words unchanged between them. A Story loss, a lost bout or a slow reel is not a failure. | Lead's brief | Done |
| Focus on `<body>` is recorded and play goes on; a stuck screen, a stop that never resolves or a scenario's time limit ends that scenario | One night's run reports every focus loss on the path, not only the first. The other three leave nothing to play. | Claude (soak lane) | Done |
| The player answers by keyboard: focus the button, then Enter | A tap would hide a focus loss; Enter on a button a keyboard player can reach is also what a tap does. Answers are read off the screen's words ("Skip scene", "Watch in Ringside", "Auto's pick", "Let it play", "Start Auto"), never a chapter, fighter or contract ID. | Claude (soak lane) | Done |
| Story: an elite or boss is watched in Ringside; a scene is skipped; an event takes Auto's pick | Auto-continue stops there by design (docs/decisions/story-auto-continue.md). Watch in Ringside is the Auto player's way through a stop that asks how to fight. | Claude (soak lane) | Done |
| Ladder: "Let it play" on every Finish it offer; the chain's reel at 4× | The Auto player lets Auto finish. The chain's reel opens at 2× and keeps the speed picked while the page is open, hand-backs included (`ladder-reel-speed.ts` `chainReelSpeed`, B46 in docs/decisions/speed-battle.md), so the player taps 4× once, as Story's saved speed is 4×. A full run at 2× took 12 min; at 4×, 7. | Claude (soak lane) | Done |
| Daily Bout and Job Board: the desk's own Fight, the bell, then "Let Auto play" or the mat's Auto and "Start Auto" | The first contract on the board and the day's bout, as the owner opens them. A mat without an opening scene card has no "Let Auto play", so the player presses Auto. | Claude (soak lane) | Done |
| Seeded and deterministic: the Level 30 save and seeded randomness of `scripts/check/story-auto-fixture.mjs`, each chapter from its first space | A given variant plays the same paths every time, so a new failure on it is a change in the build, not in the dice. The clock is set, not frozen: reels and Auto run on real timers. The Daily Bout and the Job Board deal from the variant's day. | Claude (soak lane) | Done |
| Two variants, rotated by the date: (0) run seed 1, page seed 20261218, 2026-12-14; (1) run seed 2, page seed 20261219, 2026-12-16. The night's UTC day number, modulo the list, picks one; `--variant` (and the workflow's optional input) replays either | Lead, Dec 23: different nights cover different seeds and days within the same budget. Both days come before the save's own Daily results, so the day's bout is open. The summary names the variant, so a red night can be replayed exactly. | Lead | Done |
| Quick Duel on Auto: #play's "Start duel →" with the page's own default pick, then the mat answers | Lead, Dec 23. Its fighters come from the page's seeded randomness, so they change with the variant. | Lead | Done |
| Every mat bout plays at the mat's 4× Auto speed (the remembered `auto-speed` setting) | A Quick Duel can run to its 40-round cap; at 1× variant 1's duel was at round 16 after 5 minutes. 4× is the speed a player picks, as on Story and the Ladder, and keeps the night under 45 minutes. A mat bout's limit is 8 minutes. | Claude (soak lane) | Done |
| The fixture grows two exports: `seedCareer` and `openStoryChapter` | The soak seeds the same career and Autopilot as the accessibility checks, at any chapter's first space. `openStoryAuto` is unchanged. The fixture arrives with #519 too; this PR's copy is #519's plus those exports, so whichever merges second takes this one. | Claude (soak lane) | Done |
| One job per part, side by side: one per live Story act and one for the Ladder with the mat bouts, each a job of 45 minutes that stops starting scenarios at 36 | Install and build take about 5 minutes. A scenario not played for time is reported as a failure, so a slower build shows. Each scenario also has its own limit (a chapter 8 min, the Ladder 20, a mat bout 8). On Dec 24 one shared 36 minutes ran out after 14 chapters (30.2 min) and the Ladder, and the three mat bouts were never played (B46). The parts are read from the story package: a small `parts` job lists them (`npm run soak:auto -- --parts`), and the soak job's matrix is that list, so an act that goes live gets its own part with no edit to the workflow (B47). `tests/build/ci-auto-soak.test.mjs` checks every live chapter plays once, in its act's part. | Lead's brief; split by Claude (speed lane), by act on the lead's call (Dec 25) | Done |
| On a failure it uploads `summary.md` and a screenshot per failed scenario (14 days); the summary goes to the run's page every night | The brief. A clear night uploads nothing. | Lead's brief | Done |
| The site is built with `vite build` alone | `npm run build` also runs the type check and the bundle budgets, which verify already gates. The soak fails only on what it plays. | Claude (soak lane) | Done |

## First local run (Dec 23, a 4-core container, with main at a24a7377)

| Scenario | Time | Stops answered | Result |
|---|---:|---:|---|
| Story Act I parry-1 | 105 s | 18 | ok |
| Story Act I bento-1 | 97 s | 16 | ok |
| Story Act I ch-006-1 | 107 s | 16 | ok |
| Story Act I ch-033-1 | 106 s | 19 | ok |
| Story Act I ch-005-1 | 117 s | 17 | ok |
| Story Act II ch-040-1 | 110 s | 18 | ok |
| Story Act II ch-007-1 | 112 s | 19 | ok |
| Story Act II ch-036-1 | 107 s | 20 | ok |
| Story Act II ch-026-1 | 117 s | 18 | ok |
| Story Act II ch-031-1 | 124 s | 20 | ok |
| Ladder run on auto-continue (7 of 7 floors) | 404 s | 12 | ok |
| Daily Bout on Auto | 28 s | 2 | ok (on the rerun; see below) |
| Job Board contract on Auto | 117 s | 3 | FAIL: focus on `<body>` |

All 13 in 27.2 min (1631 s wall, with start-up). A rerun of the last three gave 407 s, 28 s and 117 s with the same stops. The Daily Bout first failed on the soak's own race (it looked for Fight while the desk was still on its loading card); the soak now waits for each start button.

It found one real problem: on a Job Board mat, which has no opening scene card, pressing "Fight! →" on the Face-off leaves focus on `<body>` (`app/mat/match-table.tsx` closes the Face-off without placing focus). The Daily Bout's mat opens a scene card, which takes focus, so it passes. Left for the mat's owner; the soak will report it each night until it is fixed.

## Variant 1, first full run (Dec 23, same container)

Story run seed 2, page seed 20261219, day 2026-12-16; mat bouts at 4×. 14 scenarios in 24.4 min (1465 s wall).

| Scenario | Time | Stops answered | Result |
|---|---:|---:|---|
| Story Act I parry-1 | 127 s | 22 | ok |
| Story Act I bento-1 | 96 s | 17 | ok |
| Story Act I ch-006-1 | 103 s | 18 | ok |
| Story Act I ch-033-1 | 101 s | 17 | ok |
| Story Act I ch-005-1 | 135 s | 22 | ok |
| Story Act II ch-040-1 | 128 s | 19 | ok |
| Story Act II ch-007-1 | 140 s | 22 | ok |
| Story Act II ch-036-1 | 137 s | 22 | ok |
| Story Act II ch-026-1 | 158 s | 25 | ok |
| Story Act II ch-031-1 | 140 s | 22 | ok |
| Ladder run on auto-continue | — | — | not started: the soak's own race (below) |
| Daily Bout on Auto | 32 s | 2 | ok |
| Job Board contract on Auto | 37 s | 3 | FAIL: focus on `<body>` (the same mat bug) |
| Quick Duel on Auto | 95 s | 2 | ok |

Variant 0's mat bouts at 4×: Daily 13 s, Job Board 38 s (the same focus failure), Quick Duel 24 s.

The Ladder did not start on this run: clocking in lands focus on the page's heading a moment later, and the soak's Enter on Auto-continue lost its focus to it. The start now checks that the chain began (its speed control shows) and presses Auto-continue again if not, up to three times. Start-up presses are retried; a stop's answers are not, so a stop that does not resolve still fails.

With both fixes the Ladder passes on both variants: variant 0 in 405 s (12 stops, as before), variant 1 in 467 s (19 stops, three of them Auto-continue back in after a knockout on Floor 7). Variant 1's whole night is therefore about 32 min of soak (24.4 min without the Ladder, plus 7.8), under the 36-minute cap; variant 0's about 30 min with the mat bouts at 4× and the Quick Duel added. A slower runner has 4 to 6 minutes of slack before the cap, which reports what it did not play as a failure.

