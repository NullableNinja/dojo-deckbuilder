# Design note: Story Mode against the level curve (December 2026)

For the lead's decision before Act III opens. Lead's goal (Dec 22): a full first Story play-through, by hand, should land
at about **70% of the top Clearance Level**. Today it would land at 271% once every act ships.

## Where it stands

`scripts/measure/story-credit-measure.mjs` plays every chapter's board with the engine's autopilot and prices each
fight met as a won Story bout played by hand, counted toward the level. One play-through is seed 1; the ceiling counts every
fight slot met over 12 seeds at full plus half (`earnRules.storyReplay.slotShares`). The top Clearance Level is 41,750
Merit counted.

| Act | Arcs | Chapters | Bouts, one play-through | Counted toward the level | Share of the curve |
|---|---|---|---|---|---|
| I | 5 | 5 | 20 | 3,107 | 7.4% |
| II | 9 | 27 | 107 | 16,653 | 39.9% |
| III | 8 | 32 | 120 | 22,872 | 54.8% |
| IV | 6 | 24 | 102 | 20,682 | 49.5% |
| V | 8 | 32 | 104 | 24,184 | 57.9% |
| VI | 6 | 24 | 108 | 25,548 | 61.2% |
| **All** | 42 | 144 | 561 | 113,046 | **270.8%** |

A Story bout counts about 201 toward the level on average (a win at its difficulty with Story's effort bonus, x1.9).
The 70% target is 29,225, so the whole play-through needs to count about **0.26x** what it counts today: about 52 a
bout on average. Live today (the arcs players can play) is 11.5% for one play-through, so nothing has to change until more acts
open.

## Options

**A. Story pays by an act budget (recommended).** Each act gets a share of the 70% as data: Act I keeps today's pay
(7.4%), and each of Acts II–VI gets 12.5%, about 69.9% in all. Each act's bouts are paid at `budget ÷ that act's
measured first play-through`, a multiplier on Story's Merit lines kept in `content/packs.json` by act. Per bout that is
about:

| Act | Budget | Multiplier | A bout counts about |
|---|---|---|---|
| I | 7.4% (today) | 1.00 | 155 → 155 |
| II | 12.5% (5,219) | 0.31 | 156 → 49 |
| III | 12.5% | 0.23 | 191 → 43 |
| IV | 12.5% | 0.25 | 203 → 51 |
| V | 12.5% | 0.22 | 233 → 50 |
| VI | 12.5% | 0.20 | 237 → 48 |

- **For:** it is exact by construction, and a new act cannot break the curve: its budget is set, so its pay follows from it. Story still pays every way in full, and watching keeps its rules.
- **Against:** a late Story bout pays about a third of a Quick Duel win, which the owner may read as "Story pays badly". The tickets and bonuses lines would need the same scale or Story becomes a Ticket farm.

**B. Merit stays, level credit scales.** A Story clearance weight of about 0.26 (data, by event kind). Merit is unchanged, so "203 Merit · 53 toward your level".
- **For:** it is the smallest change.
- **Against:** it reads exactly like the per-bout penalty the owner complained about on Dec 22. Not recommended.

**C. Stretch the curve.** Raise the level totals about 3.9x so 113,046 is 70%, and raise every other mode's pay the same.
- **For:** Story bouts keep their numbers.
- **Against:** it is a rescale of the whole economy, curve revision 5 with its migration, re-pinned measures and a check of every reward table, for one mode's content. Not recommended unless the curve is being redone anyway.

**D. Level-scaled Story credit.** A Story bout's level credit falls as the player's level rises (full at Level 1, about a quarter by Level 20), like an RPG's diminishing XP.
- **For:** early Story feels generous.
- **Against:** a player who reaches Act V at Level 25 finds Story counting almost nothing, the "stops leveling a story player" effect the lead rejected for a share cap.

## Recommendation

Option A, with the act budgets as data and a guard test: the measure's one-play-through share stays within 65–75%, and
no act above its budget plus 10%. Decide the budgets before Act III goes live. Until then nothing changes: live Story
is 11.5% of the curve.
