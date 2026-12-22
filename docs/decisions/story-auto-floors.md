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
