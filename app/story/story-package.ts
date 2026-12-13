// The app's Story Package loader (framework §2, §8.2): the browser twin of scripts/lib/story-package-fs.mjs. It assembles a
// package folder under content/story/packages into the raw shape engine/story/package.mjs indexes, and the card
// catalog a chapter run deals from. No rules here: the engine reads the package; this only gathers its JSON files.
import { indexPackage } from "../../engine/story/package.mjs";
import sagaCardIndex from "virtual:saga-cards";

type Json = Record<string, unknown>;
// The outline every screen reads (the package, its arcs, each chapter's chapter.json, perks, Desk Items, dice, the global
// and set events) is in the Story chunk. A chapter's script, board and events, and an act's event pool, load when a
// run needs them (loadSagaChapters), so the board's download does not grow with the number of chapters.
const OUTLINE = import.meta.glob<Json | Json[]>([
  "../../content/story/packages/*/*.json", "../../content/story/packages/*/arcs/*.json", "../../content/story/packages/*/chapters/*/chapter.json",
  "../../content/story/packages/*/events/global.json", "../../content/story/packages/*/events/sets/*.json",
  // Drop-in folders (content/story/packages/README.md): one file per batch of perks, Desk Items or dice, added after the main file.
  "../../content/story/packages/*/{perks,deskItems,dice}/*.json",
], { eager: true, import: "default" });
const LATER = import.meta.glob<Json | Json[]>([
  "../../content/story/packages/*/chapters/*/{script,board,events}.json", "../../content/story/packages/*/events/act-*.json",
], { import: "default" });
/** The on-demand files loaded so far, by path. */
const fetched = new Map<string, Json | Json[]>();

/** The engine's view of a package and the catalog it deals from (chapter-run.mjs `env`). */
type SagaEnv = { pkg: SagaPackage; catalog: { starterDeck: string[]; pools: Record<string, string[]> } };
/** The indexed package (engine/story/package.mjs indexPackage), typed as far as the screens read it. */
type SagaPackage = {
  id: string; title: string; version: string; meta: Json & { aliases?: Record<string, string>; saga?: { arcs?: string[] } };
  rules: Json; arcs: Map<string, SagaArc>; chapters: Map<string, SagaChapter>; perks: Map<string, Json>; deskItems: Map<string, { id: string; name: string; text?: string }>;
  dice: Map<string, { id: string; name: string; text?: string; type?: string }>; curses: Record<string, { label: string; text?: string }>;
};
type SagaArc = { id: string; title: string; protagonistId: string; act?: string; cover?: string; tease?: string; chapters: string[]; rewards?: { onComplete?: Reward[] } };
export type Reward = { kind: string; id?: string; amount?: number; for?: string };
type SagaChapter = {
  id: string; title: string; titleCard?: string; location?: string; status?: string; board: { start: string; tiles: Map<string, Json> } | null; playable: boolean;
  events?: { act?: string; newRunMix?: { chapter: number; act: number; global: number } };
  objective?: { label: string; count: number }; bouts?: { boss?: { opponentId?: string } }; rewards?: { firstClear?: Reward[] };
  script: { scenes?: Record<string, SagaScene> };
};
type StageCue = { visual?: "impact" | "reveal" | "quiet" };
type SagaBeat = { id: string; kind: string; text?: string; speaker?: string; delivery?: string; pose?: string; prompt?: string; when?: unknown; options?: { label: string; goto?: string }[]; art?: string; backdrop?: string; onstage?: string[]; cue?: StageCue };
type SagaScene = { backdrop?: string; cast?: { id: string; side?: "left" | "right"; pose?: string }[]; beats?: SagaBeat[]; variants?: unknown[]; cue?: StageCue };

const ROOT = "../../content/story/packages/";

/** The package folders the build holds. */
const sagaPackageIds = (): string[] => [...new Set(Object.keys(OUTLINE).map((path) => path.slice(ROOT.length).split("/")[0]))].sort();

const file = (id: string, rest: string) => OUTLINE[`${ROOT}${id}/${rest}`] ?? fetched.get(`${ROOT}${id}/${rest}`);
function folder(id: string, dir: string) {
  const prefix = `${ROOT}${id}/${dir}/`;
  return [...Object.keys(OUTLINE), ...fetched.keys()].filter((path) => path.startsWith(prefix) && !path.slice(prefix.length).includes("/")).sort()
    .map((path) => ({ name: path.slice(prefix.length).replace(/\.json$/, ""), json: file(id, path.slice(`${ROOT}${id}/`.length)) }));
}
const chapterIdsOf = (id: string) => [...new Set(Object.keys(OUTLINE).filter((path) => path.startsWith(`${ROOT}${id}/chapters/`)).map((path) => path.slice(`${ROOT}${id}/chapters/`.length).split("/")[0]))].sort();

/**
 * A package folder as the raw object the engine indexes (the same shape scripts/lib/story-package-fs.mjs builds), with the
 * chapters loaded so far in full and the others as their chapter.json (`boardLater`: playable once loaded).
 */
function loadSagaRaw(id: string) {
  const acts: Record<string, unknown> = {};
  for (const { name, json } of folder(id, "events")) if (name.startsWith("act-")) acts[name.slice(4)] = json;
  return {
    package: file(id, "package.json"),
    arcs: folder(id, "arcs").map((entry) => entry.json),
    chapters: chapterIdsOf(id).map((chapterId) => {
      const chapter = file(id, `chapters/${chapterId}/chapter.json`) as Json;
      const board = file(id, `chapters/${chapterId}/board.json`) ?? null;
      return { chapter, script: file(id, `chapters/${chapterId}/script.json`) ?? null, board, boardLater: !board && Boolean(chapter.board), events: file(id, `chapters/${chapterId}/events.json`) ?? [] };
    }),
    events: { acts, global: file(id, "events/global.json") ?? [], sets: Object.fromEntries(folder(id, "events/sets").map(({ name, json }) => [name, json])) },
    perks: withFolder(id, "perks"), deskItems: withFolder(id, "deskItems"), dice: withFolder(id, "dice"),
  };
}

/** A list kind's main file (perks.json) followed by every file dropped in its folder (perks/*.json), in name order. */
function withFolder(id: string, kind: string): Json[] {
  const listOf = (json: Json | Json[] | undefined) => (json === undefined ? [] : Array.isArray(json) ? json : [json]);
  return [...listOf(file(id, `${kind}.json`)), ...folder(id, kind).flatMap(({ json }) => listOf(json))];
}

/**
 * The catalog a chapter run deals from, read by data rule (engine/story/catalog.mjs) from the Second Printing game data
 * its bouts are played with: the fixed starter deck, the Market and the Market's Equipment. The same as
 * scripts/lib/story-package-fs.mjs loadCatalog, computed at build time (vite.config.ts `virtual:saga-cards`).
 */
export const sagaCatalog = (): SagaEnv["catalog"] => sagaCardIndex.catalog;

const indexed = new Map<string, { size: number; env: SagaEnv }>();

/**
 * The engine environment for a package, with every chapter loaded so far (loadSagaChapters). Indexed again only when
 * more has loaded, so it is the same object between loads.
 */
export function sagaEnv(id = sagaPackageIds()[0]): SagaEnv {
  const cached = indexed.get(id);
  if (cached?.size === fetched.size) return cached.env;
  const env = { pkg: indexPackage(loadSagaRaw(id)) as SagaPackage, catalog: sagaCatalog() };
  indexed.set(id, { size: fetched.size, env });
  return env;
}

/** Whether a chapter's own files are loaded, so a run of it can be dealt or replayed. */
export const sagaChapterReady = (chapterId: string, id = sagaPackageIds()[0]) => !(sagaEnv(id).pkg.chapters.get(chapterId)?.playable) || Boolean(sagaEnv(id).pkg.chapters.get(chapterId)?.board);

/**
 * Loads chapters' scripts, boards and events, and the event pools of their arcs' acts (all chapters with `"all"`), then
 * returns the environment holding them. Chapters already loaded cost nothing.
 */
export async function loadSagaChapters(chapterIds: readonly (string | null | undefined)[] | "all", id = sagaPackageIds()[0]): Promise<SagaEnv> {
  const outline = sagaEnv(id).pkg;
  const wanted = chapterIds === "all" ? chapterIdsOf(id) : [...new Set(chapterIds.filter((chapterId): chapterId is string => Boolean(chapterId && outline.chapters.has(chapterId))))];
  const acts = new Set(wanted.map((chapterId) => outline.chapters.get(chapterId)?.events?.act ?? outline.arcs.get((outline as unknown as { arcOfChapter: Map<string, string> }).arcOfChapter.get(chapterId) ?? "")?.act).filter(Boolean));
  const paths = [
    ...wanted.flatMap((chapterId) => ["script", "board", "events"].map((name) => `${ROOT}${id}/chapters/${chapterId}/${name}.json`)),
    ...[...acts].map((act) => `${ROOT}${id}/events/act-${act}.json`),
  ].filter((path) => LATER[path] && !fetched.has(path));
  const files = await Promise.all(paths.map((path) => LATER[path]()));
  paths.forEach((path, index) => fetched.set(path, files[index]));
  return sagaEnv(id);
}
