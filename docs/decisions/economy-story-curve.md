# Design note: Story Mode against the level curve (December 2026)

For the lead's decision before Act III opens. Lead's goal (Dec 22): a full first Story play-through, by hand, should land
at about **70% of the top Clearance Level**. Today it would land at 205–271% once every act ships.

## Where it stands

`scripts/measure/story-credit-measure.mjs` lists every chapter's fight slots from its structure and prices each through
the payroll as a Story bout won by hand, counted toward the level. **One play-through** is each docket fight and the
boss won once: the least a first run plays. A real first run also meets some Carbon challenges and event fights; one
seeded autopilot run of every chapter (the script's earlier sampling version, in git history) met 561 bouts and counted
113,046 (271%). The top Clearance Level is 41,750 Merit
counted.

| Act | Chapters | One play-through (docket) | Share of the curve |
|---|---|---|---|
| I | 5 | 2,295 | 5.5% |
| II | 27 | 12,393 | 29.7% |
| III | 32 | 17,696 | 42.4% |
| IV | 24 | 14,400 | 34.5% |
| V | 32 | 22,208 | 53.2% |
| VI | 24 | 16,656 | 39.9% |
| **All** | 144 | 85,648 | **205.1%** |

So a first play-through counts 2.05x (docket only) to about 2.7x (a typical run) the whole curve. To land at about 70%
by hand, Story's per-bout level credit has to fall to about **0.26–0.34x** of today's. Live today (the arcs players can
play) is 9.9% for the docket (8.8% at #420; Act II's new cases added a chapter), so nothing has to change until more
acts open.

## Constraint (lead, Dec 22)

Any option must keep a Story bout's visible Merit within about 25% of a hand Ladder bout's. Decision deferred until
Act III is close (between act budgets and stretching the curve); no change now.

## Options

**A. Story pays by an act budget (recommended).** Each act gets a share of the curve as data, and its bouts are paid at
`budget ÷ that act's docket play-through` (a multiplier on Story's Merit lines, by act, in `content/packs.json`).
Budgets are set on the docket, with headroom for the Carbon and event fights a real run adds (about 1.3x): Act I keeps
today's pay (5.5%), and each of Acts II–VI gets 10% of the docket, so about 55.5% docket and about 72% for a typical
first run.

| Act | Docket budget | Multiplier |
|---|---|---|
| I | 5.5% (today) | 1.00 |
| II | 10% (4,175) | 0.34 |
| III | 10% | 0.24 |
| IV | 10% | 0.29 |
| V | 10% | 0.19 |
| VI | 10% | 0.25 |

- **For:** it is exact for the docket by construction, and a new act cannot break the curve: its budget is set, so its pay follows from it. Story still pays every way in full, and watching keeps its rules.
- **Against:** a late Story bout pays a fifth to a third of a Quick Duel win, which the owner may read as "Story pays badly". The tickets and bonuses lines would need the same scale or Story becomes a Ticket farm.

**B. Merit stays, level credit scales.** A Story clearance weight of about 0.26–0.34 (data, by event kind). Merit is unchanged, so "203 Merit · about 60 toward your level".
- **For:** it is the smallest change.
- **Against:** it reads exactly like the per-bout penalty the owner complained about on Dec 22. Not recommended.

**C. Stretch the curve.** Raise the level totals about 3–3.9x so a first play-through is 70%, and raise every other mode's pay the same.
- **For:** Story bouts keep their numbers.
- **Against:** it is a rescale of the whole economy, curve revision 5 with its migration, re-pinned measures and a check of every reward table, for one mode's content. Not recommended unless the curve is being redone anyway.

**D. Level-scaled Story credit.** A Story bout's level credit falls as the player's level rises (full at Level 1, about a quarter by Level 20), like an RPG's diminishing XP.
- **For:** early Story feels generous.
- **Against:** a player who reaches Act V at Level 25 finds Story counting almost nothing, the "stops leveling a story player" effect the lead rejected for a share cap.

## Recommendation

Option A, with the act budgets as data and a guard test: the measure's docket play-through stays within 50–60% of the curve
(about 65–78% for a typical run), and no act above its budget plus 10%. Decide the budgets before Act III goes live. Until then nothing changes: live Story
is 9.9% of the curve (docket).
