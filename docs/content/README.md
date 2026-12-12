# Content drop-in map

Paper-Fu grows by **dropping files in folders**. Each kind of content has one folder, a README in it (what goes there,
the schema, a minimal example, naming rules, what is checked) and a schema file. The game finds new files at build time
(`import.meta.glob` in the browser, a folder read in node), so adding content never needs a code edit or an index edit.
One command checks everything in plain words:

```
npm run content:check            # every drop-in, every Story package, every art folder
npm run content:check -- --assign   # also reserve catalog IDs for new cards that run
```

It prints each file with `ERROR` (what is wrong, which field, the fix) or `WAIT` (fine, but waiting for an engine rule,
a catalog ID or the fighter importer). Errors fail CI (`npm run verify`) and `npm test`. Anything that asks the engine
for something it cannot do is reported as **needs a new engine rule: <what>**, never silently ignored. The design is
[docs/cleanup/content-dropin-study.md](../cleanup/content-dropin-study.md).

## The folders

| Content | Drop it in | One file is | Live |
|---|---|---|---|
| Story events, chapter events, act events | `content/story/packages/act-one-invoices/…` ([README](../../content/story/packages/README.md)) | the package's own files | at once |
| Seasonal and special event sets | `content/story/packages/act-one-invoices/events/sets/<set id>.json` | one set (events + set perks, date window) | at once |
| Story perks, Desk Items, dice | `content/story/packages/act-one-invoices/{perks,deskItems,dice}/<batch>.json` | a list | at once |
| Corporate Ladder events | `content/additions/ladder-events/<id>.json` ([README](../../content/additions/ladder-events/README.md)) | one event | at once |
| Job Board contracts | `content/additions/job-board/<id>.json` ([README](../../content/additions/job-board/README.md)) | one contract | at once |
| Kata Problems | `content/additions/kata-problems/sp-kata-NN.json` ([README](../../content/additions/kata-problems/README.md)) | one problem, solver-checked | at once |
| World banter | `content/additions/banter/<id>.json` ([README](../../content/additions/banter/README.md)) | one line | at once |
| Voice lines (existing fighter) | `content/additions/voice-lines/<fighter-slug>-<batch>.json` ([README](../../content/additions/voice-lines/README.md)) | one fighter's batch | at once |
| Second Printing cards | `content/additions/cards/<card-slug>.json` ([README](../../content/additions/cards/README.md)) | one card + effect program | after `content:check -- --assign` and `npm run editions:build` |
| Card errata (cards and fighters) | `content/additions/errata/<catalog-id-lowercase>.json` ([README](../../content/additions/errata/README.md)) | the changed fields of one existing card | after `editions:build` (cards) or `game:generate` (fighters) |
| Statuses | `content/additions/statuses/<slug>.json` ([README](../../content/additions/statuses/README.md)) | a new status (proposal) | when the engine rule exists |
| New fighters, Personnel Files | `content/additions/fighters/<slug>/fighter.json` + `portrait.webp`, `sprites/` ([README](../../content/additions/fighters/README.md)) | one playable fighter (card, ability effects, Personnel File, voice, banter, art) | after `content:check -- --assign` and `game:generate` |
| Card art | `app/assets/editions/second-printing/<catalog id lowercase>.webp` ([art README](../../content/additions/art/README.md)) | 640x480 WebP (or the PNG master: converted on the next push) | at once |
| Fighter sprites, portraits | `app/assets/fighters/<slug>/sprites/NN-<pose>.webp`, `…/portrait.webp` | WebP/PNG | at once |
| Location backdrops | `app/assets/locations/backdrops/<slug>.webp` | ~16:9 WebP, ≥1280x720 | at once |
| Story art | `app/assets/story/{covers,boards,backdrops,events,vignettes,stamps,pegs}/<id>.webp`, chapter art `story/campaigns/NNN/` | sizes in the [art README](../../content/additions/art/README.md) | found by path (`sagaChapterArt`, `sagaStoryArt`); chapter title art shows at once |

Rules for every `content/additions/` folder: one entry per file, or a JSON list for a batch; any subfolder depth;
files starting with `_` and `*.schema.json` are not content; a new entry never reuses an id (a repeat is an error, not
an override). Existing content stays where it is (`content/ladder-events.json`, `content/job-board.json`…); drop-ins
are added after it.

## How to upload ChatGPT's files

Repository names may differ: the game is moving to `NullableNinja/dojo-deckbuilder`. Every path here and in the
ChatGPT brief is relative to the repository root, so it works in either home.

1. On GitHub, open the repository and go to the folder named in the file's heading (for example
   `app/assets/editions/second-printing/`). If the folder does not exist yet, open its parent instead and type the
   rest of the path in front of the file name in step 4.
2. Choose **Add file → Upload files**.
3. Drag in the files. Text files (JSON, YAML) and art (PNG masters straight from ChatGPT, at whatever size it sent)
   both go in as they are.
4. Choose **Commit directly to the main branch** and commit.
5. Watch the **Actions** tab. The run's first job, *art-intake*, turns each PNG in an art folder into the WebP the
   game loads (at the shipped size, keeping transparency where the folder needs it), moves the full-size master to
   `art-sources/<same path>` and commits that as "Art intake: N images". The same run then checks, builds and
   deploys. A red run means a file needs fixing: the log names the file, the field and the fix
   (`npm run content:check` shows the same locally, where a waiting PNG reads `WAIT: converted on the next push`).

Text drop-ins go live with the deploy; nothing else to do.

## Not drop-ins (by design)

New effect actions or triggers, new statuses, Signature/Momentum actions, new Story effect
kinds or board spaces, and new house-rule variant kinds are engine rules: they go through
[docs/one-engine-plan.md](../one-engine-plan.md). content:check names them instead of accepting them.

## How it works (for engineers)

- `engine/content/drop-ins.mjs`: the kinds and the pure merges (`mergeById`, `withVoiceLines`, `kataFormsWith`).
- `engine/content/schema-check.mjs`: reads the folder's `*.schema.json` and words each problem.
- `#drop-ins/<kind>` (package.json `imports`): `app/drop-ins/<kind>.ts` in the browser (`import.meta.glob`), and
  `scripts/drop-ins/<kind>.mjs` in node. Each kind is imported only by the feature that uses it, so drop-ins never load
  with the Home shell.
- `scripts/check/content-check.mjs`: the check; `tests/engine/content-drop-ins.test.mjs` drops a good and a broken file of every
  kind into a temporary folder (`PAPERFU_ADDITIONS_DIR`) and proves each is picked up, validated or rejected.
- Cards and errata: `scripts/build/build-cards.mjs` reads `content/additions/cards/` after the published models, then
  lays `content/additions/errata/` over them (`modelsWithErrata`).
- Fighters: `engine/content/fighter-import.mjs` (pure); `scripts/drop-ins/fighter-drops.mjs` feeds it to
  `game:generate`, `game:check` and the card-effect registry; `scripts/build/import-fighters.mjs` writes the Personnel files.
