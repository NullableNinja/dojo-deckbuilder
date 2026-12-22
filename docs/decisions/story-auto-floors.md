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

| Bout | Before | After |
|---|---|---|
| Boss, Parry | 56% (min 13%) | 89% (n=20, min 50%) |
| Elite, Karen | 52% | 75% |
| Fights | Broski 66%, Gramma (pinned) 53%, CORE-029 69% | Steve 95%, Broski 82%, Gramma 81%: average 86% |
| Carbons | 94% / 75% | 100% / 94% |
| Chapters won | 11 of 14 | 20 of 20 |

- **Roster.** CORE-029 (a 71% match for Bento at a fresh run) is replaced by Steve (88%). Steve is already in the case's story, at Parry's falling class. Broski stays.
- **HP.**
  - Fights and Carbons: `opponentHp` 12.
  - Gramma's pinned soup inspection (t10): `opponentHp` 9. She stays pinned, as the board's label says she is there.
  - Karen: 15.
  - Parry: 16. He is the boss in the case's scenes, so he is tuned by HP.
- **The goal.** The board goal is unchanged on the simulator: 49%.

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
