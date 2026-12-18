// Shell slices: the few fields of a large content file that Home's first paint reads, written as their own small
// generated file in app/data/ (npm run game:generate) and checked for drift (npm run game:check).
//
// Why: a JSON module is bundled whole, into one chunk. When a shell module imports a big file for one or two fields,
// the whole file rides in Home's first-paint JavaScript (scripts/check/check-bundle-budget.mjs), even though only the
// lazy pages need the rest. Importing the slice instead keeps the big file in the lazy chunks that use it.
//
// Each slice names its source, the generated file, and the keys it copies (top-level keys, copied unchanged). `fields`
// narrows a copied key that holds a list of records to the named fields of each record, in the same order.

/** @type {{ source: string, path: string, keys: string[], fields?: Record<string, string[]>, reader: string }[]} */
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
    // app/learn/fundamentals.ts: an examiner's card is named from the Second Printing's collectible list. The exam's
    // verdict rides with the mat, so the names alone come with it, not the whole list.
    source: "content/editions/second-printing/collectible.json",
    path: "app/data/collectible-names.json",
    keys: ["cards"],
    fields: { cards: ["sourceCatalogId", "name"] },
    reader: "app/learn/fundamentals.ts",
  },
];

/** `record` with only `fields`, in that order (a field the record lacks stays absent). */
const pickFields = (record, fields) => Object.fromEntries(fields.filter((field) => field in record).map((field) => [field, record[field]]));

/** The object at `source` ("file" or "file#key"), read with `readJson(path)`. */
async function sourceValue(source, readJson) {
  const [file, key] = source.split("#");
  const doc = await readJson(file);
  return key ? doc[key] : doc;
}

/** Every slice with the value it should hold: [{ path, value }]. Throws if a source lacks a key. */
export async function expectedShellSlices(readJson) {
  return Promise.all(SHELL_SLICES.map(async ({ source, path, keys, fields = {} }) => {
    const doc = await sourceValue(source, readJson);
    const missing = keys.filter((key) => !(key in (doc ?? {})));
    if (missing.length) throw new Error(`${source} has no ${missing.join(", ")} for ${path}`);
    const copy = (key) => (fields[key] ? doc[key].map((record) => pickFields(record, fields[key])) : doc[key]);
    return { path, value: Object.fromEntries(keys.map((key) => [key, copy(key)])) };
  }));
}
