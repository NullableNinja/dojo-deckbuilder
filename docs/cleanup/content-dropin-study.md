# Content drop-in study: "drop files in folders and it just expands gameplay"

Read-only study of `dojo-deckbuilder-v2` at `origin/main` 82be3f5f (Merge sp-retire, decision 325), fetched Dec 12.
Snapshot read from a `git archive` export; nothing in the repo was changed.

## 1. The short answer

Today **only two things are true drop-ins**: Story Mode v2 content inside the live package
(`content/story/packages/act-one-invoices/…`, including seasonal `events/sets/<id>.json`), and **art files** whose
folder is already globbed (Second Printing card art, fighter sprites/portraits, location backdrops, chapter art).

Everything else is either **one big hand-edited JSON file per kind** (ladder events, job board, kata problems, banter,
commentary, cosmetics, house rules), which works with no code edit but is "edit a shared file", not "drop a file"; or a
**multi-stage pipeline with hard-coded counts** (Second Printing cards and fighters), which needs an engineer.

The good news: the hard parts already exist. There is a closed, validated effect vocabulary
(`redesign/combat-v3/authoring-contract.json`), an interpreter that reports exactly which piece of a card program it
cannot run (`inspectCardProgram` / `programReasons` in `engine/effects/effect-program.mjs`, summarised in
`content/editions/second-printing/coverage.json` as "nextMostWanted"), validators for story, ladder, packs and the
canonical catalog, and a proven browser+node twin-loader pattern (`app/story/story-package.ts` + `scripts/lib/story-package-fs.mjs`).
A true drop-in system is mostly wiring these together behind per-kind folders.

## 2. Inventory: every gameplay content kind

Legend for "Drop-in today": **Yes** = add a file, no edits anywhere. **JSON edit** = no code, but you edit a shared
JSON file (an array entry or an index list). **No** = code, a pipeline re-run with hand steps, or a count assertion.

| Kind | Where it lives | How it is loaded | Drop-in today | Validation today |
|---|---|---|---|---|
| **Second Printing cards** (Attack, Defense, Kata, Consumable, Weapon, Armor, Gear, Reaction Item) | Authored in `redesign/shared-effects/batches/NN-*.json` (abilities `when/if/do` form) → `batch-NN.mjs` → `models.json`; merged with 12 override modules in `redesign/combat-v3/publish-snapshot.mjs` → `published-models.json` (4.8 MB) → `scripts/build/build-cards.mjs` → `content/editions/second-printing/{cards,effects,runtime,collectible,coverage,manifest,modes,statuses}.json` | Generated files, **static imports** (`runtime.json` in `app/mat/engine-session.ts`, `collectible.json`, `series.json`…), plus `engine/rules-loader.mjs` | **No.** `publish-snapshot.mjs` asserts exactly **646** slots; IDs are assigned by the team; booster membership is a hand list in `series.json` | Strong: build fails on unknown trigger/action/status and duplicate IDs; `programReasons` lists blockers per card; `tests/engine/data.test.mjs` fails if the pack's sha256 drifts from `published-models.json`; card trials (`npm run cards:trial`) |
| **Card effects** (programs) | `effectProgram` on each model; vocabulary in `authoring-contract.json` (11 triggers, 23 actions, 6 targets, 10 statuses); higher-level verbs in `redesign/shared-effects/standard.mjs` (18 verbs, 10 triggers, `compile()` + pricing) | Compiled into `effects.json` / `runtime.json` | No (part of the card pipeline) | Unknown op → build error; known op with unsupported shape → card is "blocked" and excluded from the Market, reason recorded (e.g. `resolver X`, `playPhysicalAttack filter printedStrikeCountAtLeast`). This *is* the "needs a new engine rule" signal, just not in plain words |
| **Locations** | Same SP pipeline (56 models, `location-overrides.mjs`); backdrops `app/assets/locations/backdrops/<slug or id>.webp` | Cards: generated; backdrops: `import.meta.glob` | Cards no; **backdrop art yes** | As cards; backdrops none (placeholder if missing) |
| **Learned Combos** | SP pipeline (59 models, `combo-overrides.mjs`, `combo-complete.mjs`); learning rules `content/editions/second-printing/learned-combos.json` (hand-authored); legacy `content/combo-requirements.json` | Generated + static import | No | As cards; `tests/second-printing-combos*.test.mjs` |
| **Fighters / characters** | Card + stats + ability text: classic `content/cards.json` (Character rows, still the source the SP retains, `engine/game.mjs` line ~168); ability behaviour: named resolvers in `content/card-effects/characters.json` implemented generically in `engine/effects/character-abilities.mjs`; SP face: a "retained" Fighter model in `published-models.json`; Personnel/narrative: `redesign/reference-inputs/2026-12-05/personnel-v7/roster.json` → `scripts/probes/project-living-dojo.mjs` → `app/data/living-dojo/{index,fighters/*,voices/*}.json`; voices also `content/fighter-voices.json`; portrait `app/assets/fighters/<name-slug>/portrait.webp`; facing `app/assets/fighters/facing.json` | Mixed: `npm run game:generate`, the SP build, a projection script, globs for dossiers/voices/art | **No.** Six-plus destinations; names→IDs by hand; tests assert **41** fighters (`character-cards.test.mjs`, `progression.test.mjs`, story tests) | `game:check` (catalog invariants), `cards:character-check`, story campaign checks |
| **Fighter art & sprites** | `app/assets/fighters/<slug>/portrait.webp`, `…/sprites/NN-<pose>.webp|png`; pose list hard-coded in `app/mat/fighter-sprites.ts` | `import.meta.glob`; slug = `presentationSlug(card.name)` | **Yes** for an existing fighter (correct slug + known pose id) | Story check errors on unknown pose ids; missing art falls back to placeholders |
| **Card art** | `app/assets/editions/second-printing/<catalog id lower>.webp` (640x480), made from `redesign/artwork/*.png` 1536x1152 by `scripts/build-second-printing-art.py` | `import.meta.glob`, keyed by file name | **Yes** (drop the webp named by catalog ID) | `art-acceptance.json` process; none at build |
| **Statuses** | Contract `authoring-contract.json` → `statuses.json`; behaviour hard-coded per status in `engine/effects/status-service.mjs` (`STATUS_NAMES`, Laminate/Scorch special cases); FX `content/experimental/status-effects.json` | Static import | **No, by nature**: a new status is always new engine rules | Build rejects unknown status |
| **Bosses** | SP Boss pieces in the card pipeline (45 models: Profile, Stage, Attack, Defense, Technique); fights in `content/case-files.json` (4 cases), `definition.modes["dojo-drama"].boss`, Story bouts; art via `scripts/make-boss-cutouts.py` | Data-driven engine (`engine/bosses/boss-game.mjs` "any Boss described by data", no IDs in code) | No (pieces go through the card pipeline); a **new Case File reusing existing bosses = JSON edit** | `bossReadiness`, `plannedFightReasons` (`scripts/lib/planned-boss-fights.mjs`), boss tests |
| **Story arcs / chapters / scripts / events / perks / boards** | `content/story/packages/<pkg>/…` (package, arcs, chapters/<id>/{chapter,script,board,events}.json, events/act-*.json, events/global.json, events/sets/*.json, perks, deskItems, dice); schema `content/story/schema/story-package.schema.json`; guide `docs/story/story-package-guide.md` | **`import.meta.glob("../content/story/packages/*/**/*.json")`** in `app/story/story-package.ts`; node twin `scripts/lib/story-package-fs.mjs` | **Yes** for chapters/events/sets inside the live package (a new chapter also needs its id in the arc's `chapters` list = JSON edit; a new arc needs `package.json saga.arcs`). **No** for a *new package*: the app plays only `sagaPackageIds()[0]` (alphabetical), so a second package is never shown, and one named before `act-one-invoices` would silently **replace** the live story | Strongest in the repo: `npm run story:check` (schema, voice mix, Walk away, costs, board topology, aliases with closest-name suggestions, pose ids, World Change references) and `--sim 200` bands; tests cover the packages and the `late-shift` fixture |
| **Story v1 campaigns / vignettes** | `content/story/campaigns/DDB-CHR-CORE-NNN.json`, `content/story/story-mode.json`, chapter art `app/assets/story/campaigns/NNN/*.webp` | Imports + glob for art | Retired as a mode (Story v2 replaces); art glob yes | `scripts/story/check-story-campaigns.mjs` |
| **Story v2 art** (boards, events, covers, pegs, stamps, vignettes, story backdrops, expressions) | Requested in `docs/story-mode-asset-requests.md` at `app/assets/story/{boards,events,covers,pegs,stamps,vignettes,backdrops,ui,cast}/…`, `app/assets/fighters/<slug>/expressions/` | **Nothing globs these folders yet** (only `story/campaigns/*` and `locations/backdrops/*`) | **No**: files would land and not show | `npm run story:assets` inventory |
| **Corporate Ladder floors** | `content/field-test.json` (7 floors, boons, flavour, endings) | Static import (`app/ladder/ladder-run.ts` etc.) | JSON edit | `npm run ladder:check` (schema, decks, lanes, 500 seeded walks through the real dealers); `tests/ladder/ladder-data.test.mjs` |
| **Corporate Ladder events** | `content/ladder-events.json` (103 events, one array) | Static import | JSON edit (append to array) | `validateEffects` in `engine/run/effects.mjs`: closed `EFFECT_KINDS` (hp, maxHp, focus, spare, rerolls, cash, card, equipment, shred, copy, flag.set, flag.clear, bout.next, bout.boss, gamble), message `unknown effect kind "x"` |
| **Kata Problems** | `content/kata-problems-second-printing.json` (18 problems, 3 forms) | Static import (`app/learn/kata-catalog.ts`) | JSON edit | `tests/learn/kata-cards.test.mjs` replays each solution and near-misses with the real engine (solver-checked) |
| **Job Board contracts** | `content/job-board.json` (51 contracts, tiers) | Static import | JSON edit | `tests/today/job-board.test.mjs`; story:check checks `jobBoard.add` references |
| **Banter / commentary / voice lines** | `content/world-banter.json` (6 lines), `content/commentary.json` (16 moment groups, 2 announcers), `content/fighter-voices.json` (41 fighters, 10 rivalries), `app/data/living-dojo/voices/*.json` (generated from the roster) | Static imports + glob for generated voices | JSON edit (living-dojo voices: re-run projection) | `tests/mat/banter.test.mjs`, `tests/mat/commentary.test.mjs`, `tests/mat/fighter-voices.test.mjs`; story:check validates `banter.add` targets |
| **Cosmetics** | `content/cosmetics.json` (12 card backs, 12 mat frames, 10 board tokens, 39 titles, diplomas); look of each back/frame is **CSS per id** in `app/collection/cosmetics.css` | Static import | Titles/diplomas: JSON edit. **Card backs / mat frames: No** (CSS needed for both themes) | `npm run packs:check`, `tests/collection/cosmetics.test.mjs` |
| **Card frame art** (request #4) | Planned `app/assets/card-frame/` | Not loaded by anything yet | No (card-face code must adopt it) | none |
| **Rules text** | `content/rules.json` (chapters, rulings, glossary, house rules) → `app/data/rules.json` | `npm run game:generate` then static import | JSON edit + generate | `game:check` (exact drift, unique ids, required r5 rules) |
| **House rules** | Prose in `content/rules.json houseRules` (11) + engine variant in `content/dojo-game.json` `tableOptions.houseRules.variants` (kinds such as `set: { "path": value }`, `beltThresholds`) applied by `engine/table-options.mjs` | Generated + static | **JSON edit if** the rule only flips an existing definition switch; otherwise engine work (`unsupported variant kind` error) | `game:check`; `effectiveDefinition` throws on unknown variant kind |
| **Booster series / packs** | `content/editions/second-printing/series.json` (9 series, hand lists), `content/packs.json` | Static import | JSON edit | `packs:check`, `tests/collection/collection-packs.test.mjs` |
| **Classic First Printing data** | `content/cards.json`, `content/card-effects/*.json`, `content/effects.json` | `game:generate` | Retired as a printing (decision 325) but still the source for fighters and starters | `game:check` |

Note: `content/README.md` still describes the v2.3 / Stage 3B classic layout and does not mention the Second
Printing pipeline; a new contributor (or ChatGPT) reading it would be misled.

### Where validation runs

CI runs `npm run verify` = `game:generate` + `game:check` + generated-file diff + `npm test` + `workflow:check` +
`build`. `story:check`, `ladder:check`, `packs:check` and `editions:build --check` are **not** called directly, but
`npm test` covers most of the same ground (ladder-check is imported by `ladder-data.test.mjs`; story packages and the
SP pack hash are tested). Errors are developer-grade: some are excellent ("unknown name, did you mean…"), most are
`id: unknown action foo` or a failed `assert.equal`. There is no single command that says, in plain words, "this file
is fine / this file needs X".

## 3. Will the ChatGPT batch (README rows 1-8) land as drop-ins?

| # | Request | What comes back | Lands as drop-in today? | Gap |
|---|---|---|---|---|
| 1 | Printing 2.5 errata (3 cards) | Prose fields only (`rulesText`, `decision`, `weakness`, `ruling`, maybe `flavorText`) | **No.** Card text lives in the override modules / `published-models.json`; the program must be re-authored by an engineer ("the engine team programs and tests them") | No errata layer; text and program are separate, so new prose without a matching program is silent drift. Mail-Canal (Push→Kick) and Blitzed Expectations use pieces the engine already has |
| 2 | Story v2 asset list | Art files at `app/assets/story/{boards,events,covers,pegs,stamps,vignettes,backdrops}/…`, sprite poses | **Partly.** Sprites (existing pose ids) and `locations/backdrops` and `story/campaigns` art show at once; boards, events, covers, pegs, stamps, vignettes, story backdrops and expressions have **no loader** | Add one glob per folder (with the existing placeholder fallback) |
| 3 | Story package format | A package folder per the guide | **Yes, if** it is delivered *into* `act-one-invoices` (new chapters, arcs, events). **No** as a new package folder: the app only plays the first package alphabetically | Pick the live package(s) by data, not by sort order; list packages on the Saga screen |
| 4 | Card frame art + 20 card backs | SVG/PNG/WebP into `app/assets/card-frame/`; backs as art | **No.** Nothing reads `card-frame/`; card backs are CSS per id plus a `cosmetics.json` row | Card-face code adoption (design work, both themes); a "card back = image file + JSON row" loader |
| 5 | Four examiners as fighters | One combined JSON block per fighter (card + Personnel File + lines + relationships + art choices), names not IDs | **No.** Must be split by hand into classic `content/cards.json`, `characters.json` resolvers, the SP Fighter slot (646 assertion), the personnel roster + projection, `fighter-voices.json`, banter; 41-fighter test assertions | A fighter importer that takes exactly this template |
| 6 | Signature Super/Guard | JSON per fighter with a `rider {when, if, do, limit}` | **No.** There is no `Signature` card type or 50/100 Momentum action in the engine | New engine rule first; the rider shape is close to the shared-effects ability form, so once the rule exists the moves can compile through it |
| 7 | Story events/perks rewrite + 4 seasonal packs | Same files, ids unchanged; seasonal sets | **Rewrite: yes** (replace the files, run story:check). **Seasonal: yes if** delivered as `events/sets/<id>.json` inside the live package (supported today, with date windows and set perks). As separate packages (the brief's fallback) they would never be played. A seasonal Torn Page has no slot in a set | Tell ChatGPT the exact path; the brief still says "Story team is adding a section"; the section is on main |
| 8 | Speed/Tempo tuning (11 fighters, 2 cards) | New stat lines + ability text per fighter; text for 2 cards | **No.** Stats live in classic `content/cards.json`; new ability wording usually needs a new or changed resolver; card text has the same errata gap as row 1 | Errata layer for stats/text; abilities checked against known resolvers, unknown ones reported |

So of the eight rows, **3 and 7 land with almost no work** (with a path note), **2 lands partly**, and **1, 4, 5, 6, 8
need engineering** either way. For 6 that is inherent: it is a new rule.

## 4. What a true drop-in looks like

Five ingredients per kind:

1. **A folder** with one file per item (recursive, so a batch can sit in its own subfolder).
2. **A JSON Schema** for that file, next to it.
3. **A README** in the folder: what one file is, a complete example, what is allowed, what is checked.
4. **A glob loader** that merges base data + every file in the folder, with a browser twin (`import.meta.glob`) and a
   node twin (`readdirSync`) feeding one pure merge function in `engine/` (the `saga-package.ts` /
   `story-package-fs.mjs` pattern), so the engine, simulator and browser see the same data.
5. **`npm run content:check`**: one command, plain-language output per file, exit 1 on errors, wired into `verify`.
   Effects limited to known engine operations; an unknown or unsupported operation is reported as
   **"needs a new engine rule: <what>"**, the card is kept out of the Market, and the rest of the batch still ships.

### Proposed folder layout

```
content/additions/                      one folder per kind; any subfolder depth (e.g. batch-2026-12-15/)
  README.md                             the map: which folder takes what, and the one command to run
  cards/        <slug>.card.json        a Second Printing card in the shared-effects "abilities" form
                                         (when / if / do with known verbs), or a raw effectProgram; type, cost,
                                         text fields, series; no catalog ID (assigned, see ids.json)
  errata/       <catalogId>.json         field overrides on an existing card: text, cost, stats, abilities
                                         (Printing 2.5 rows 1 and 8)
  fighters/     <slug>/fighter.json      the request #5 template as-is (card + personnel + lines + relationships)
                <slug>/portrait.webp, sprites/NN-<pose>.webp, expressions/<expr>.webp
  ladder/events/<id>.json                one Corporate Ladder event
  ladder/floors/<id>.json                one floor
  job-board/    <id>.json                one contract
  kata-problems/<id>.json                one puzzle (solver-checked)
  banter/       <id>.json                world banter line(s)
  commentary/   <moment>/<id>.json       announcer lines
  cosmetics/    <slot>/<id>.json (+ <id>.webp for a card back / mat frame / token)
  house-rules/  <id>.json                prose + a variant that only sets known definition paths
  cases/        <id>.json                a Case File built from bosses that already run
  ids.json                               append-only ledger slug -> catalog ID (written by content:check --assign)
content/story/packages/<pkg>/…           unchanged: already the model; seasonal packs go in events/sets/
app/assets/editions/second-printing/<catalog-id>.webp     card art (already globbed)
app/assets/locations/backdrops/<slug>.webp                (already globbed)
app/assets/story/<boards|events|covers|pegs|stamps|vignettes|backdrops>/…  (add globs)
```

Kinds that stay **engineer-only by design**, and that `content:check` should explain rather than accept: new statuses,
new effect actions/triggers/targets, new Signature/Momentum actions, new story effect kinds or board space kinds, new
house-rule variant kinds, new boss procedures. Each is "a new engine rule" and goes through `docs/one-engine-plan.md`.

### What `content:check` prints (sketch)

```
content/additions/cards/batch-12/overtime-elbow.card.json
  ok    Attack "Overtime Elbow", cost 3, will be DDB-ATK-EXP-001 (run --assign to reserve)
  ok    every ability uses known engine operations; it runs (3 seeded trials)
content/additions/cards/batch-12/fax-tornado.card.json
  needs a new engine rule: "strikes twice" (repeatStrike with a printed strike count). The card is saved but kept
        out of the Market until the rule exists. 2 other cards in this batch need the same rule.
content/additions/ladder/events/printer-jam.json
  error option 2 "Kick it": "hp" needs a number in "amount" (you wrote "-3 HP"). Write -3.
content/story/packages/act-one-invoices/events/sets/winter-party.json
  error event wp-07 has no free "Walk away" option.
Summary: 41 files, 37 ready, 2 waiting for engine rules (1 rule), 2 errors to fix.
```

The translation table from interpreter reasons to plain words is small: the reasons are already structured strings
(`resolver X`, `handler Y`, `<action> option <k>`, `choice kind Z`).

## 5. Build plan

Effort is in focused agent-session days on this codebase, including tests and the two-theme checks AGENTS.md asks for
where UI is touched. It assumes one engineer at a time; steps 1-3 are independent and can run in parallel.

| Step | What | Effort | Unblocks |
|---|---|---|---|
| **0. Quick fixes** | (a) Choose the live Story package by data (`live: true` in `package.json`, or an ordered list), not `sagaPackageIds()[0]`, and fail story:check if two claim it; this removes the silent-replacement risk. (b) Add `"Where to drop it"` to each `docs/for-chatgpt/*.md` (rows 3 and 7: exact package paths and `events/sets/`). (c) Update `content/README.md` to describe the Second Printing pipeline | 0.5 day | Rows 3 and 7 land as drop-ins now |
| **1. `content:check` umbrella** | One script that runs the existing validators (game:check, editions build --check, story:check, ladder:check, packs:check, the kata solver, job board) and prints per-file plain-language results; add to `verify`. No new loaders yet | 1 day | One command for every batch |
| **2. List-shaped kinds become folders** | Pure `mergeAdditions(base, files, schema)` in `engine/` + node and vite twins; move nothing: existing JSON stays the base, folder files append (dup id = error). Kinds: ladder events and floors, job board, kata problems, banter, commentary, cosmetics titles/diplomas, house rules (set-path variants only), Case Files. Schema + README per folder | 2 days | Ladder, Job Board, puzzles, banter, titles, simple house rules as true drop-ins |
| **3. Story art globs** | One glob + placeholder per `app/assets/story/*` folder named in the asset brief; sprite `expressions/` | 0.5-1 day | Row 2 fully |
| **4. Cards and errata** | `build-second-printing.mjs` reads `content/additions/cards/**` (compiled with `redesign/shared-effects/standard.mjs compile()` when in abilities form) and `content/additions/errata/**` after `published-models.json`; replace the 646 assertion with "every base slot present"; ID ledger (`DDB-<TYPE>-EXP-NNN`); `series` field instead of hand-editing `series.json`; blocked cards reported as "needs a new engine rule" via `programReasons`; flag errata where printed text changed but the program did not. Relax count-equality tests to ">= base" | 2-3 days | Rows 1 and 8 (card text), all future card batches |
| **5. Fighter importer** | Accept the request #5 template folder: split into the Character card, the SP fighter face, the personnel roster (re-run projection), voices, banter, relationships; map names to IDs with "did you mean"; ability text must name a known resolver (or compile to one) else "needs a new engine rule"; portrait/sprites by slug; replace the 41-fighter assertions with data-driven counts | 3-4 days | Row 5, the stat side of row 8 |
| **6. Card backs and frame art as files** | Card back / mat frame = image + JSON row, styled by one generic CSS rule using tokens (both themes), not CSS per id; card-frame assets adopted by the card face (design-sensitive, separate review) | 1 day (backs) + 1-2 days (frame) | Row 4 |
| **Not in scope** | Signature moves (row 6): needs the Momentum action rule and a card type first (`docs/one-engine-plan.md`); afterwards they ride step 4 | separate engine project | |

**Totals:** minimum useful set (steps 0-3) about **4 days** and covers rows 2, 3 and 7 plus ladder, job board,
puzzles, banter and titles. Cards and errata (step 4) bring it to about **7 days**; the fighter importer and art-as-file
cosmetics bring the full plan to about **11-13 days**. Each step ships on its own and leaves `npm run verify` green.

## 6. Risks and notes

- The SP card pipeline has three layers of authoring (batches, override modules, `published-models.json`) and a
  sha256 lock. Additions should be a fourth, *read last* layer rather than another edit to `published-models.json`,
  so a ChatGPT batch never has to touch a 4.8 MB file.
- "No card IDs in code" is already true of the engine (no `DDB-` literals in the boss, location or combo engines; two
  in `app/` routing/seeds). Keep the drop-in loaders the same: no per-kind or per-id branches.
- ChatGPT briefs deliberately leave IDs out. The ledger in `content/additions/ids.json` keeps IDs stable across
  re-runs and is the only file `content:check --assign` writes.
- Balance is not a schema property. `content:check` should say "runs" and "priced by the formula"
  (`standard.mjs` pricing), and point to `npm run cards:trial` / `balance` for the measured answer; it should not
  claim balance.
- Engine-sensitive files (`app/play/play-setup.tsx`, engine modules, generated data) keep their contracts: every step above
  adds inputs to existing generators rather than changing what the engine reads.
