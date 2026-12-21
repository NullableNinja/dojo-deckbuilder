// Your Office Pool entry on this device (app/home/office-pool.ts): this week's picks and the results settled so far.
// One record, `paper-fu-office-pool-v1`; a new week starts a fresh entry, and the pay is filed by the career's receipt id.
import { defineRecord } from "../platform/save-record.ts";
import { saveKey } from "../platform/save-manifest.ts";
import { entryFor, freshEntry, parseEntry, type PoolEntry } from "./office-pool.ts";

export const POOL_RECORD = defineRecord<PoolEntry | null>({ label: "Office Pool record",
  key: saveKey("paper-fu-office-pool-v1"),
  version: 1,
  parse: parseEntry,
  empty: () => null,
});

/** This week's entry (fresh when the stored one is from another week or unreadable). */
export const readPoolEntry = (week: number) => entryFor(POOL_RECORD.read(), week);
export const writePoolEntry = (entry: PoolEntry) => POOL_RECORD.write(entry);
export { freshEntry };
