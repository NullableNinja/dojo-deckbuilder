// Kata Problems progress on this device: attempts, the first solve, and whether it was a clean solve (first try,
// no hint). Kept apart from the solver so the Wardrobe can read the tally without loading the engine.
import { saveStorage } from "../platform/save-store.ts";
import { saveKey } from "../platform/save-manifest.ts";
const KEY = saveKey("paper-fu-kata-v1");

type KataEntry = { solvedAt: string; attempts: number; clean?: boolean };
export type KataProgress = Record<string, KataEntry>;
export type KataTally = { solved: number; clean: number };

export function readKataProgress(): KataProgress {
  try { const parsed = JSON.parse(saveStorage.getItem(KEY) ?? "{}"); return parsed && typeof parsed === "object" ? parsed : {}; } catch { /* storage blocked or the record unreadable: use the fallback */ return {}; }
}

/** Counts solves and clean solves. An entry from before clean solves were recorded counts if it took one attempt. */
export function tallyKata(progress: KataProgress): KataTally {
  const entries = Object.values(progress).filter((entry) => entry?.solvedAt);
  return { solved: entries.length, clean: entries.filter((entry) => entry.clean ?? entry.attempts === 1).length };
}

/** The tally for one set of problems: only entries for these ids count (each set keeps its own count). */
export const tallyFor = (progress: KataProgress, problemIds: string[]): KataTally => tallyKata(Object.fromEntries(problemIds.flatMap((id) => progress[id] ? [[id, progress[id]]] : [])));

/** Every solve on this device, whichever set: the reward ladder counts both sets. */
export const kataTally = () => tallyKata(readKataProgress());

/** Records one attempt. A solve is clean when it is the first attempt at that problem and no hint was shown. */
export function nextKataProgress(progress: KataProgress, id: string, solved: boolean, hinted: boolean, now: string): KataProgress {
  const entry = progress[id] ?? { solvedAt: "", attempts: 0 };
  const firstSolve = solved && !entry.solvedAt;
  return { ...progress, [id]: { attempts: entry.attempts + 1, solvedAt: entry.solvedAt || (solved ? now : ""), clean: firstSolve ? entry.attempts === 0 && !hinted : entry.clean ?? false } };
}

export function recordAttempt(id: string, solved: boolean, hinted = false) {
  const next = nextKataProgress(readKataProgress(), id, solved, hinted, new Date().toISOString());
  try { saveStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage blocked */ }
  return next;
}
