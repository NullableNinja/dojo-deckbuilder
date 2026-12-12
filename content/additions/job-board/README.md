# Job Board contracts (drop-in)

**What goes here:** one Job Board contract per file (or a list). It joins the contracts in `content/job-board.json` and
can be posted on the board the next day.

**Schema:** [`job-board.schema.json`](job-board.schema.json). **Name:** `content/additions/job-board/<id>.json`; the id
is a new lowercase slug (`job-lost-stapler`), never one of `job-01`..`job-51`.

```json
{
  "id": "job-lost-stapler",
  "title": "The Lost Stapler",
  "tier": "routine",
  "client": "DDB-CHR-CORE-001",
  "opponent": "DDB-CHR-CORE-033",
  "brief": "Someone borrowed my stapler. Borrowed is a strong word. Get it back before the quarterly report."
}
```

Optional: `"twist": { "opponentHp": 2, "opponentEquipment": ["DDB-DEQ-CORE-003"] }`, `"requires": { "worldFlag": "world.x" }`.

**What is checked:** the schema (tier is `routine`, `standard` or `hazardous`); a unique id; `client` and `opponent`
are fighters; every card a twist names exists. Story World Changes may then name the contract (`jobBoard.add`).

## Check it

```
npm run content:check
```

Every file is listed with what is wrong, the field and the fix. `ERROR` blocks CI; `WAIT` means the file is fine but
waits for something outside it (an engine rule, a catalog ID, the importer). Ready files are listed with `--verbose`.
