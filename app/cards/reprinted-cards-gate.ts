// Whether this device may owe the one-time "Your cards were reprinted" note (app/cards/reprinted-cards.tsx), read without
// loading the renamed-card list or the career: the career store kept the pre-migration save here, and the note has not
// been read. Home's shell imports only this; the note's module and its data load when it can be owed.
import { saveStorage } from "../platform/save-store.ts";
import { defineRecord } from "../platform/save-record.ts";
import { softFailure } from "../platform/soft-failure.ts";
import { saveKey } from "../platform/save-manifest.ts";

const BEFORE_ONE_COLLECTION_KEY = saveKey("paper-fu-career-v1-before-one-collection");

// The seen-state. A progress record (app/platform/save-manifest.ts), so it travels with saves and the cloud and never replays.
export const REPRINTS_SEEN_RECORD = "paper-fu-reprints-seen-v1";
/** `seen`: the note has been read (closed any way: Got it, the ✕, Escape, the scrim). */
export type ReprintRecord = { seen: boolean };
export const reprintsSeenRecord = defineRecord<ReprintRecord>({ label: "reprinted-cards note",
  key: saveKey(REPRINTS_SEEN_RECORD),
  version: 1,
  parse: (raw) => {
    const value = raw as Partial<ReprintRecord> | null;
    if (!value || typeof value !== "object" || typeof value.seen !== "boolean") return null;
    return { seen: value.seen };
  },
  empty: () => ({ seen: false }),
});

export function reprintNoteMayBeOwed(storage: Pick<Storage, "getItem"> | null = saveStorage): boolean {
  try {
    if (!storage?.getItem(BEFORE_ONE_COLLECTION_KEY)) return false;
    const seen = reprintsSeenRecord.raw(storage);
    return !seen || !(JSON.parse(seen) as { seen?: boolean })?.seen;
  } catch (error) { softFailure("reprint note check: storage blocked or the seen-record unreadable", error); return false; }
}
