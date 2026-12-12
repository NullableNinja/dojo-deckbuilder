// Drop-in content (content/additions/<kind>/, docs/content/README.md): the kinds of file a writer can add by dropping
// it in a folder, and the pure merges that lay those files over the base data. The browser finds the files with
// import.meta.glob (app/drop-ins/<kind>.ts) and node reads the folder (scripts/drop-ins/<kind>.mjs); both hand this
// module the same list of { path, data }, so the engine, the simulator and the page see the same content. A broken file
// is checked and explained by `npm run content:check`; at run time the merge only skips what it cannot use (no id, a
// repeated id), so one bad file never takes the game down. No branch here names a card, fighter or entry.

/** The folder each kind lives in, under content/additions/, and what one entry is. Marked pure so a bundle that only
 * merges (the Job Board, which the Home shell carries) leaves this table out. */
export const DROP_IN_KINDS = /* @__PURE__ */ Object.freeze([
  { id: "ladder-events", title: "Corporate Ladder events", entry: "event", idField: "id", live: true },
  { id: "job-board", title: "Job Board contracts", entry: "contract", idField: "id", live: true },
  { id: "kata-problems", title: "Kata Problems", entry: "problem", idField: "id", live: true },
  { id: "banter", title: "World banter lines", entry: "line", idField: "id", live: true },
  { id: "voice-lines", title: "Fighter voice lines", entry: "voice file", idField: null, live: true },
  { id: "cards", title: "Second Printing cards", entry: "card", idField: "name", live: "after npm run editions:build" },
  { id: "errata", title: "Card errata", entry: "errata", idField: "catalogId", live: "after npm run editions:build (cards) or npm run game:generate (fighters)" },
  { id: "statuses", title: "Statuses", entry: "status", idField: "name", live: false },
  { id: "fighters", title: "Fighters and Personnel Files", entry: "fighter", idField: "fighter", live: "after npm run game:generate" },
]);

export const ADDITIONS_DIR = "content/additions";

/** Is this path a data file of a drop-in folder (not its schema, README or a hidden / underscore file)? */
export const isDropInData = (path) => {
  const name = String(path).split("/").pop() ?? "";
  return name.endsWith(".json") && !name.endsWith(".schema.json") && !name.startsWith("_") && !name.startsWith(".");
};

/** Every entry in a kind's files: a file holds one entry, or a list of entries (a batch). Each keeps its file path. */
export function dropInEntries(files) {
  return (files ?? []).flatMap((file) => (Array.isArray(file.data) ? file.data : [file.data]).map((entry, index) => ({ path: file.path, index: Array.isArray(file.data) ? index : null, entry })));
}

/**
 * The base list followed by every dropped-in entry that has an id the list does not hold yet. Entries without an id,
 * and repeats of an id already present, are left out (content:check reports both).
 */
export function mergeById(base, files, idField = "id") {
  const seen = new Set(base.map((entry) => entry?.[idField]));
  const added = [];
  for (const { entry } of dropInEntries(files)) {
    const id = entry && typeof entry === "object" ? entry[idField] : undefined;
    if (typeof id !== "string" || !id || seen.has(id)) continue;
    seen.add(id);
    added.push(entry);
  }
  return added.length ? [...base, ...added] : base;
}

/** A fighter's voice with every dropped-in line for that fighter added (content/additions/voice-lines). Lines whose id
 * the voice already has are skipped. */
export function withVoiceLines(voice, files) {
  if (!voice) return voice;
  const have = new Set(voice.lines.map((line) => line.id));
  const added = [];
  for (const { entry } of dropInEntries(files)) {
    if (!entry || entry.speakerId !== voice.id || !Array.isArray(entry.lines)) continue;
    for (const line of entry.lines) {
      if (!line || typeof line.id !== "string" || typeof line.text !== "string" || have.has(line.id)) continue;
      have.add(line.id);
      added.push({ context: "general", audience: "general_teen_plus", ...line, delivery: line.delivery ?? voice.delivery, weight: line.weight ?? 1 });
    }
  }
  return added.length ? { ...voice, lines: [...voice.lines, ...added] } : voice;
}

/** The Forms a Kata set lists: its own, then any a dropped-in problem opens (`form: { title, blurb }`), else a plain
 * "Form N" for a problem numbered past the last Form. */
export function kataFormsWith(forms, problems, formSize) {
  const out = [...forms];
  const have = new Set(forms.map((form) => form.number));
  for (const problem of problems) {
    const number = Math.ceil(problem.number / formSize);
    if (!Number.isFinite(number) || have.has(number)) continue;
    have.add(number);
    out.push({ number, title: problem.form?.title ?? `Form ${number}`, blurb: problem.form?.blurb ?? "" });
  }
  return out.sort((a, b) => a.number - b.number);
}

/**
 * Card models with each card errata (content/additions/errata/) laid over: only the fields an errata sets change, and
 * never the catalog ID. Fighter errata (DDB-CHR-…, stats and ability text) patch the base catalog instead
 * (engine/content/fighter-import.mjs). `usable(set)` keeps out an errata the build cannot take yet.
 */
export function modelsWithErrata(models, files, usable = () => true) {
  const FIGHTER_FIELDS = new Set(["stats", "rulesText", "flavorText"]);
  const patches = new Map(dropInEntries(files).map(({ entry }) => entry)
    .filter((entry) => entry?.set && typeof entry.set === "object" && typeof entry.catalogId === "string" && !entry.catalogId.startsWith("DDB-CHR-") && usable(entry.set))
    .map((entry) => [entry.catalogId, Object.fromEntries(Object.entries(entry.set).filter(([field]) => !FIGHTER_FIELDS.has(field)))]));
  if (!patches.size) return models;
  return models.map((model) => (patches.has(model.sourceCatalogId) ? { ...model, ...structuredClone(patches.get(model.sourceCatalogId)) } : model));
}
