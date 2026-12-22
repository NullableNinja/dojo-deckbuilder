# Decisions: a watched Ladder reel counts by the time it played (December 2026)

Same columns as docs/owner-decisions.md; the lead folds these rows into the main log. Lead's calls (Dec 22, the owner
delegated them): "an hour watched levels you as fast as an hour played", whatever the reel's length, and the rule as the
lead's review of #423 set it. It lands with the reel lane's #411 (reels about 45% shorter, timed by
`app/mat/reel-timing.ts`); #423 is stacked on #411's branch and merges as one. Supersedes
docs/decisions/reel-pacing-credit.md.

| # | Topic | Decision | Who | Status |
|---|---|---|---|---|
| LRT-1 | Ladder reel credit | Each watched Ladder reel counts toward the level `min(1, k × watchedSeconds ÷ reelSeconds)`: the seconds it played on screen over its own 1× length (`reelPlannedSeconds`: the face-off and every beat's hold), times `earnRules.clearance.watchedReelShare[source]`. `ladder-watched` (the stop's one-tap reel) has k 0.89; `auto-continue-watched` (the chain's Watch view, a new free source) has k 0.56. Watching faster plays fewer seconds, so it counts less. `referenceBeatSeconds` and `referenceReelSeconds` are gone; `reelBeats` stays on receipts for the record. Engine: `engine/economy/watched-source.mjs`. | Lead; Claude (economy lane) | Done in push/ladder-time-credit-411 |
| LRT-2 | Calibration | `scripts/measure/auto-pacing-measure.mjs` `watchedReelShareFor`: the largest k, to a hundredth, at which an hour of that way at 1× counts no more than an hour of the Ladder by hand (1,330). It plays the real payroll over 72 seeded reels (`scripts/measure/ladder-reels.mjs`: p10 11 s, median 18 s, p90 27 s) with each way's time between reels (19.6 s for the stop, 5 s for the chain), each reel and the run's commendation filed as the game files them. Result at 1×: stop 1,278 (−3.9%), chain 1,308 (−1.7%); 2× 937 / 1,113; 4× 482 / 818. `tests/career/reel-seconds-credit.test.mjs` pins data = calibration, 1× within −5%..0% of hand for both, and 2× and 4× under 1×. | Lead; Claude (economy lane) | Done |
| LRT-3 | The run's commendation | Its watched part counts by the run's watched bouts' pace (the share of their 1× length they played, `watchedPace`, recorded per bout as `pace`) times the same k, instead of in full. Without this, watching the chain at 2× counted more an hour than at 1× (more runs an hour, each commendation in full). | Claude (economy lane) | Done |
| LRT-4 | Words | Ladder copy says "Level progress follows your time" where it said a watched reel counts in full: the stop panel, the Field Manual, the run's Merit line. A reel counted by its time gets a payroll line ("Watched reel: level progress follows your time") and a time-based level reason. | Lead; Claude (economy lane) | Done |
| LRT-5 | Story wording | Story's line is the lead's: "Watching at normal speed counts in full. Speeding up or skipping counts the time you watched." Story's level credit is unchanged (#404). | Lead; Claude (economy lane) | Done |
