// "Next on the docket" outside Story Mode (framework §6.5, SM2-160, SM2-033): Home's Story card reads the Saga save and
// the package's small files (package.json, arcs, chapter.json: no scripts, boards, events or cards) to say what is next
// and to link straight to it: the board of the run in progress (the die in your hand in one tap), else the chapter
// picker. Which chapter is next is the engine's (engine/story/saga.mjs nextOnDocket); this only words it.
import { indexPackage } from "../../engine/story/package.mjs";
import { saveStorage } from "../platform/save-store.ts";
import { docketFor, type Docket } from "./story-docket-words.ts";
import { saveKey } from "../platform/save-manifest.ts";
export type { Docket };

type Json = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const ROOT = "../../content/story/packages/";
const META = import.meta.glob<Json>(["../../content/story/packages/*/package.json", "../../content/story/packages/*/arcs/*.json", "../../content/story/packages/*/chapters/*/chapter.json"], { eager: true, import: "default" });
const SAGA_RECORD = saveKey("paper-fu-story-saga-v1");


let outline: ReturnType<typeof indexPackage> | null = null;
/** The first package's outline: its arcs and chapters, each chapter playable when it names a board. */
function packageOutline() {
  if (outline) return outline;
  const id = [...new Set(Object.keys(META).map((path) => path.slice(ROOT.length).split("/")[0]))].sort()[0];
  const under = (dir: string) => Object.entries(META).filter(([path]) => path.startsWith(`${ROOT}${id}/${dir}/`)).sort(([a], [b]) => a.localeCompare(b)).map(([, json]) => json);
  outline = indexPackage({
    package: META[`${ROOT}${id}/package.json`],
    arcs: under("arcs"),
    // A chapter's board file is not loaded here: `boardLater` marks it playable.
    chapters: under("chapters").map((chapter) => ({ chapter, boardLater: Boolean(chapter.board) })),
  });
  return outline;
}

/** The docket line for a Saga save (its stored JSON text). */
export const docketFrom = (text: string | null): Docket => docketFor(packageOutline(), text);

/** The docket for this device's Saga. */
export const sagaDocket = (): Docket => { try { return docketFrom(saveStorage.getItem(SAGA_RECORD)); } catch { /* storage blocked or the record unreadable: use the fallback */ return docketFrom(null); } };
