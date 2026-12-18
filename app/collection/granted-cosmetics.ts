// Cosmetics granted by an event rather than earned on a track: today only the Internal Audit's titles and stamps,
// granted when a guard catches an edit and its notice names one (app/platform/audit-notice.ts). Each item is granted
// once ever and is a look only: nothing here touches the career, its Merit or its wallet. The catalog
// (content/cosmetics.json, `grant`) holds each item's name; this record holds only which ids this device was granted.
import { defineRecord, type RecordStore } from "../platform/save-record.ts";
import { saveKey } from "../platform/save-manifest.ts";

const asIds = (value: unknown): string[] | null => (Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === "string"))].sort() : null);

export const grantedCosmeticsRecord = defineRecord<string[]>({ key: saveKey("paper-fu-granted-cosmetics-v1"), version: 1, parse: asIds, empty: () => [] });

/** The ids of every cosmetic granted on this device. `store`: the save store (tests pass an in-memory one). */
export const grantedCosmetics = (store?: RecordStore | null): ReadonlySet<string> => new Set(grantedCosmeticsRecord.read(store));

/** Grant `id` once ever; true when it is new. */
export function grantCosmetic(id: string, store?: RecordStore | null): boolean {
  if (grantedCosmetics(store).has(id)) return false;
  grantedCosmeticsRecord.update((ids) => [...new Set([...ids, id])].sort(), store);
  return true;
}
