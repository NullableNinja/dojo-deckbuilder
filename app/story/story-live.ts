// Which arcs players may play, read without loading Story Mode (Home, the Desk, Play, Today, Personnel): each package's
// saga block and its arc index (`arc-index.json`, the four fields this gate reads, written by scripts/story/story-import.mjs),
// through the engine's one gate (engine/story/availability.mjs). The full arc files stay in Story's own chunks.
import { arcIsLive } from "../../engine/story/availability.mjs";

type ArcFile = { id?: string; protagonistId?: string; act?: string; status?: string };
// Under Vite (import.meta.env is set) the package files are bundled; a plain Node test sees none, so nothing is locked.
const INDEXES: Record<string, ArcFile[]> = import.meta.env ? import.meta.glob<ArcFile[]>("../../content/story/packages/*/arc-index.json", { eager: true, import: "default" }) : {};
const ARCS: Record<string, ArcFile> = Object.fromEntries(Object.entries(INDEXES).flatMap(([path, arcs]) => arcs.map((arc) => [`${path}#${arc.id}`, arc])));
const SAGAS: Record<string, { actStatus?: Record<string, string> }> = import.meta.env ? import.meta.glob<{ actStatus?: Record<string, string> }>("../../content/story/packages/*/package.json", { eager: true, import: "saga" }) : {};
const packageOf = (key: string) => key.replace(/\/arc-index\.json#.*$/, "/package.json");

/** Every live arc file. */
export const LIVE_ARCS: readonly ArcFile[] = Object.entries(ARCS).filter(([path, arc]) => arcIsLive(SAGAS[packageOf(path)], arc)).map(([, arc]) => arc);
const LIVE_IDS = new Set(LIVE_ARCS.map((arc) => arc.id));

/**
 * Whether a saved run's arc is live. A run with no arc on file is let through, and so is every run where no package is
 * bundled (a Node test without Vite): like an unstaged package, nothing is locked.
 */
export const runArcLive = (arcId: unknown) => typeof arcId !== "string" || !Object.keys(ARCS).length || LIVE_IDS.has(arcId);
