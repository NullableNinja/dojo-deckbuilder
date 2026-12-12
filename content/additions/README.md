# Drop-in content

Each folder here takes one kind of content. Drop a file in the right folder, run `npm run content:check`, and the game
picks it up: the browser finds the files at build time (`import.meta.glob`, `app/drop-ins/`) and node reads the same
folders (`scripts/drop-ins/`), so the engine, the simulator and the page see the same data. No code edit, no index to
update. The full map, including Story packages and art, is [docs/content/README.md](../../docs/content/README.md).

| Folder | One file is | Live |
|---|---|---|
| [ladder-events/](ladder-events/README.md) | a Corporate Ladder event | at once |
| [job-board/](job-board/README.md) | a Job Board contract | at once |
| [kata-problems/](kata-problems/README.md) | a Kata Problem (solver-checked) | at once |
| [banter/](banter/README.md) | a World Change banter line | at once |
| [voice-lines/](voice-lines/README.md) | a batch of lines for an existing fighter | at once |
| [cards/](cards/README.md) | a Second Printing card | after `content:check -- --assign` and `editions:build` |
| [errata/](errata/README.md) | named field changes to an existing card or fighter | after `editions:build` (cards) or `game:generate` (fighters) |
| [statuses/](statuses/README.md) | a new status (proposal) | when the engine team builds the rule |
| [fighters/](fighters/README.md) | a new playable fighter + Personnel File + art | after `content:check -- --assign` and `game:generate` |
| [art/](art/README.md) | map of the art folders | at once |

Rules for every folder: one entry per file, or a JSON list of entries for a batch; any subfolder depth; files starting
with `_` and `*.schema.json` are not content; ids are new (a repeat of an existing id is an error, never an override).
`card-ids.json` and `fighter-ids.json` are the append-only ledgers of catalog IDs reserved for new cards and fighters
(written by `content:check --assign`).
