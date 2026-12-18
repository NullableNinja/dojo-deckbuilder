# Economy before and after (Dec 18, 2026)

What the Dec 17-18 economy work changed, in numbers measured on the shipped data. Owner summary for the morning.

**How this was measured.** The same simulator, today's `scripts/measure/progression-measure.mjs` (a typical player:
60-minute days, 9-minute matches, 55% wins at Certified, a quarter of turns on Auto at 2x), was run against the code and
content at three points:

- **Before #106**: main at `3f9abda6`, just before "Stop penalizing Auto" merged.
- **Before #126**: main at `19584b7c`, with #106 in, but before the Job Board fees and the 1,800-Merit level cap.
- **Now**: main at `2e3e7961` (#106, #126 and #196 merged).

So every difference below comes from the rules and data, not from a change in how play is modelled. "Counted" is Merit
that moves the level bar; "paid" is every Merit the player receives (counted plus Merit-only, which fills Petty Cash).

## 1. Auto rewards: Merit an hour, by hand vs watched Auto vs unwatched Auto

One mode played all day for ten 60-minute days, before #106 → now. "Watched Auto" is every turn on Auto, watched at 2x.
"Unwatched" is every match handed to Auto at once and finished in the background (about 30 seconds of the player's
time per match).

| Mode | By hand (counted) | Watched Auto, counted | Watched Auto, paid | Unwatched, counted | Unwatched, paid |
|---|---|---|---|---|---|
| Corporate Ladder | 969 → 969 | 330 → **573** | 1,201 → 1,157 | 136 → **273** | 808 → 2,001 |
| Story Mode | 919 → 919 | 357 → **640** | 1,204 → 1,276 | 205 → 205 | 1,950 → 2,060 |
| Quick Duel | 627 → 627 | 269 → **478** | 903 → 955 | 79 → **184** | 750 → 1,850 |

- Hand play didn't change, and it still levels fastest in every mode.
- Watching Auto now moves the level bar about 75% faster than before (Ladder 330 → 573 an hour), instead of a third
  as fast as hand play.
- Unwatched Auto still counts least. Its Merit-only pay is higher, but the Timesheet caps it per day, so it can't
  out-level playing.
- The order the owner asked for holds everywhere: by hand > watched Auto > unwatched Auto.

(#126 didn't change these numbers; the before-#126 column was identical to now.)

## 2. Contract fees: the Job Board against the Ladder

The board's Merit an hour (every open contract played once a day) against the Ladder's, for a new career and for one
whose collection is complete (there, every Booster Ticket, the full-board prize included, turns into 50 Merit).

| | Before #106 | Before #126 | Now |
|---|---|---|---|
| Fees: Routine / Standard / Hazardous | 35 / 70 / 110 + Ticket Stub | 35 / 70 / 110 + Ticket Stub | **50 / 100 / 150** + Ticket Stub |
| Full-board prize | 1 Ticket Stub | 1 Ticket Stub | **1 Booster Ticket** |
| New career: board vs Ladder, Merit an hour | 877 vs 859 (102%) | 877 vs 904 (97%) | **978 vs 904 (108%)** |
| Complete collection: board vs Ladder | 1,287 vs 1,299 (99%) | 1,287 vs 1,343 (96%) | **1,446 vs 1,343 (108%)** |

- Contracts pay a little more than the Ladder for the same minutes (108%), as decided. Three contracts a day bound it.
- The 110% ceiling is now a CI test (`tests/today/job-board-premium.test.mjs`); raising fees past it fails the build.
- Fees are flat at every level (lead's call, AE-15): match pay doesn't scale with level, so scaled fees would push the
  board past the ceiling.

## 3. Gold Stars: per fighter, where they come from, and the ceiling

| | Before (Field Commendation) | Now (Personnel Track) |
|---|---|---|
| What a fighter can get | one upgrade, 1 Gold Star | ten levels, **13 Gold Stars** in all |
| Levels that change play | one option, at most +2.7 win-rate points | four: +1 HP (+2.5), a Specialty (Opening Strike +3.3, Opening Guard +3.1 or Quick Start +2.3), the Signature Move (+2.9), +1 HP again (+2.5) |
| Most a fighter gains | +2.7 points | measured **+10.3 to +12.3** points (whole track) |
| Ceiling | 3.5 points per perk | 3.5 per perk, and **12.5 for the whole track** (lead, GS-10) |
| Looks | none | six (two uniforms, Legend File, nameplate, finisher, Black Folder) |

Where Gold Stars come from, as the shipped content pays them:

| Source | Gold Stars |
|---|---|
| Clearance Levels 7, 12, 17, 22, 27 and 30 (two at 30) | 7 |
| Halfway marks of Levels 9, 14, 19 and 24 | 4 |
| A completed booster series (one each) | 9 |
| Story Mode Act I: chapter first clears (153) | 336 |
| Story Mode Act I: finished arcs (42) | 224 |
| **Total** | **581** |

- A full track for all 41 fighters costs 533 Gold Stars, so the shipped supply (581) covers every fighter.
- Story pays about 14 Gold Stars per fighter, spent on that fighter's track first (GS-9). The fighters you play are the
  ones you master.
- The perk sizes come from `scripts/probes/fighter-track-probe.mjs` (1,500 paired seeds). The average fighter wins
  47.8% without the track and about 60% with all of it, the top of the 40-60% balance band.
- Gold Stars aren't touched by #106 or #126: the 1,800-Merit cap changes the Merit needed per level, not the rewards.

## 4. Time to Level 10, 20 and 30 for a typical player

Median hours across eight seeded players.

| | Level 10 | Level 20 | Level 30 |
|---|---|---|---|
| Merit needed (before → now) | 6,000 → 6,000 | 30,600 → 23,750 | 80,400 → 41,750 |
| With time away, before #106 | 8.1 h | 39.5 h | 101.4 h |
| With time away, before #126 (before the cap) | 7.7 h | 37.7 h | 96.4 h |
| **With time away, now** | **7.7 h** | **28.1 h** | **48.4 h** |
| Never away: before the cap → now | 8.1 → 8.0 h | 39.6 → 29.8 h | 102.0 → 51.4 h |
| Everything on Auto, never away: before #106 → before the cap → now | 35.3 → 19.1 → 19.1 h | 210.2 → 114.4 → 87.8 h | over 400 h → 298.3 → **155.1 h** |

- Level 30 now takes a typical player about 48 hours instead of 96: no level costs more than 1,800 Merit, so a level-up
  at Level 20+ fits in an evening.
- The first ten levels are unchanged.
- A player who only ever hands bouts to Auto now reaches Level 30 in about 155 hours (it was out of reach before #106).
  That's still about three times longer than playing, as decided.

## Reproducing these numbers

Check out each commit above, copy today's `scripts/measure/progression-measure.mjs` and `scripts/measure/job-board-measure.mjs`
into it, and run `modeRates(economy, mode, { auto })` with `auto` set to `"none"`, `"all"` or `"handoff"`, then
`typicalHoursToLevels(economy, { away: FIT_AWAY })`, `typicalHoursToLevels(economy, {})` and
`typicalHoursToLevels(economy, { auto: "handoff", horizon: 400 })`, and `shippedPremium(economy, { passRates: await
clausePassRates() })`. The decisions behind each change are in `docs/decisions/auto-rewards.md`,
`docs/decisions/auto-economy.md` and `docs/decisions/gold-stars.md`.
