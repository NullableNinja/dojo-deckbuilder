# Corporate Ladder events (drop-in)

**What goes here:** one Corporate Ladder event per file (or a list of events in one file for a batch). The game adds
them to the decks in `content/ladder-events.json` with no code edit: the next `npm run dev` or build deals them.

**Schema:** [`ladder-events.schema.json`](ladder-events.schema.json). **Name the file** after the event id:
`content/additions/ladder-events/<id>.json`; subfolders (`batch-2026-12-20/`) are fine. Files starting with `_` are
ignored.

```json
{
  "id": "printer-jam",
  "deck": "office",
  "bands": ["early", "mid"],
  "rarity": "C",
  "title": "The Printer Ate Your Memo",
  "text": "The printer has your memo, half your sleeve and a strong opinion. A sign says DO NOT OPEN TRAY 2.",
  "options": [
    { "label": "Open tray 2", "effects": [{ "kind": "hp", "amount": -2 }, { "kind": "card", "from": "market" }] },
    { "label": "Walk away", "effects": [] }
  ]
}
```

**Effect kinds** (the closed list in `engine/run/effects.mjs`): `hp`, `maxHp`, `focus`, `spare`, `rerolls`, `cash`
(each with a whole-number `amount`), `card` / `equipment` / `shred` / `copy` (deal by rule, no card named),
`flag.set` / `flag.clear` (`flag`), `bout.next` / `bout.boss` (`you` / `them` seat changes), `gamble`
(`chance`, `win`, `lose`). Anything else is reported as **needs a new engine rule**.

**What is checked:** the schema; a unique id (against the 103 base events and other drop-ins); every effect against the
list above; the last option is a free "Walk away"; then the whole Ladder check (`npm run ladder:check`: decks, lanes,
500 seeded walks) with your events in the decks.

## Check it

```
npm run content:check
```

Every file is listed with what is wrong, the field and the fix. `ERROR` blocks CI; `WAIT` means the file is fine but
waits for something outside it (an engine rule, a catalog ID, the importer). Ready files are listed with `--verbose`.
