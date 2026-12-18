# Decisions: test integrity, the Story hand-back seed (push lane R1)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| R1-15 | The Story hand-back equivalence runner uses seed 6 instead of 5; only its digest is re-recorded | The lead (Dec 18). Seed 5's bout ends by knockout inside the two hand-played turns, so its case recorded `handBack: null` and tested nothing about the hand-back. 6 is the smallest seed outside the shared set that reaches it. Only this runner's seeds change (HAND_BACK_SEEDS in tests/equivalence/story.test.mjs); every other runner keeps the shared SEEDS. Recording ran story.test.mjs alone: one runner (story-hand-back) and one case (seed-5 -> seed-6) changed in digests.json, the other five cases identical. The coverage test now requires all 6 cases to reach the hand-back (it was 5 of 6). | Claude (push lane R1) | Done |
