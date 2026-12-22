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

