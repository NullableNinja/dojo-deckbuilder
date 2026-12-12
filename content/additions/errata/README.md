# Card errata (drop-in)

**What goes here:** a change to an **existing** card: only the fields that change, by catalog ID. Nothing else on the
card moves, and the catalog ID never changes. One card per file.

- A Second Printing card's errata is applied by `npm run editions:build` (laid over the published model).
- A fighter's errata (stats, ability text, flavor, tags; request #8 Speed and Tempo tuning) is applied by
  `npm run game:generate` (laid over the base catalog).

**Schema:** [`errata.schema.json`](errata.schema.json). **Name:** `content/additions/errata/<catalog-id-lowercase>.json`.

```json
{
  "catalogId": "DDB-ATK-CORE-001",
  "reason": "Printing 2.5 errata (request #1): the stamp costs 3.",
  "set": { "cost": 3, "rules": "As you play this: if you have 1 or more Rush Order, this strike gets +2 Power." }
}
```

```json
{ "catalogId": "DDB-CHR-CORE-012", "reason": "Speed and Tempo tuning (request #8).", "set": { "stats": { "Speed": 3, "DEF": 4 } } }
```

Card fields: `name`, `cost`, `focus`, `power`, `guard`, `zone`, `timing`, `tags`, `triggerLabel`, `limitLabel`,
`rules`, `flavor`, `reminder`, `decision`, `weakness`, `ruling`, `example`, `rail`, `effectProgram`. Fighter fields:
`stats` (`HP`, `ATK`, `DEF`, `Speed`), `rulesText`, `flavorText`, `tags`.

**What is checked:** the schema; the card exists; the fields fit its kind (a fighter's stats are not a card's); one file
per card. Every change is listed (`cost 4 → 3`) and the file says whether the build has applied it yet. A new
`effectProgram` goes through the engine's inspector: anything it cannot run is **needs a new engine rule** and the
errata waits outside the build. Rules text that changes while the program does not is flagged with a `NOTE` so the
two are checked to still agree (a fighter's ability effects are in `content/card-effects/characters.json`).

## Check it

```
npm run content:check
```

Every file is listed with what is wrong, the field and the fix. `ERROR` blocks CI; `WAIT` means the file is fine but
waits for something outside it (an engine rule, a catalog ID, the importer). Ready files are listed with `--verbose`.
