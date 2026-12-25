# Design note: Story Mode against the level curve (December 2026)

Lead's goal (Dec 22): a full first Story play-through, by hand, should land at about **70% of the top Clearance Level**.
Decided Dec 23 (below): an act budget, with every act at today's pay. The full planned docket lands at 43.1% of the curve
(about 57% for a typical run), inside a 40-50% band that a test holds.

## Decision (lead, Dec 23)

| # | Decision | Where |
|---|---|---|
| SC-1 | **Story pays by an act budget, as data.** Each act has a `budget` (the most its docket first play may count toward the top level, as a share of it), `plannedChapters` (its chapters once every arc is converted: one chapter per arc) and a `payScale` on every Story bout's Merit in the act. The payroll reads the scale through the bout's act (the engine's bout carries its arc's `act`, the event and the receipt pass it on); there is no act-ID branch. | `content/packs.json` `earnRules.storyActs`; `engine/economy/story-replay.mjs` `storyActScale`; `engine/economy/payroll.mjs`; `engine/story/bouts.mjs`; `app/story/story-chapter.ts`; `app/career/career-match.ts` |
| SC-2 | **The planned docket is projected, not read from the Classic chapters.** Live arcs are the converted ones and are measured as they are; each act's chapters still to convert (`plannedChapters` less its live chapters) are priced at the live chapters' mean first play (873 a chapter today) times the act's scale. The Classic chapters still in unconverted arcs (four per arc, at harder difficulties) are archived on conversion and never priced. | `scripts/measure/story-credit-measure.mjs` `plannedStoryDocket` |
| SC-3 | **Every act stays at scale 1.** Pay is never cut retroactively: Acts I-IV keep today's rate, and at that rate Acts V-VI already fit (raising them to reach a higher target was rejected). Budgets are today's projection rounded up to the next half point. | `earnRules.storyActs.acts` |
| SC-4 | **The guard.** The full planned docket stays at 40-50% of the curve (about 53-66% for a typical run with Carbons and event fights, near the 70% goal); no act counts more than its budget plus 10% (of the budget); Acts I-IV keep scale 1 and 873 first play per live chapter; each act's `plannedChapters` equals its arcs. Changing an act's chapters, a difficulty or a scale shows up here first. The live docket also stays at or under 70% (tests/career/owner-path-audit.test.mjs). | `tests/career/story-act-budget.test.mjs` |

| Act | Live chapters | Planned chapters | Scale | Docket first play | Share of the curve | Budget |
|---|---|---|---|---|---|---|
| I | 5 | 5 | 1 | 4,365 | 5.1% | 5.5% |
| II | 9 | 9 | 1 | 7,857 | 9.2% | 9.5% |
| III | 8 | 8 | 1 | 6,984 | 8.2% | 8.5% |
| IV | 6 | 6 | 1 | 5,238 | 6.2% | 6.5% |
| V | 0 | 8 | 1 | 6,984 | 8.2% | 8.5% |
| VI | 0 | 6 | 1 | 5,238 | 6.2% | 6.5% |
| **All** | 28 | 42 | | 36,666 | **43.1%** | 44.5% |

Level 30 is at 85,000 (curve revision 5). `node --experimental-strip-types scripts/measure/story-credit-measure.mjs`
prints this table. Act IV's six live cases (#650's key line and #665's four side cases) price at 873 each, the projected rate, so its row reads the same as when it was projected.

**What the earlier figures got wrong.** This note first measured "144 chapters, 205%" (and later `--all` read 102
chapters, 141.6%) by pricing every Classic chapter still in the unconverted arcs. Converted acts keep one chapter per
arc, so the plan is 42 chapters. At the time a 55% target would have meant raising Acts V-VI 1.83x, not capping them.

## History (Dec 22)

The first version of this note priced the Classic chapters as if they would all ship, on the revision 4 curve, and
weighed the options below against that. Its figures are in git history; the table above replaces them.

## Constraint (lead, Dec 22)

Any option must keep a Story bout's visible Merit within about 25% of a hand Ladder bout's. Decision deferred until
Act III is close (between act budgets and stretching the curve); no change now.

## Options

**A. Story pays by an act budget (recommended; adopted Dec 23 with every act at scale 1, above).** Each act gets a share of the curve as data, and its bouts are paid at
`budget ÷ that act's docket play-through` (a multiplier on Story's Merit lines, by act, in `content/packs.json`).
Budgets are set on the docket, with headroom for the Carbon and event fights a real run adds (about 1.3x). On the real
42-chapter plan every act already fits at a multiplier of 1 (SC-3).

- **For:** it is exact for the docket by construction, and a new act cannot break the curve: its budget is set, so its pay follows from it. Story still pays every way in full, and watching keeps its rules.
- **Against:** a multiplier under 1 would make a late Story bout pay less than an early one, which the owner may read as "Story pays badly". The tickets and bonuses lines would then need the same scale or Story becomes a Ticket farm. Moot while every act is at 1.

**B. Merit stays, level credit scales.** A Story clearance weight below 1 (data, by event kind). Merit is unchanged, so "203 Merit · about 60 toward your level".
- **For:** it is the smallest change.
- **Against:** it reads exactly like the per-bout penalty the owner complained about on Dec 22. Not recommended.

**C. Stretch the curve.** Raise the level totals so a first play-through is 70%, and raise every other mode's pay the same. Not needed on the real plan (43.1%).
- **For:** Story bouts keep their numbers.
- **Against:** it is a rescale of the whole economy, curve revision 5 with its migration, re-pinned measures and a check of every reward table, for one mode's content. Not recommended unless the curve is being redone anyway.

**D. Level-scaled Story credit.** A Story bout's level credit falls as the player's level rises (full at Level 1, about a quarter by Level 20), like an RPG's diminishing XP.
- **For:** early Story feels generous.
- **Against:** a player who reaches Act V at Level 25 finds Story counting almost nothing, the "stops leveling a story player" effect the lead rejected for a share cap.

## Recommendation (Dec 22, superseded by the decision above)

Option A, with the act budgets as data and a guard test: the measure's docket play-through stays within 50–60% of the curve
(about 65–78% for a typical run), and no act above its budget plus 10%. Decide the budgets before Act III goes live. Until then nothing changes: live Story
is 9.9% of the curve (docket).
