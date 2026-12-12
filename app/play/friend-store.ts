// Postcard duels on this device: the latest postcard of each, whose move it is, and how it ended.
import { useSyncExternalStore } from "react";
import { saveStorage } from "../platform/save-store.ts";
import { watchRecord } from "../result/watched-record.ts";

import { saveKey } from "../platform/save-manifest.ts";
type DuelEntry = { id: string; names: [string, string]; fighters: [string, string]; mySeat: number; code: string; status: "your-move" | "their-move" | "finished" | "invited"; winner: number | null; updatedAt: string };
const KEY = saveKey("paper-fu-postcards-v1");
const listeners = new Set<() => void>();
let cached: DuelEntry[] | null = null;
// A cloud merge, a loaded save or another tab may replace the record: read it again, never file over a stale copy.
watchRecord(KEY, () => { cached = null; for (const listener of listeners) listener(); });

export function duelEntries(): DuelEntry[] {
  if (cached) return cached;
  try { const parsed = JSON.parse(saveStorage.getItem(KEY) ?? "[]"); cached = Array.isArray(parsed) ? parsed : []; } catch { /* storage blocked or the record unreadable: use the fallback */ cached = []; }
  return cached;
}

export function fileDuel(entry: DuelEntry) {
  cached = [entry, ...duelEntries().filter((duel) => duel.id !== entry.id)].slice(0, 20);
  try { saveStorage.setItem(KEY, JSON.stringify(cached)); } catch { /* storage blocked: kept for this visit */ }
  for (const listener of listeners) listener();
}

/** Take a duel off this device's list (a retired First Printing postcard or invite, app/play/retired-match.ts). */
export function removeDuel(id: string) {
  cached = duelEntries().filter((duel) => duel.id !== id);
  try { saveStorage.setItem(KEY, JSON.stringify(cached)); } catch { /* storage blocked: removed for this visit */ }
  for (const listener of listeners) listener();
}

const EMPTY: DuelEntry[] = [];
export function useDuelEntries() {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, duelEntries, () => EMPTY);
}
