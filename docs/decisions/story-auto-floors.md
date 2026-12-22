# Story on Auto: the real-engine floors (owner priority B)

Story on Auto must not punish the player. Every live chapter's bouts are held to floors on the **real engine**: the match engine, the odds sheet's fixed seed set, at each bout as an Auto run meets it (`boutOdds` in `engine/story/odds.mjs`, played by `playSagaBout`). The quick simulator (`simBout`) is not the measure.

| Bout | Floor |
|---|---|
| Routine fights | average at least 85%, and no opponent under 75% |
| Carbons | at least 80% |
| Elites | at least 70% |
| Boss | at least 75% |

**How it is tuned: content only.** Change the opponent roster (routine fights and Carbons) first, then pinned tiles, then per-kind `opponentHp` (`bouts.fights`, `bouts.elite`, `bouts.boss`, or a pinned tile's `bout`). Global HP knobs come last. A boss who speaks in the chapter's scenes stays, and is tuned by HP. Each PR shows before and after numbers, measured over at least 14 Auto runs.

## AF-1. Bento's case (bento-1)

Measured with the Auto floor check's own runs (`npm run story:auto-floor`: seeds 1–14, `scripts/story/auto-floor.mjs`).

| Bout | Before (Economy's audit) | After |
|---|---|---|
| Boss, Parry | 43% | 86% |
| Elite, Karen | 43% | 72% |
| Fights (average) | Broski 65%, Gramma (pinned t10) 48%, CORE-029 65% | 87%: Steve 92%, the squirrels 90%, Gramma 82% |
| Carbons | 94% | 100% |
| Chapters won | 11 of 14 (fewer in Economy's audit) | 14 of 14 |

- **Roster.** CORE-029 and Broski are replaced by Steve and the squirrels in the fights and Carbons. Against Bento at a fresh run they read 88% and 96%, against 71% and 83%. Steve is already in the case's story.
- **HP.**
  - Fights and Carbons: `opponentHp` 11.
  - Karen: 12.
  - Parry: 16. He is the boss in the case's scenes, so he is tuned by HP.
- **The known list.** Five cells came off: boss mean, elite mean, fight mean, Broski's per-bout floor and CORE-029's per-bout floor. One stays: **Gramma's pinned soup inspection**, at a 63–50% worst bout when Bento reaches her hurt.
  - She stays pinned, because the board's label names her.
  - A pinned tile's own `opponentHp` is not read: the engine takes a fight's HP from `bouts.fights`. So her cell can only move with the whole roster's HP.
- **The goal.** The board goal is unchanged on the simulator.


## AF-2. Act II's key line: Davey, C-07, the Rebooter and Clip (ch-040-1, ch-007-1, ch-036-1, ch-026-1)

All four shared Bobby (CORE-031) as a routine opponent and Carbon. On the real engine he beat these protagonists far too often: routine fights 67–83%, Carbons 74–84%, with minimums of 25–50%.

- **Roster.** Steve (CORE-033) replaces Bobby in all four. He is a 92–96% match for each protagonist at a fresh run, and he was met in Act I. The squirrels stay.
- **HP.**
  - The fights and Carbons have `opponentHp` 14. This also covers the Rebooter's "Spar Davey to warm up" event, a fight bout against Davey.
  - The Rebooter's boss, C-07, is at 22. C-07 speaks in that case's scenes, so it is tuned by HP alone.
- **Bosses and elites.** The other bosses and elites are unchanged. They rise with the run, now that it no longer loses to Bobby.

Measured on the real engine over 14 Auto runs (20 for the Rebooter's), at each bout as met:

| Chapter | Boss | Elite | Fights | Carbons | Won |
|---|---|---|---|---|---|
| Davey (ch-040-1) | 93% → **97%** | 73% → **86%** | Bobby 71%, squirrels 100% → Steve **94%**, squirrels **100%** | 82/98% → **94/100%** | 13 → **14** of 14 |
| C-07 (ch-007-1) | 85% → **96%** | 100% → **100%** | Bobby 74%, squirrels 97% → Steve **99%**, squirrels **98%** | 78/93% → **92/100%** | 13 → **14** of 14 |
| the Rebooter (ch-036-1) | 79% → **92%** | 77% → **77%** | Bobby 83%, squirrels 92%, Davey (event) 72% → Steve **99%**, squirrels **99%**, Davey **92%** | 84% → **100%** | 12 of 14 → **20 of 20** |
| Clip (ch-026-1) | 86% → **94%** | 79% → **77%** | Bobby 67%, squirrels 88% → Steve **94%**, squirrels **94%** | 74/96% → **88/98%** | 14 → **14** of 14 |

The board goals on the simulator stay in the 22–58% band: Davey 47%, C-07 53%, the Rebooter 54%, Clip 37%.

On the Auto floor check's own runs (seeds 1–14), all four pass every floor and every run is won (56 of 56). The lowest cells are C-07's boss at 86%, the Rebooter's boss at 85%, the Rebooter's elite Davey at 79%, and Clip's Carbon Steve at 91%. Their known cells came off the list.
