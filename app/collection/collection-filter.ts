// The Filed / Unfiled / Foil filter shared by the Card Library and the Collection's series pages, kept for the visit
// (`paper-fu-collection-filter`, a visit record in app/platform/save-manifest.ts).
import { useSyncExternalStore } from "react";
import type { OwnershipLook } from "./collection";
import { visitStorage } from "../platform/save-store.ts";

import { saveKey } from "../platform/save-manifest.ts";
import { defineRecord } from "../platform/save-record.ts";

export type OwnershipFilter = "all" | "filed" | "unfiled" | "foil";
export const OWNERSHIP_FILTERS: { id: OwnershipFilter; label: string }[] = [
  { id: "all", label: "All" }, { id: "filed", label: "Collected" }, { id: "unfiled", label: "Uncollected" }, { id: "foil", label: "Foil" },
];
const KEY = saveKey("paper-fu-collection-filter");

const isOwnershipFilter = (value: unknown): value is OwnershipFilter => OWNERSHIP_FILTERS.some((entry) => entry.id === value);
/** The filter kept for this visit, stored as its bare id (no JSON). Blocked storage: the filter applies for this page. */
const filterRecord = defineRecord<OwnershipFilter>({ label: "collection filter setting",
  key: KEY, version: 1, empty: () => "all",
  deserialize: (text) => text, serialize: (filter) => filter, parse: (value) => isOwnershipFilter(value) ? value : null,
});
const readFilter = () => filterRecord.read(visitStorage);

// One value for the whole page: the Series tab's binder and the sheet opened from it show the same filter.
let current: OwnershipFilter | null = null;
const listeners = new Set<() => void>();

/** The filter for this visit. */
export const currentOwnershipFilter = () => (current ??= readFilter());

/** Follow changes to the filter; returns the unsubscribe. */
export function subscribeOwnershipFilter(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** Choose a filter: kept for the visit, and every view of it follows. */
export function chooseOwnershipFilter(next: OwnershipFilter) {
  current = next;
  filterRecord.write(next, visitStorage);
  listeners.forEach((listener) => listener());
}

/** The filter for this visit, and a setter that keeps it. */
export function useOwnershipFilter() {
  const filter = useSyncExternalStore(subscribeOwnershipFilter, currentOwnershipFilter, () => "all" as OwnershipFilter);
  return [filter, chooseOwnershipFilter] as const;
}

/** Whether a card passes the filter. Issued and loaned cards count as filed: the player has them. */
export function passesFilter(filter: OwnershipFilter, look: OwnershipLook, foil: boolean) {
  if (filter === "all") return true;
  if (filter === "foil") return foil;
  return filter === "unfiled" ? look === "unfiled" : look !== "unfiled";
}
