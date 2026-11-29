// Postcard duels on this device: the latest postcard of each, whose move it is, and how it ended.
import { useSyncExternalStore } from "react";

export type DuelEntry = { id: string; names: [string, string]; fighters: [string, string]; mySeat: number; code: string; status: "your-move" | "their-move" | "finished" | "invited"; winner: number | null; updatedAt: string };
const KEY = "paper-fu-postcards-v1";
const listeners = new Set<() => void>();
let cached: DuelEntry[] | null = null;

export function duelEntries(): DuelEntry[] {
  if (cached) return cached;
  try { const parsed = JSON.parse(window.localStorage.getItem(KEY) ?? "[]"); cached = Array.isArray(parsed) ? parsed : []; } catch { cached = []; }
  return cached;
}

export function fileDuel(entry: DuelEntry) {
  cached = [entry, ...duelEntries().filter((duel) => duel.id !== entry.id)].slice(0, 20);
  try { window.localStorage.setItem(KEY, JSON.stringify(cached)); } catch { /* storage blocked: kept for this visit */ }
  for (const listener of listeners) listener();
}

const EMPTY: DuelEntry[] = [];
export function useDuelEntries() {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, duelEntries, () => EMPTY);
}
