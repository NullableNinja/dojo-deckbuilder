# Boss encounter contract (UNI-10)

This is the original (revision 1) contract. Bosses V3, the readable Boss Turn with one stored plan, Composure and
answers, is dealt for `bossRevision: 3` and documented in `docs/bosses-v3.md` (revision 2 was retired unshipped).

The engine side of personal Boss encounters (owner decision 159). Authors of Boss designs (UNI-09) write **data** in
this shape; the engine runs it without new code per Boss and never branches on a Boss's name or ID. A Boss Blitz stage
without an encounter plays exactly as before, so nothing changes until an encounter is approved and wired to a stage.

Code: `engine/bosses/boss-encounter.mjs` (validation and helpers) and the hooks in the shared Boss seat, `engine/bosses/boss-seat.mjs`,
which both printings use (`engine/boss-blitz.mjs` for the First Printing, `engine/bosses/boss-game.mjs` for the
Second). An encounter's Arsenal ids are checked against the printing the fight deals, so an id that does not run in the
Second Printing is refused there.
Tests: `tests/engine/boss-encounter.test.mjs` (the fixture, `tests/fixtures/boss-encounter-fixture.mjs`, uses existing Arsenal
cards and is not a shipped Boss) and `tests/engine/bosses.test.mjs` (the story finale's encounter on the Second
Printing).

## Shape

```json
{
  "id": "improviso",
  "title": "Master Improviso",
  "arsenal": { "universal": ["…6 ids"], "campaign": ["…6"], "personal": ["…8"], "legendary": ["…4"] },
  "phases": [
    { "id": "maintenance", "name": "Unscheduled Maintenance",
      "intents": [ { "id": "sweep", "name": "Mop sweep", "telegraph": "Eyes on your ankles.", "zone": "Low", "counter": { "selfDamage": 2 } } ] },
    { "id": "weapon", "name": "Everything Is a Weapon", "transition": "He picks up the wet-floor sign.",
      "at": { "hpFractionAtMost": 0.6 }, "attackBonus": 1, "arsenalAdd": ["…legendary ids"],
      "intents": [ { "id": "sign", "name": "Sign swing", "telegraph": "Winds up high.", "zone": "High", "power": 2, "target": "highestHp", "counter": { "exposeDefense": 2 } } ] }
  ]
}
```

| Field | Meaning | Limits |
|---|---|---|
| `arsenal` | The Boss's deck for this stage, in four families (Universal, Campaign, Personal, Legendary). Leave it out to use the shared 32-card Arsenal. | Every id must be a Boss Attack, Boss Defense or Boss Technique card; at least one Attack. The 6 / 6 / 8 / 4 split is a starting point, not enforced. |
| `phases[]` | In order. The first phase starts the stage; each later one starts when the Boss's HP falls to `at`. Phases never go back. | `at`: exactly one of `hpAtMost` (whole HP) or `hpFractionAtMost` (0–1, falling phase by phase). |
| `attackBonus`, `defenseBonus`, `speedBonus` | Added to the Profile's stats (and the stage's bonus) while the phase lasts. | Whole numbers. |
| `attacksPerTurn`, `coopAttacksPerTurn` | Replace the stage's Attacks per Boss Turn during the phase. | 1–3. |
| `arsenalAdd` | Cards shuffled into the Boss's deck when the phase begins (signature moves, ultimates). | Boss Arsenal cards. |
| `intents[]` | What the Boss announces one turn ahead, repeating in order within the phase. | At least one. |
| `intent.zone` | The telegraphed Attack's zone: the engine sets aside the first Boss Attack in the deck with that zone, so the telegraph is exactly what comes. Leave it out for "any Attack". | High, Mid or Low. |
| `intent.power` | Extra Attack Power on the telegraphed Attack. | 0–5. |
| `intent.target` | Co-op: aim the first Attack at the `highestHp` fighter instead of the default (lowest HP). | `lowestHp`, `highestHp`. |
| `intent.counter` | Counterplay when players Block the telegraphed Attack: `selfDamage` (the Boss loses HP) and/or `exposeDefense` (the Boss's Defense drops until the end of the round). | 1–10 each. |

Anything not in this table is refused with a clear reason (`validateEncounter`), so a typo can never sneak into play.

## Events the mat can show

`boss-encounter` (stage start), `boss-phase` (name, transition line), `boss-intent` (name, telegraph line, card, zone,
power, target) and `boss-countered`. Presenting them on the mat (an intent banner, phase cards) is the next step once
an encounter is approved; until then no encounter is wired to a stage.

## Not decided here

Boss names, dialogue, phase stories and the Personal and Legendary Arsenal cards themselves (UNI-09, ChatGPT and the
owner). New Arsenal cards must exist in the catalog before an encounter can name them.
