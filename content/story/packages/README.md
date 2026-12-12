# Story packages (drop-in)

Story Mode v2 content lives in package folders here; the game finds every file by its place (`app/story/story-package.ts`
globs this folder, `scripts/lib/story-package-fs.mjs` is node's twin). The format is
[docs/story/story-package-guide.md](../../../docs/story/story-package-guide.md); the schema is
`content/story/schema/story-package.schema.json`. The live package is `act-one-invoices`.

| Content | Drop it at | Notes |
|---|---|---|
| A chapter's events | `act-one-invoices/chapters/<chapter id>/events.json` | replace the whole file; ids unchanged |
| Act events / general events | `act-one-invoices/events/act-<I..VI>.json`, `events/global.json` | |
| Seasonal or special set | `act-one-invoices/events/sets/<set id>.json` | `id` matches the file name; date `window`, `weight`, set perks |
| Perks | `act-one-invoices/perks/<batch>.json` (a list) | added after `perks.json` |
| Desk Items | `act-one-invoices/deskItems/<batch>.json` (a list) | added after `deskItems.json` |
| Dice | `act-one-invoices/dice/<batch>.json` (a list, or one die) | added after `dice.json` |
| New chapter | `act-one-invoices/chapters/<id>/chapter.json` (+ script, board, events) | its id must also be added to its arc's `chapters` list |

Do not edit the generated files (`package.json`, `arcs/*.json`, `chapters/*/chapter.json`, `script.json`, `board.json`)
by hand; strings in them go through a copy sheet.

**What is checked** (`npm run story:check`, also run by `npm run content:check`): the schema, every reference (fighters,
speakers, cards, art, poses, World Change targets including drop-in Job Board contracts and banter lines), a free Walk
away on every event, costs, the voice mix (no delivery voice over 40%), boards and unique ids.
