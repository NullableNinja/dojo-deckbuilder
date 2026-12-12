# Statuses (drop-in proposals)

**What goes here:** a proposal for a **new** status. A status is a rule the engine runs (`engine/effects/status-service.mjs`),
so a new one always waits for the engine team; this folder makes the proposal checkable and visible instead of a note
in a chat.

**Schema:** [`statuses.schema.json`](statuses.schema.json). **Name:** `content/additions/statuses/<status-slug>.json`.

```json
{ "name": "Jammed", "cap": 2, "rules": "A Jammed fighter's next Attack costs 1 more Focus. Remove 1 stack at Honor." }
```

**What is checked:** the schema; that the name is not already a status (to reword one, send errata). Every valid file is
reported as **needs a new engine rule: the status "<name>"** until the engine builds it.

## Check it

```
npm run content:check
```

Every file is listed with what is wrong, the field and the fix. `ERROR` blocks CI; `WAIT` means the file is fine but
waits for something outside it (an engine rule, a catalog ID, the importer). Ready files are listed with `--verbose`.
