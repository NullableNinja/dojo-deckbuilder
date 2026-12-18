// Node-side loading for Story Packages: reads a package folder into the raw shape engine/story/package.mjs indexes,
// the card catalog a chapter run deals from, and the references the validator checks against (fighters, speakers,
// cards, canon events, art). Used by npm run story:check, story:import and the tests; the app has its own loader.
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { basename, join } from "node:path";
import { createSecondPrintingData } from "../../engine/game.mjs";
import { storyCatalog } from "../../engine/story/catalog.mjs";
import { mergeById } from "../../engine/content/drop-ins.mjs";
import { readDropIns } from "../drop-ins/read.mjs";

const readJson = (path) => JSON.parse(readFileSync(path, "utf8"));
const readOptional = (path, fallback) => (existsSync(path) ? readJson(path) : fallback);
const jsonFiles = (dir) => (existsSync(dir) ? readdirSync(dir).filter((name) => name.endsWith(".json")).sort() : []);

export const PACKAGES_DIR = "content/story/packages";

/** The only Classic data the Arc Ledger needs ahead of a replay. */
export function classicActHeadings(root = ".") {
  return readJson(join(root, "content/story/story-mode.json")).acts.map(({ id, title }) => ({ id, title }));
}

/** The package folders under content/story/packages. */
export const packageIds = (root = ".") => (existsSync(join(root, PACKAGES_DIR)) ? readdirSync(join(root, PACKAGES_DIR), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name).sort() : []);

/** A package folder as the raw object engine/story/package.mjs indexes. */
export function loadPackageDir(dir) {
  const chaptersDir = join(dir, "chapters");
  const chapters = (existsSync(chaptersDir) ? readdirSync(chaptersDir).sort() : []).map((id) => {
    const at = join(chaptersDir, id);
    return { chapter: readJson(join(at, "chapter.json")), script: readOptional(join(at, "script.json"), null), board: readOptional(join(at, "board.json"), null), events: readOptional(join(at, "events.json"), []) };
  });
  const acts = {};
  for (const name of jsonFiles(join(dir, "events")).filter((file) => file.startsWith("act-"))) acts[basename(name, ".json").slice(4)] = readJson(join(dir, "events", name));
  return {
    package: readJson(join(dir, "package.json")),
    arcs: jsonFiles(join(dir, "arcs")).map((name) => readJson(join(dir, "arcs", name))),
    chapters,
    events: { acts, global: readOptional(join(dir, "events", "global.json"), []), sets: Object.fromEntries(jsonFiles(join(dir, "events", "sets")).map((name) => [basename(name, ".json"), readJson(join(dir, "events", "sets", name))])) },
    perks: withFolder(dir, "perks"), deskItems: withFolder(dir, "deskItems"), dice: withFolder(dir, "dice"),
  };
}

/** A list kind's main file (perks.json) followed by every file dropped in its folder (perks/*.json), in name order
 * (the app's twin is app/story/story-package.ts withFolder). */
function withFolder(dir, kind) {
  const listOf = (json) => (json === undefined || json === null ? [] : Array.isArray(json) ? json : [json]);
  return [...listOf(readOptional(join(dir, `${kind}.json`), [])), ...jsonFiles(join(dir, kind)).flatMap((name) => listOf(readJson(join(dir, kind, name))))];
}

export const loadPackage = (id, root = ".") => loadPackageDir(join(root, PACKAGES_DIR, id));

const secondPrinting = new Map();

/**
 * The Second Printing game data, as the app's EngineSession.secondPrintingData() builds it: the canonical rules, fighters
 * and starter deck (the rewritten starters laid over), and every Second Printing card whose program runs. Once per root.
 */
export function loadSecondPrintingData(root = ".") {
  if (secondPrinting.has(root)) return secondPrinting.get(root);
  const cards = readJson(join(root, "app/data/cards.json")).cards;
  const cardEffects = readJson(join(root, "app/data/card-effects.json"));
  const base = {
    definition: readJson(join(root, "app/data/game-definition.json")), cards, cardEffects, cardEffectById: new Map(Object.entries(cardEffects.cards ?? {})),
    comboRequirements: readJson(join(root, "app/data/combo-requirements.json")), byId: new Map(cards.map((card) => [card.catalogId, card])),
  };
  const pack = readJson(join(root, "content/editions/second-printing/runtime.json"));
  const statuses = readJson(join(root, "content/editions/second-printing/statuses.json"));
  const data = createSecondPrintingData(base, { cards: pack.cards, programs: pack.programs, statuses, learnedCombos: pack.learnedCombos, tempo: pack.tempo });
  secondPrinting.set(root, data);
  return data;
}

/** The catalog a chapter run deals from (the same as app/story/story-package.ts sagaCatalog): the Second Printing's starter deck and its Market and Equipment pools. */
export const loadCatalog = (root = ".") => storyCatalog(loadSecondPrintingData(root));

function artIds(root) {
  const ids = new Set();
  const backdrops = join(root, "app/assets/locations/backdrops");
  for (const name of existsSync(backdrops) ? readdirSync(backdrops) : []) if (name.endsWith(".webp")) ids.add(basename(name, ".webp"));
  // Every picture under app/assets/story by its path without the extension (campaigns/001/001-chapter-1, covers/arc-x).
  const story = join(root, "app/assets/story");
  const walk = (dir, prefix) => { for (const entry of existsSync(dir) ? readdirSync(dir, { withFileTypes: true }) : []) { if (entry.isDirectory()) walk(join(dir, entry.name), `${prefix}${entry.name}/`); else if (entry.name.endsWith(".webp")) ids.add(`${prefix}${basename(entry.name, ".webp")}`); } };
  walk(story, "");
  return ids;
}

/**
 * The pose names the fighter sprite packs know (app/mat/pose-ids.ts: POSES, PACK_ORDER and DIALOGUE_POSES): a scene's
 * beat or cast member may name only these. Read from the source so the list is never copied.
 */
export function poseIds(root = ".") {
  const source = readFileSync(join(root, "app/mat/pose-ids.ts"), "utf8");
  const named = [...(source.match(/export const POSES = \[([\s\S]*?)\] as const/)?.[1] ?? "").matchAll(/id: "([a-z0-9-]+)"/g)].map((match) => match[1]);
  const listed = (name) => [...(source.match(new RegExp(`export const ${name} = \\[([\\s\\S]*?)\\] as const`))?.[1] ?? "").matchAll(/"([a-z0-9-]+)"/g)].map((match) => match[1]);
  return new Set([...named, ...listed("PACK_ORDER"), ...listed("DIALOGUE_POSES")]);
}

/** What package references are checked against: fighters, speakers, cards (the ones Story Mode deals), canon events, art. */
export function loadRefs(root = ".") {
  const cards = readJson(join(root, "app/data/cards.json")).cards;
  const archive = readOptional(join(root, "app/data/living-dojo/archive.json"), { supportingCast: [] });
  const canon = readOptional(join(root, "docs/story/events.json"), { events: [] });
  return {
    fighters: new Set(cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId)),
    speakers: new Set([...(archive.supportingCast ?? []).map((entry) => entry.id), ...readJson(join(root, "content/story/speakers.json")).speakers.map((entry) => entry.id)]),
    cards: new Set(loadSecondPrintingData(root).cards.map((card) => card.catalogId)),
    // The Boss profiles a Boss fight may name (an act elite, the hearing's final bout): the ones the Second Printing deals.
    bossProfiles: new Set(loadSecondPrintingData(root).cards.filter((card) => card.subtype === "Boss Profile").map((card) => card.catalogId)),
    canonEvents: new Map((canon.events ?? []).map((event) => [event.id, new Set([...(event.participants ?? []), ...(event.knownBy ?? [])])])),
    art: artIds(root),
    cardPools: new Set(Object.keys(loadCatalog(root).pools)),
    poses: poseIds(root),
    // What a World Change may point at outside Story Mode (id -> its requires), and the location backdrops.
    // Base files plus their drop-in folders (content/additions/job-board, content/additions/banter).
    jobContracts: new Map(mergeById(readJson(join(root, "content/job-board.json")).contracts, readDropIns("job-board")).map((entry) => [entry.id, entry.requires ?? null])),
    ladderEvents: new Map(readJson(join(root, "content/field-test.json")).events.map((entry) => [entry.id, entry.requires ?? null])),
    banterLines: new Map(mergeById(readJson(join(root, "content/world-banter.json")).lines, readDropIns("banter")).map((entry) => [entry.id, entry.requires ?? null])),
    locations: new Set(readdirSync(join(root, "app/assets/locations/backdrops")).filter((name) => name.endsWith(".webp")).map((name) => basename(name, ".webp"))),
  };
}

/** v1's campaigns as migration data ({ id, act, nodes }), from story-mode.json and the campaign scripts. */
export function loadV1Campaigns(root = ".") {
  const story = readJson(join(root, "content/story/story-mode.json"));
  return story.campaigns.map((entry) => ({ id: entry.id, act: entry.act, nodes: (entry.chapters ?? []).map((chapter) => chapter.nodeId) }));
}
