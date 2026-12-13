# Quarterly Review V2: the weekly raid

The Quarterly Review can be dealt as a **weekly raid Boss** instead of the Regional Manager. It is opt-in and **off by
default**: `content/quarterly-review.json` `raidRevision` is `1` (the Regional Manager); `2` deals the raid. Nothing else
changes while it is off: the classic review, its saves and its equivalence digests are untouched.

| Piece | Where |
|---|---|
| The flag | `content/quarterly-review.json` `raidRevision`, read by `raidActive()` in `app/today/quarterly-review.ts` |
| Raid data (4 Bosses, encounters, phase plans) | `content/quarterly-raid.json` |
| Rotation, team, setup, validation | `app/today/quarterly-raid.ts` |
| The page (lazy-loaded only while the flag is on) | `app/today/quarterly-raid-panel.tsx` |
| Coaching loop (shared with the classic review) | `app/today/quarterly-coaching.ts` |
| Mechanics tally | `engine/bosses/boss-v2-tally.mjs` |
| "Break it" coaching habit | `engine/bots/aim-at-parts.mjs` (`aimAtParts` in `GAME_PLAN_HABITS`) |
| Tests | `tests/today/quarterly-raid.test.mjs`, `tests/today/quarterly-raid-sim.test.mjs` (slow tier) |
| Sim report | `npm run raid:measure [seeds]` (`scripts/measure/quarterly-raid-sim.mjs`) |

## The fight

A raid is a one-stage Boss Blitz under **Boss rules revision 2** (`docs/boss-encounter-v2.md`,
`engine/bosses/boss-v2-game.mjs`), so it reuses the V2 runtime rather than forking it: one announced plan per Boss Turn,
the five verbs (`strike`, `guardUp`, `status`, `deadline`, `armorPart`) and forward-only phases. Two generic additions
make it possible, both inert for every existing fight:

- **Carried encounters.** A setup may carry `bossEncounters` (one V2 encounter per planned stage). The game validates
  each, checks it is written for the seated Profile and stage, and stamps it on the setup, so a raid save replays the
  encounter it was played with even after the content changes. Without it, the roster's encounters are used as before.
- **Encounter HP.** A V2 encounter may state `hp`, the Boss's core HP in place of the Stage card's.

Each raid Boss is a Boss Profile that fits the raid's stage (`final-boss`) with a three-phase raid encounter. Later
phases are gated by HP (damage tiers, `hpFractionAtMost`) or a mechanic (`partBroken`). Every raid passes
`fairnessProblems` (no Boss Turn can K.O. a fighter from full HP; high pressure has a counter).

| Raid Boss | Profile | Phase 1 | Phase 2 | Phase 3 |
|---|---|---|---|---|
| The Annual Audit | 001 | Audit window (deadline) | at 150 HP: evidence binder (armor part) | at 90 HP: two strikes on some turns |
| The Board Meeting | 003 | Lectern (armor part), a Guard every turn | once the lectern breaks: the vote (deadline) | at 90 HP: two strikes on some turns |
| The Trolley Inspection | 007 | Parking meter (deadline) | at 150 HP: wheel clamp (armor part) | at 90 HP: two strikes on some turns |
| The Recall Notice | 010 | Shrink-wrap (armor part) | once it splits: recall date (deadline), Guards | at 90 HP: two strikes on some turns |

**Rotation.** Weeks are counted from the epoch ISO week (`weekOrdinal`). Each cycle of four weeks deals every raid Boss
once, in an order seeded by the cycle; a cycle that would open with the Boss the last one closed on swaps its first two,
so no Boss runs two weeks in a row. The week's seed fixes the fight's seed and the loaned crew: your fighter leads a
team of three, the other two are the week's crew (the same for everyone).

## Coaching and Take over

The watched auto-battle, the coaching calls and Take over are kept (decision 6). Calls come every 2 rounds from round 3
(at most 6) **and whenever the raid Boss enters a new phase**. Each phase names **one coaching plan of its own**
(`phasePlans`), offered beside the three standing plans at that phase's calls; a "break it" plan uses the generic
`aimAtParts` habit to aim Attacks at an intact armor part. A call is a control entry, so the save replays it (the
session resolves phase plans by id in `app/today/quarterly-plans.ts`). Take over cuts at the beat on screen and continues
the same raid on the mat, filed under the week's review event.

## Score, records and rewards

- **Score:** damage to the raid Boss's core, plus a separate **mechanics handled** tally (armor parts broken + deadlines
  pushed back by damage), read from the fight's events by `mechanicsHandled` (decision 7). The raid report and the mat's
  result show both, with the deepest phase reached.
- **Records:** personal only (decision 8): the week's best damage, the week's best mechanics handled, last week's best.
  No leaderboard. The mechanics best is written to the review record only by a raid attempt; a classic record never gains
  the field.
- **Rewards:** unchanged. The weekly damage milestones (`content/packs.json` `earnRules.weeklyBoss`) still pay once a
  week, and the bout is filed through `careerStore.fileResult`. The mechanics tally pays nothing. The attempt counter
  (3 a day) and the ISO week key are shared with the classic review.

## Sim (Certified, 20 seeded weeks per raid Boss)

`npm run raid:measure 20`. Damage to the core (200 HP); "Certified, aim" adds the `aimAtParts` habit; "your agent" is the
Auto agent the review coaches, on the opening plan.

| Raid Boss | Your seat | Min | P25 | Median | P75 | Max | Mean | Avg rounds | Avg mechanics | Avg phase | Cleared |
|---|---|---|---|---|---|---|---|---|---|---|---|
| annual-audit | Certified | 54 | 66 | 71 | 76 | 80 | 70.0 | 13.7 | 3.0 | 2.0 | 0/20 |
| annual-audit | Certified, aim | 51 | 60 | 66 | 80 | 103 | 71.0 | 13.5 | 3.9 | 2.0 | 0/20 |
| annual-audit | your agent | 59 | 67 | 72 | 85 | 88 | 72.8 | 13.8 | 3.0 | 2.0 | 0/20 |
| board-meeting | Certified | 42 | 60 | 69 | 86 | 107 | 72.7 | 13.8 | 0.0 | 1.0 | 0/20 |
| board-meeting | Certified, aim | 37 | 55 | 63 | 76 | 107 | 65.2 | 12.5 | 3.0 | 2.0 | 0/20 |
| board-meeting | your agent | 45 | 62 | 81 | 96 | 133 | 79.0 | 14.0 | 0.0 | 1.2 | 0/20 |
| trolley-inspection | Certified | 72 | 91 | 96 | 107 | 130 | 97.3 | 11.0 | 3.0 | 2.1 | 0/20 |
| trolley-inspection | Certified, aim | 67 | 88 | 103 | 119 | 140 | 101.2 | 10.9 | 4.0 | 2.0 | 0/20 |
| trolley-inspection | your agent | 65 | 95 | 106 | 116 | 153 | 104.2 | 11.0 | 3.0 | 2.3 | 0/20 |
| recall-notice | Certified | 55 | 88 | 108 | 124 | 171 | 106.5 | 13.7 | 0.0 | 1.5 | 0/20 |
| recall-notice | Certified, aim | 67 | 76 | 94 | 123 | 143 | 97.0 | 11.1 | 3.0 | 2.1 | 0/20 |
| recall-notice | your agent | 71 | 91 | 99 | 106 | 187 | 105.8 | 13.0 | 0.0 | 1.4 | 0/20 |

The medians sit around the economy model's assumed weekly 90 damage (`scripts/measure/progression-measure.mjs`
`reviewDamage`), above the classic review's measured spread. Milestones still pay at most once a week, so the weekly
Merit ceiling is unchanged; reaching it becomes more common while the raid is on.
