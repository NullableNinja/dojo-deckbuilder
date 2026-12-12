// Where each guided tour stands on this device (docs/spotlight-tutorial-plan.md §3.4): one record, paper-fu-tours-v1,
// listed in app/platform/save-manifest.ts and read and written only through the storage adapter (decision 247). A tour with no
// entry is unseen. Anything malformed reads as unseen, because saves are data from storage, never trusted.
import { saveStorage, type StorageBackend } from "../../platform/save-store.ts";

import { saveKey } from "../../platform/save-manifest.ts";
const KEY = saveKey("paper-fu-tours-v1");

export type TourStatus = "offered-declined" | "in-progress" | "skipped" | "completed";
/** `runs`: how many times the tour has been started on this device (its guide takes turns by it, guideFor). */
export type TourEntry = { status: TourStatus; version: number; step?: string; runs?: number };
type ToursRecord = Record<string, TourEntry>;

const STATUSES: ReadonlySet<string> = new Set<TourStatus>(["offered-declined", "in-progress", "skipped", "completed"]);

function parseEntry(value: unknown): TourEntry | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const { status, version, step, runs } = value as Record<string, unknown>;
  if (typeof status !== "string" || !STATUSES.has(status) || !Number.isInteger(version) || (version as number) < 1) return null;
  return { status: status as TourStatus, version: version as number, ...(typeof step === "string" && step ? { step } : {}), ...(Number.isInteger(runs) && (runs as number) > 0 ? { runs: runs as number } : {}) };
}

/** The record from its stored text: every well-formed entry, nothing else. */
export function parseTours(text: string | null): ToursRecord {
  try {
    const parsed: unknown = JSON.parse(text ?? "{}");
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    return Object.fromEntries(Object.entries(parsed).flatMap(([id, value]) => { const entry = parseEntry(value); return entry ? [[id, entry]] : []; }));
  } catch {
    return {};
  }
}

type Store = Pick<StorageBackend, "getItem" | "setItem">;

export function readTours(store: Store = saveStorage): ToursRecord {
  try { return parseTours(store.getItem(KEY)); } catch { /* storage blocked or the record unreadable: use the fallback */ return {}; }
}

/** One tour's entry, or null while it is unseen. */
export const tourEntry = (id: string, store: Store = saveStorage): TourEntry | null => readTours(store)[id] ?? null;

const sameEntry = (a: TourEntry | null, b: TourEntry) => Boolean(a) && a!.status === b.status && a!.version === b.version && a!.step === b.step && a!.runs === b.runs;

/**
 * Files a tour's entry. Writes only when it changed, so a step re-rendered a hundred times is saved once. The run count
 * carries over unless the entry sets it. Returns whether anything was written.
 */
export function fileTour(id: string, entry: TourEntry, store: Store = saveStorage): boolean {
  const record = readTours(store);
  const runs = entry.runs ?? record[id]?.runs;
  const next: TourEntry = runs ? { ...entry, runs } : entry;
  if (sameEntry(record[id] ?? null, next)) return false;
  try {
    store.setItem(KEY, JSON.stringify({ ...record, [id]: next }));
    return true;
  } catch { /* storage blocked or the record unreadable: use the fallback */
    return false; // storage blocked: the tour still runs, it just starts over next time
  }
}

/**
 * Starts a tour from its first step ("Show me how", "Show me again", an accepted offer): its entry is in progress again
 * and its run count goes up by one. Returns the new run's number (1 for the first).
 */
export function startTour(tour: { id: string; version: number; steps: readonly { id: string }[] }, store: Store = saveStorage): number {
  const runs = (tourEntry(tour.id, store)?.runs ?? 0) + 1;
  fileTour(tour.id, { status: "in-progress", version: tour.version, step: tour.steps[0].id, runs }, store);
  return runs;
}
