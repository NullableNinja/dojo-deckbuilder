# Second Printing cards (drop-in)

**What goes here:** a new Second Printing card: its printed fields and its effect program, one card per file. Cards are
the one kind that needs a build step after the check, because the printing is generated:

1. Drop the file. 2. `npm run content:check -- --assign` reserves its catalog ID in `content/additions/card-ids.json`
(only for a card that runs). 3. `npm run editions:build` prints it into `content/editions/second-printing/`. The Market
deals it from then on. No code edit at any step.

**Schema:** [`cards.schema.json`](cards.schema.json). **Name:** `content/additions/cards/<card-name-slug>.json`.
Never invent a catalog ID: leave `catalogId` out.

```json
{
  "name": "Overtime Stamp",
  "type": "Attack",
  "cost": 4, "focus": 1, "timing": "Yell", "zone": "High", "power": 2,
  "tags": ["Punch", "Hand", "Improvised"],
  "triggerLabel": "ON PLAY", "limitLabel": "NO LIMIT",
  "rules": "As you play this: if you have 1 or more Rush Order, this strike gets +2 Power.",
  "flavor": "Approved after hours.",
  "effectProgram": [
    { "trigger": "onAttackDeclared", "conditions": [{ "kind": "hasStatus", "target": "self", "status": "Rush Order", "amount": 1, "operator": ">=" }],
      "action": "conditional", "target": "self", "then": [{ "action": "modifyAttackPower", "target": "self", "amount": 2, "duration": "thisStrike" }] }
  ]
}
```

The vocabulary (triggers, actions, targets, statuses) is `content/editions/second-printing/source/authoring-contract.json`;
copy the shape of an existing card's program (`docs/for-chatgpt/card-data-round-2.md`).

**What is checked:** the schema; a name no other card has; then the engine's own inspector reads the program. Anything
it cannot run is reported as **needs a new engine rule: <what>** and the card waits outside the Market (it is never
silently dropped). A card that runs gets `runs, and will be DDB-ATK-EXP-001` until it is printed. Rules text and
program are checked separately: describe a rule in one sentence and never name a card in it. Balance is not checked
here: run `npm run cards:trial` for that.

## Check it

```
npm run content:check
```

Every file is listed with what is wrong, the field and the fix. `ERROR` blocks CI; `WAIT` means the file is fine but
waits for something outside it (an engine rule, a catalog ID, the importer). Ready files are listed with `--verbose`.
