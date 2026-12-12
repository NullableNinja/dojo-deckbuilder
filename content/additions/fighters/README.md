# New fighters and Personnel Files (drop-in)

**What goes here:** a brand-new playable fighter (the four examiners, request #5), in the request's own template: the
card, the Personnel File, sayings, relationships with banter, voice lines and art choices. One folder per fighter,
named after the card name in lowercase with dashes:

```
content/additions/fighters/<slug>/fighter.json
content/additions/fighters/<slug>/portrait.webp          (optional; the game shows a silhouette without it)
content/additions/fighters/<slug>/sprites/NN-<pose>.webp (optional; same pose names as every fighter)
```

**How it becomes playable, with no code edit** (the fighter importer, `engine/content/fighter-import.mjs`):

1. `npm run content:check -- --assign` reserves the catalog ID in `content/additions/fighter-ids.json`. An examiner
   takes the ID its level-30 reward already reserved (`DDB-CHR-CORE-042` to `045`); anyone else takes the next number.
   It also records `addedWeek`, the first week that starts after that day: week-keyed draws (the Quarterly Review's
   Manager) deal the fighter from that week on, so no past or current week's draw ever changes. Base fighters are always
   present. Random opponents in ordinary play deal it at once.
2. `npm run game:generate` adds the Character card and its ability to the catalog and the effect registry, and writes
   the Personnel File, the voice (lines, rivals, pre-match banter) and the Personnel cabinet entry into
   `app/data/living-dojo/`. Fighter pickers, the roster, banter and the Personnel cabinet then list the fighter.
3. Art in the folder is found at build time (portrait and sprite packs).

A fighter becomes playable only when its ability has **engine effects**: `card.effects`, each naming a resolver the
engine has (`engine/effects/character-abilities.mjs`, or one today's fighters use in `content/card-effects/characters.json`).
ChatGPT writes `rulesText`; the engine team writes `card.effects` from it. Until then content:check reports
**needs a new engine rule** and the fighter stays out of the roster. Balance is measured separately (2,000 seeded duels
per fighter; the band is 40 to 60%).

**Schema:** [`fighters.schema.json`](fighters.schema.json). Other fighters are named by **name** (we map names to IDs).

```json
{
  "fighter": "Alice",
  "card": {
    "name": "Alice the Examiner",
    "stats": { "HP": 26, "ATK": 3, "DEF": 4, "Speed": 3 },
    "rulesText": "Once per round, after a Defense you played Blocks, your Reversal against that attacker this round gets +1 Attack Power.",
    "flavorText": "Waits for you to finish.",
    "weakness": "Never acts first.",
    "effects": [{ "effect": "combat.modifyAttackPower", "trigger": "passive", "target": "self", "amount": 1, "duration": "endOfRound", "resolver": "character.reversalAfterBlock" }]
  },
  "personnel": {
    "delivery": "spoken",
    "biography": { "origin": "…", "motivation": "…" },
    "profile": { "public": { "routine": "…" }, "confidential": "…", "highlyClassified": "…", "voiceGuide": "…" },
    "sayings": [{ "context": "philosophy", "text": "Read the card, then read the table." }],
    "rivals": ["Auntie Parry"],
    "relationships": [{ "with": "Auntie Parry", "type": "ally", "intensity": 2, "title": "Lunch Duty", "sharedHistory": "…",
      "banter": [{ "variant": "first_or_general", "turns": [{ "speaker": "Alice", "text": "Plate?" }, { "speaker": "Auntie Parry", "text": "Two." }, { "speaker": "Alice", "text": "Noted." }] }] }],
    "lines": [{ "context": "victory", "text": "You may now turn the page.", "audience": "general_teen_plus" }]
  }
}
```

**What is checked:** the schema (stats, 140-character lines, moments); the name is new; the folder matches the card
name; relationships and banter speakers are real fighters; the ability's resolvers exist; then whether it has an ID
and is in the roster yet. The art in the folder gets the same format and size checks as every fighter's.

## Check it

```
npm run content:check
```

Every file is listed with what is wrong, the field and the fix. `ERROR` blocks CI; `WAIT` means the file is fine but
waits for something outside it (an engine rule, a catalog ID, the importer). Ready files are listed with `--verbose`.
