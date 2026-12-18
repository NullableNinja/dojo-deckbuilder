// The Incident Archive: the last dozen finished engine matches on this device, each as a replay code with a
// one-line summary, so any of them can be watched again or shared.
import { useSyncExternalStore } from "react";
import { defineRecord } from "../platform/save-record.ts";
import { saveKey } from "../platform/save-manifest.ts";
/** `carePackage`: the player opened a Care Package (an assist house rule) for the match. */
export type ArchivedMatch = { id: string; at: string; mode: string; fighters: string[]; human: number; winner: number | null; rounds: number; code: string; event?: string; carePackage?: true };
export const replaysRecord = defineRecord<ArchivedMatch[]>({ key: saveKey("paper-fu-replays-v1"), version: 1, label: "your Incident Archive", parse: (value) => Array.isArray(value) ? value : null, empty: () => [] });
const LIMIT = 12;
const listeners = new Set<() => void>();
let cached: ArchivedMatch[] | null = null;

export function archivedMatches(): ArchivedMatch[] {
  if (cached) return cached;
  cached = replaysRecord.read();
  return cached;
}

export function archiveMatch(entry: ArchivedMatch) {
  const next = [entry, ...archivedMatches().filter((match) => match.id !== entry.id)].slice(0, LIMIT);
  cached = next;
  replaysRecord.write(next); // false when storage is full or blocked: kept for this visit
  for (const listener of listeners) listener();
}

/** Take one match out of the archive (a retired First Printing match, app/play/retired-match.ts). */
export function removeArchivedMatch(id: string) {
  const next = archivedMatches().filter((match) => match.id !== id);
  cached = next;
  replaysRecord.write(next); // false when storage is full or blocked: removed for this visit
  for (const listener of listeners) listener();
}

const EMPTY: ArchivedMatch[] = [];
export function useArchivedMatches() {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, archivedMatches, () => EMPTY);
}
