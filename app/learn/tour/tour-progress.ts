// Where each guided tour stands on this device (docs/spotlight-tutorial-plan.md §3.4): one record, paper-fu-tours-v1,
// listed in app/platform/save-manifest.ts and read and written only through the storage adapter (decision 247). A tour with no
// entry is unseen. Anything malformed reads as unseen, because saves are data from storage, never trusted.
import type { StorageBackend } from "../../platform/save-store.ts";
import { asObject, defineRecord } from "../../platform/save-record.ts";
import { saveKey } from "../../platform/save-manifest.ts";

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

export const toursRecord = defineRecord<ToursRecord>({ label: "tour progress record",
  key: saveKey("paper-fu-tours-v1"),
  version: 1,
  parse: (value) => {
    const parsed = asObject(value);
    return parsed && Object.fromEntries(Object.entries(parsed).flatMap(([id, entry]) => { const tour = parseEntry(entry); return tour ? [[id, tour]] : []; }));
  },
  empty: () => ({}),
});

/** The record from its stored text: every well-formed entry, nothing else. */
export const parseTours = (text: string | null): ToursRecord => toursRecord.fromText(text) ?? {};

type Store = Pick<StorageBackend, "getItem" | "setItem">;

export const readTours = (store?: Store): ToursRecord => toursRecord.read(store);

/** One tour's entry, or null while it is unseen. */
export const tourEntry = (id: string, store?: Store): TourEntry | null => readTours(store)[id] ?? null;

const sameEntry = (a: TourEntry | null, b: TourEntry) => Boolean(a) && a!.status === b.status && a!.version === b.version && a!.step === b.step && a!.runs === b.runs;

/**
 * Files a tour's entry. Writes only when it changed, so a step re-rendered a hundred times is saved once. The run count
 * carries over unless the entry sets it. Returns whether anything was written.
 */
export function fileTour(id: string, entry: TourEntry, store?: Store): boolean {
  const record = readTours(store);
  const runs = entry.runs ?? record[id]?.runs;
  const next: TourEntry = runs ? { ...entry, runs } : entry;
  if (sameEntry(record[id] ?? null, next)) return false;
  return toursRecord.write({ ...record, [id]: next }, store); // false when storage is blocked: the tour starts over next time
}

/**
 * Starts a tour from its first step ("Show me how", "Show me again", an accepted offer): its entry is in progress again
 * and its run count goes up by one. Returns the new run's number (1 for the first).
 */
export function startTour(tour: { id: string; version: number; steps: readonly { id: string }[] }, store?: Store): number {
  const runs = (tourEntry(tour.id, store)?.runs ?? 0) + 1;
  fileTour(tour.id, { status: "in-progress", version: tour.version, step: tour.steps[0].id, runs }, store);
  return runs;
}
