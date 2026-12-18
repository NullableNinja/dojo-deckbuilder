// Series completions this device has already celebrated (docs/collection-packs-plan.md, section 3.6), so finishing a
// series throws its confetti exactly once per device: in the pack opening when a pack completes it, or over whatever
// page is open when it completes another way (the Card of the Day, a Story Mode prize). The record is created holding
// every series complete at that moment, so a returning player or an imported save never gets a pile of old confetti.
//
// Framework-free. Every read and write goes through the storage adapter (app/platform/save-store.ts) and is wrapped: blocked
// storage celebrates nothing rather than celebrating forever.
import { saveStorage, type StorageBackend } from "../platform/save-store.ts";
import { defineRecord } from "../platform/save-record.ts";
import { saveKey } from "../platform/save-manifest.ts";

export const CELEBRATED_KEY = saveKey("paper-fu-celebrated-series-v1");
type Store = Pick<StorageBackend, "getItem" | "setItem">;

export const celebratedRecord = defineRecord<string[]>({ label: "series celebration record",
  key: CELEBRATED_KEY,
  version: 1,
  parse: (value) => Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : null,
  empty: () => [],
});

/** The celebrated series, or null when this device has no record yet (or cannot keep one). */
function readCelebrated(storage: Store): Set<string> | null {
  const ids = celebratedRecord.peek(storage);
  return ids ? new Set(ids) : null;
}

const writeCelebrated = (ids: Iterable<string>, storage: Store) => celebratedRecord.write([...new Set(ids)].sort(), storage);

/**
 * Claim the completions still to celebrate: the series complete now that this device has not celebrated. They are
 * recorded as celebrated in the same step, so a second call (a reload, another tab) returns nothing. The first call on a
 * device only creates the record. When storage is blocked nothing is claimed.
 */
export function claimCelebrations(complete: string[], storage: Store = saveStorage): string[] {
  const celebrated = readCelebrated(storage);
  if (!celebrated) { writeCelebrated(complete, storage); return []; }
  const fresh = complete.filter((id) => !celebrated.has(id));
  if (!fresh.length) return [];
  return writeCelebrated([...celebrated, ...fresh], storage) ? fresh : [];
}

/** Record completions as celebrated without showing them (an imported save; a pack opening that showed its own). */
export function markCelebrated(ids: string[], storage: Store = saveStorage) {
  writeCelebrated([...(readCelebrated(storage) ?? []), ...ids], storage);
}

// ---- The hold: while a pack opening is on screen it owns the moment, so the page-wide celebration waits. ----
let holds = 0;
const releases = new Set<() => void>();

/** Hold page-wide celebrations; call the returned function to let them go again. */
export function holdCelebrations() {
  holds += 1;
  let released = false;
  return () => {
    if (released) return;
    released = true;
    holds -= 1;
    if (!holds) releases.forEach((listener) => listener());
  };
}
export const celebrationsHeld = () => holds > 0;
/** Hear when the last hold is released. Returns the unsubscribe function. */
export function onCelebrationsReleased(listener: () => void) { releases.add(listener); return () => { releases.delete(listener); }; }
