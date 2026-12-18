# Decision: the game is called Dojo Deckbuilder; Paper-Fu is the martial art

| ID | Decision | Why |
|---|---|---|
| GS-16 | Every player-facing string calls the game **Dojo Deckbuilder** (or "Dojo", "the game"). "Paper-Fu" stays only where the lore means the martial art: the rulebook's origin paragraph, three World Story paragraphs and one case briefing, kept as exact JSON paths in `tests/shell/game-name.test.mjs`. Internal names (`paper-fu-*` storage keys and save formats, event names, `--pf-*` tokens, comments) are unchanged. The store copy (docs/store/) never uses Paper-Fu, and makes no "No ads", offline or friend-duel claim. | Owner, Dec 18, 2026, relayed by the lead: "Paper-Fu is NOT its name." Then, on #314: **"Paper-Fu IS the name of the martial art the Department officially recognizes."** Renaming storage keys would break saves for no player benefit, and lore copy changes one piece at a time (AGENTS.md). |

## How to add a lore line

A new sentence where Paper-Fu means the Department-recognized discipline goes into `LORE` in the guard test by its JSON path, with a one-line reason. A sentence that names the game says Dojo Deckbuilder. If a kept line changes, the guard's last lore test fails until its entry is updated or removed.
