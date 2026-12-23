// Whether this save has opened What's new on its newest entry: one progress record (it moves with the account slot,
// so every save keeps its own), and a listener list so the Field Agent badge and the card's row clear together.
// Framework-free and free of the entries themselves, so the shell can read it without carrying content/whats-new.json.
import { saveKey } from "./save-manifest.ts";
import { defineRecord, type RecordStore } from "./save-record.ts";

/** The newest entry this save has seen, by its key (null: none yet). */
export const whatsNewSeenRecord = defineRecord<string | null>({ label: "What's new mark", key: saveKey("paper-fu-whats-new-seen-v1"), version: 1, parse: (value) => (typeof value === "string" ? value : null), empty: () => null });

const listeners = new Set<() => void>();
export function subscribeWhatsNewSeen(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** True while there is a newest entry and this save has not opened the sheet on it. */
export const unseenSince = (newest: string | null, store?: RecordStore) => newest !== null && whatsNewSeenRecord.read(store) !== newest;

/** The sheet opened on `newest`: every dot clears. */
export function markSeenThrough(newest: string | null, store?: RecordStore) {
  if (newest === null) return;
  whatsNewSeenRecord.write(newest, store);
  listeners.forEach((listener) => listener());
}
