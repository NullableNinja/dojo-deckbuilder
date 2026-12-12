# Fighter voice lines (drop-in)

**What goes here:** new lines for a fighter who is already in the game. One file holds one fighter's batch; the lines
are added to that fighter's voice (`app/data/living-dojo/voices/<id>.json`) when a match loads it.

**Schema:** [`voice-lines.schema.json`](voice-lines.schema.json). **Name:** `content/additions/voice-lines/<fighter-slug>-<batch>.json`
(`auntie-parry-round-2.json`). Each line id is the fighter's ID, a dash and a new slug.

```json
{
  "speakerId": "DDB-CHR-CORE-001",
  "lines": [
    { "id": "DDB-CHR-CORE-001-add-001", "context": "victory", "text": "Plates are by the door. Take two.", "audience": "general_teen_plus" }
  ]
}
```

`context` is one of `general`, `first_meeting`, `rematch`, `rivalry_intro`, `rivalry_exchange`, `ally_intro`,
`tag_team`, `boss_intro`, `mirror_match`, `combat`, `taking_damage`, `comeback`, `victory`, `defeat`. `delivery`
defaults to the fighter's own; `targetId` aims a line at one opponent.

**What is checked:** the schema (140 characters); the fighter exists and has a voice; every line id is new and starts
with the fighter's ID. A brand-new fighter's lines go in their `fighters/` file instead.

## Check it

```
npm run content:check
```

Every file is listed with what is wrong, the field and the fix. `ERROR` blocks CI; `WAIT` means the file is fine but
waits for something outside it (an engine rule, a catalog ID, the importer). Ready files are listed with `--verbose`.
