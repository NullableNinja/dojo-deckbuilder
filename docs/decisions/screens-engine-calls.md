# Decisions: screens/engine-calls (PR #91)

Folded into docs/owner-decisions.md by the lead at the end of the Dec 17 push.

| ID | Decision | Why |
| --- | --- | --- |
| SN-4 | Lane 03 call: Story spaces late binding: Keep the late-bound resolver table in engine/story/spaces.mjs; do not move resolvers onto `env` in chapter-run.mjs. | it breaks the board/space/effect cycle with no behaviour change, and the Story rebuild lane owns that code now. |
| SN-5 | Lane 05 call: the 1v1 final K.O.: A finished match files a "knockout" entry for each knocked-out seat its log does not name when it was won by knockout (engine/scoring.mjs `filedEvents`, used by the Rivalry filing). The engine log itself is untouched. | a 1v1 Quick Duel's winning K.O. was never counted; adding it at filing keeps the certified Quick Duel log and every digest as they are. |
| SN-6 | Lane 06 calls: ghosts and drafts: Move `GHOST_LIMITS` into canonical JSON only when ghost floors ship; no per-card copy cap; the bot draft chooser belongs to the Hiring Round lane; drafted cards stay on top of the starter deck. | nothing ships ghost floors yet, and no rules data asks for a copy cap or a deck replacement. |
| SN-7 | Lane 10 call: package.json `sideEffects`: Leave it to PR #65 (lane 47), which adds `sideEffects` with its tree-shaking test. | one change, one owner. |
| SN-8 | Lane 40 call: `launch(request)`: Keep the name `launch(request)` (app/play/launch.ts). | the event kind alone does not decide a match; the request carries fighters, seed, table and the event. |
| SN-9 | Lane 45 call: seeded practice opponents: The Forge test bench and Personnel's "fight as" pick their opponent from the match's own seed with the engine's Rng (app/play/practice-opponent.ts), not Math.random; a Forge rematch keeps its opponent. Pay grades and the Office Pool switches stay with the economy lanes (PR #62). | seeded RNG only, so a match is its setup + decisions. |
