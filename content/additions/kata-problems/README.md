# Kata Problems (drop-in)

**What goes here:** one Kata Problem per file. It joins the Second Printing set (`content/kata-problems-second-printing.json`)
on the Learn page. A problem numbered past the last Form opens a new Form (6 problems per Form); give the first problem
of a new Form a `form` heading.

**Schema:** [`kata-problems.schema.json`](kata-problems.schema.json). **Name:** `content/additions/kata-problems/sp-kata-NN.json`
with the next free number (19 onward); the id is `sp-kata-` plus the number.

```json
{
  "id": "sp-kata-19",
  "number": 19,
  "title": "Open-Door Policy, Again",
  "difficulty": 4,
  "form": { "title": "Overtime", "blurb": "Problems from the late shift." },
  "brief": "Steve is guarding High and Low. He is on 6 HP. Two Attacks, one gap.",
  "hint": "Revolving-Door Crescent can go in any zone.",
  "lesson": "A Guard only covers its own zone.",
  "fighters": ["DDB-CHR-CORE-030", "DDB-CHR-CORE-033"],
  "seed": 101,
  "position": { "seats": [{ "hand": ["DDB-ATK-CORE-024", "DDB-STA-CORE-002"], "deckTop": ["DDB-STA-CORE-001"] }, { "hp": 6, "hand": ["DDB-STA-CORE-009", "DDB-STA-CORE-010"] }] },
  "solution": ["Attack Revolving-Door Crescent", "choose Mid", "Attack Basic Body Kick"],
  "nearMisses": [["Attack Revolving-Door Crescent", "choose High", "Attack Basic Body Kick"]]
}
```

**What is checked:** the schema; id and number agree and are free; the fighters and every card in the position exist;
then **the real engine plays it**: the solution must win, the solver must find no other winning line (list a mirror
image in `alsoWins`), and every near miss must lose.

## Check it

```
npm run content:check
```

Every file is listed with what is wrong, the field and the fix. `ERROR` blocks CI; `WAIT` means the file is fine but
waits for something outside it (an engine rule, a catalog ID, the importer). Ready files are listed with `--verbose`.
