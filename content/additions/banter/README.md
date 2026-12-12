# World banter lines (drop-in)

**What goes here:** World Change banter lines (the kind in `content/world-banter.json`): a fighter says them before a
bout while the world allows. One line per file, or a list.

**Schema:** [`banter.schema.json`](banter.schema.json). **Name:** `content/additions/banter/<id>.json`.

```json
{
  "id": "world-wx19-steve-1",
  "speakerId": "DDB-CHR-CORE-033",
  "text": "I filed the form. I filed it in the bin, but I filed it.",
  "audience": "general_teen_plus",
  "requires": { "worldFlag": "world.wx19-everywhere" }
}
```

**What is checked:** the schema (text 140 characters or fewer; audience `general_teen_plus` or `junior_safe`); a unique
id; the speaker and target are fighters. Story World Changes may then name the line (`banter.add`).

## Check it

```
npm run content:check
```

Every file is listed with what is wrong, the field and the fix. `ERROR` blocks CI; `WAIT` means the file is fine but
waits for something outside it (an engine rule, a catalog ID, the importer). Ready files are listed with `--verbose`.
