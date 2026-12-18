// Cosmetics granted by an event rather than earned on a track: today only the Internal Audit's titles,
// granted when a guard catches an edit and its notice names one (app/platform/audit-notice.ts). Each item is granted
// once ever and is a look only: nothing here touches the career, its Merit or its wallet. The catalog
// (content/cosmetics.json, `grant`) holds each item's name; this record holds only which ids this device was granted.
import { defineRecord, type RecordStore } from "../platform/save-record.ts";
import { saveKey } from "../platform/save-manifest.ts";

const asIds = (value: unknown): string[] | null => (Array.isArray(value) ? [...new Set(value.filter((id): id is string => typeof id === "string"))].sort() : null);

export const grantedCosmeticsRecord = defineRecord<string[]>({ label: "granted cosmetics list", key: saveKey("paper-fu-granted-cosmetics-v1"), version: 1, parse: asIds, empty: () => [] });

/** The ids of every cosmetic granted on this device. `store`: the save store (tests pass an in-memory one). */
export const grantedCosmetics = (store?: RecordStore | null): ReadonlySet<string> => new Set(grantedCosmeticsRecord.read(store));

/** Grant `id` once ever; true when it is new and was kept (storage that refuses the write grants, and says, nothing). */
export function grantCosmetic(id: string, store?: RecordStore | null): boolean {
  const held = grantedCosmetics(store);
  if (held.has(id)) return false;
  return grantedCosmeticsRecord.write([...new Set([...held, id])].sort(), store);
}
