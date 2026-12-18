# Decisions: test integrity, the can't-fail audit's leftovers (push lane R1)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| R1-12 | The test runner collects test files at any depth and refuses ones it would never run | scripts/check/run-tests.mjs collected only tests/*.test.mjs and tests/<folder>/*.test.mjs, so a test at tests/a/b/x.test.mjs, or named *.test.js, would never run, with no warning (none does today: all 390 sit at that depth). It now walks tests/ recursively (fixtures excluded) and throws on a `*.test.<ext>` that isn't .mjs. tests/build/run-tests.test.mjs covers it; 391 files collected, the same 369 fast / 22 slow split. | Claude (push lane R1) | Done |
| R1-13 | The Story hand-back runner must reach the hand-back in at least 5 of its 6 seeds | In tests/equivalence, story-hand-back seed 5 ends by knockout inside the two hand-played turns and records `handBack: null`, so it checks nothing about the hand-back. The other five recorded digests would still catch a broken hand-back, so this is a coverage gap, not a test that can't fail. A new plain test replays take-over and two hand turns for every seed and requires at least 5 hand-backs (it names the seeds that reach it), so the runner can't quietly drift to mostly-null cases. Swapping seed 5 for one that reaches the hand-back would change the recorded case set and need a digest re-record, which is the lead's call; not done here. | Claude (push lane R1) | Done |
