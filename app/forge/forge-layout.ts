// The Card Forge builder's layout preference: "page" (all five steps on one page) or "steps". A setting on this device,
// stored as the bare word "page" or "steps" (not JSON) under its shipped key. Blocked storage reads as the five-step
// layout, and a choice that cannot be stored lasts this visit.
import { defineRecord } from "../platform/save-record.ts";
import { saveKey } from "../platform/save-store.ts";

const layoutRecord = defineRecord<boolean>({ label: "Card Forge layout setting",
  key: saveKey("paper-fu-forge-layout-v1"),
  version: 1,
  deserialize: (text) => text,
  serialize: (onePage) => (onePage ? "page" : "steps"),
  parse: (word) => word === "page",
  empty: () => false,
});

/** Whether the builder shows every step on one page. */
export const readOnePage = (): boolean => layoutRecord.read();
/** Keep the builder's layout choice on this device. */
export const writeOnePage = (onePage: boolean): void => { layoutRecord.write(onePage); };
