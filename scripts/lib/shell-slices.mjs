// Shell slices: the few fields of a large content file that Home's first paint reads, written as their own small
// generated file in app/data/ (npm run game:generate) and checked for drift (npm run game:check).
//
// Why: a JSON module is bundled whole, into one chunk. When a shell module imports a big file for one or two fields,
// the whole file rides in Home's first-paint JavaScript (scripts/check/check-bundle-budget.mjs), even though only the
// lazy pages need the rest. Importing the slice instead keeps the big file in the lazy chunks that use it.
//
// Each slice names its source, the generated file, and the keys it copies (top-level keys, copied unchanged). `fields`
// narrows a copied key to the named fields of its record, or of each record of a list, in the same order; a field named
// as `{ field: [...] }` is narrowed the same way, a level down. `omit` keeps each record of a list whole but for the
// named fields; `dropEverywhere` removes the named fields at every depth (a file's design notes, which no reader shows). The same mechanism serves any lazy route that imports a big file for part
// of it (the mat's play copy of the Second Printing runtime, below).

/** @typedef {(string | Record<string, FieldList>)[]} FieldList */
/** @type {{ source: string, path: string, keys: string[], fields?: Record<string, FieldList>, omit?: Record<string, string[]>, dropEverywhere?: string[], reader: string }[]} */
export const SHELL_SLICES = [
  {
    // app/mat/saved-match.ts: a saved match resumes only on the rules revision it was played on.
    source: "content/dojo-game.json#definition",
    path: "app/data/rules-revision.json",
    keys: ["rulesRevision"],
    reader: "app/mat/saved-match.ts",
  },
  {
    // app/ladder/ladder-status.ts: the active run's floor, counted from the floor plan, for the Home band.
    source: "content/field-test.json",
    path: "app/data/field-test-floor-plan.json",
    keys: ["plan", "floors", "halfFloors", "halfFloorShape"],
    // Only what counts a stop's floor and names it: no intros, the half floors' prose or the routes' names and prizes.
    fields: { floors: ["name", "stops"], halfFloors: ["after"], halfFloorShape: ["head", "tail", { layouts: ["id", { lanes: ["stops"] }] }] },
    reader: "app/ladder/ladder-status.ts",
  },
  {
    // app/today/job-postings.ts: which contracts the Job Board posts today, for Home's count and the Today checklist.
    // The rotation needs each contract's id, tier, client and World Change, never its title, brief or twist.
    source: "content/job-board.json",
    path: "app/data/job-board-postings.json",
    keys: ["board", "tiers", "contracts"],
    fields: { contracts: ["id", "tier", "client", "requires"] },
    reader: "app/today/job-postings.ts",
  },
  {
    // The career store builds the economy at Home's first paint (app/career/career.ts), and the Clearance and Timesheet
    // words and the Quarterly Review read the same rules. Every app reader takes this copy: the same rules without the
    // file's design notes (each rule's `summary`, the old tracks' `note`), which no page shows and were half its bytes.
    source: "content/packs.json",
    path: "app/data/packs-rules.json",
    keys: ["schemaVersion", "status", "rulesVersion", "packsRevision", "unlockEverything", "collection", "unlockables", "boosterRules", "collectionScore", "secondPrinting", "earnRules", "levelTrack", "packs"],
    dropEverywhere: ["summary", "roomsSummary", "note"],
    reader: "app/career/career.ts",
  },
  {
    // app/collection/cosmetics.ts dresses the site from what is worn at Home's first paint and names a cosmetic reward;
    // app/cards/card-style-rules.ts (with the mat) reads the card faces. Only the Wardrobe and the card face picker show
    // an item's blurb, and they read it from the full file (app/collection/cosmetic-blurbs.ts).
    source: "content/cosmetics.json",
    path: "app/data/cosmetics-catalog.json",
    keys: ["version", "cardBacks", "matFrames", "boardTokens", "titles", "cardFaces", "diplomas"],
    dropEverywhere: ["blurb"],
    reader: "app/collection/cosmetics.ts",
  },
  {
    // The mat plays the Second Printing runtime but never shows a card's design notes: app/mat/engine-session.ts, the run
    // kit (engine/ladder/kit.mjs) and the Quarterly Review panel read this copy. The Card Library and the Dossier
    // (app/cards/card-dossier.ts) read the notes from the full runtime, loaded with those pages.
    source: "content/editions/second-printing/runtime.json",
    path: "app/data/second-printing-play.json",
    keys: ["schemaVersion", "edition", "source", "cards", "programs", "learnedCombos", "tempo"],
    omit: { cards: ["decision", "weakness", "ruling", "example", "reminder", "archetypes"] },
    reader: "app/mat/engine-session.ts",
  },
  {
    // app/learn/fundamentals.ts: an examiner's card is named from the Second Printing's collectible list. The exam's
    // verdict rides with the mat, so the names alone come with it, not the whole list.
    source: "content/editions/second-printing/collectible.json",
    path: "app/data/collectible-names.json",
    keys: ["cards"],
    fields: { cards: ["sourceCatalogId", "name"] },
    reader: "app/learn/fundamentals.ts",
  },
];

/** `value` (a record, or a list of records) with only `fields`, in that order; a field the record lacks stays absent. */
function pickFields(value, fields) {
  if (Array.isArray(value)) return value.map((record) => pickFields(record, fields));
  return Object.fromEntries(fields.flatMap((field) => (typeof field === "string" ? [[field, null]] : Object.entries(field)))
    .filter(([field]) => field in value)
    .map(([field, inner]) => [field, inner ? pickFields(value[field], inner) : value[field]]));
}

/** `value` without `fields`, at every depth. */
const dropFields = (value, fields) => (Array.isArray(value) ? value.map((item) => dropFields(item, fields))
  : value && typeof value === "object" ? Object.fromEntries(Object.entries(value).filter(([field]) => !fields.includes(field)).map(([field, inner]) => [field, dropFields(inner, fields)]))
  : value);

/** `record` without `fields`. */
const omitFields = (record, fields) => Object.fromEntries(Object.entries(record).filter(([field]) => !fields.includes(field)));

/** The object at `source` ("file" or "file#key"), read with `readJson(path)`. */
async function sourceValue(source, readJson) {
  const [file, key] = source.split("#");
  const doc = await readJson(file);
  return key ? doc[key] : doc;
}

/** Every slice with the value it should hold: [{ path, value }]. Throws if a source lacks a key. */
export async function expectedShellSlices(readJson) {
  return Promise.all(SHELL_SLICES.map(async ({ source, path, keys, fields = {}, omit = {}, dropEverywhere = [] }) => {
    const doc = await sourceValue(source, readJson);
    const missing = keys.filter((key) => !(key in (doc ?? {})));
    if (missing.length) throw new Error(`${source} has no ${missing.join(", ")} for ${path}`);
    const narrowed = (key) => (fields[key] ? pickFields(doc[key], fields[key])
      : omit[key] ? doc[key].map((record) => omitFields(record, omit[key])) : doc[key]);
    const copy = (key) => dropFields(narrowed(key), dropEverywhere);
    return { path, value: Object.fromEntries(keys.map((key) => [key, copy(key)])) };
  }));
}
