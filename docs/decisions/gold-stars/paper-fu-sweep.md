# Decision: the game is called Dojo Deckbuilder; Paper-Fu is the martial art

| ID | Decision | Why |
|---|---|---|
| GS-16 | Every player-facing string calls the game **Dojo Deckbuilder** (or "Dojo", "the game"). "Paper-Fu" stays only where the lore means the martial art: the rulebook's origin paragraph, three World Story paragraphs and one case briefing, kept as exact JSON paths in `tests/shell/game-name.test.mjs`. Internal names (`paper-fu-*` storage keys and save formats, event names, `--pf-*` tokens, comments) are unchanged. The store copy (docs/store/) never uses Paper-Fu, and makes no "No ads", offline or friend-duel claim. | Owner, Dec 18, 2026, relayed by the lead: "Paper-Fu is NOT its name." Then, on #314: **"Paper-Fu IS the name of the martial art the Department officially recognizes."** Renaming storage keys would break saves for no player benefit, and lore copy changes one piece at a time (AGENTS.md). |
| GS-17 | The lead's review of #314 (F1 to F9). The foil reveal's card back reads "Dojo" like every other back, and the guard checks every card-back mark. Downloads are named `dojo-deckbuilder-cloud-data-YYYY-MM-DD.json` and `dojo-deckbuilder-forge-binder-YYYY-MM-DD.json`. The Daily's outbound share line names the game ("Dojo Deckbuilder Daily #N · …"); on screen it is "Daily Bout #N", the mode's own name. The Fundamentals finale keeps "Welcome to Paper-Fu. A white belt is a beginning…", because a white belt is a rank in the martial art. The rulebook's chapter 1 opens "A card game about Paper-Fu, a government-approved martial art, …" so the game is not called a martial art. The guard matches any case and any dash, allows the old name only inside internal-id tokens (never in a file name), also scans engine strings, the service worker, HTML and CSS `content:`, and pins each lore field to its exact allowed words. | Lead (Sensei Merge), #314 review, Dec 18, 2026. Every gap was confirmed by grep or a mutation test, and each mutation now fails the guard. |

## How to add a lore line

A new sentence where Paper-Fu means the Department-recognized discipline goes into `LORE` in the guard test by its JSON path and the exact words that name the discipline, with a one-line reason. Any other mention in that field still fails. A sentence that names the game says Dojo Deckbuilder. If a kept line changes, the guard's last lore test fails until its entry is updated or removed.

## Backlog idea (F9)

The rulebook's first chapter keeps the id `1-welcome-to-paper-fu`, because ids stay. A later lane could add an alias (`1-welcome-to-dojo-deckbuilder` redirecting to it) so a new link reads right. That's an idea only; nothing is queued.
