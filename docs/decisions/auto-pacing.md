# Decisions: push/auto-pacing-study (Auto pacing case study)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push. The study is
docs/design/auto-pacing-case-study.md; its numbers come from scripts/measure/auto-pacing-measure.mjs.

| ID | Decision | Why |
| --- | --- | --- |
| AP-1 | Measure pacing as minutes of play per level-up, from a career set at Levels 1, 5, 10, 20 and 30, one way of playing, one 60-minute session a day | That is the owner's question ("a level-up on Auto in a reasonable single play session"); one way at a time shows each Auto cut on its own. |
| AP-2 | Calibrate every proposal per minute against hand play, and derive its data from the payout code | A Ladder reel lasts about 1 minute and a hand bout about 7, so per-bout pay either farms or starves. |
| AP-3 | Watched Auto counts in full; Auto pays by the minute; unwatched Auto is capped by a room per Timesheet source | No comparable game charges watching to an idle cap; a room per source keeps sparring and the Quarterly Review where they are. |
| AP-4 | Recommend Target B: watched Ladder Auto at 80% of hand per minute, unwatched at 35%, no level over 1,800 Merit | The only target that gives an evening level-up at every level while hand play keeps a 1.2 to 3 times edge. |
| AP-5 | Decided by the lead for the owner (Dec 18): ship the curve cap (no level over 1,800; Level 30 at 41,750; 1,800 for each post-30 reward); a session is 60 minutes; on-the-clock filing and retiring the hand-off cap are deferred | The owner delegated it; the Auto-and-economy lane ships B's numbers and the cap in its Step 2 PR. |
