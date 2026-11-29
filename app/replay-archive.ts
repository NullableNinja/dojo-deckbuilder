// The Incident Archive: the last dozen finished engine matches on this device, each as a replay code with a
// one-line summary, so any of them can be watched again or shared.
import { useSyncExternalStore } from "react";

export type ArchivedMatch = { id: string; at: string; mode: string; fighters: string[]; human: number; winner: number | null; rounds: number; code: string; event?: string };
const KEY = "paper-fu-replays-v1";
const LIMIT = 12;
const listeners = new Set<() => void>();
let cached: ArchivedMatch[] | null = null;

export function archivedMatches(): ArchivedMatch[] {
  if (cached) return cached;
  try { const parsed = JSON.parse(window.localStorage.getItem(KEY) ?? "[]"); cached = Array.isArray(parsed) ? parsed : []; } catch { cached = []; }
  return cached;
}

export function archiveMatch(entry: ArchivedMatch) {
  const next = [entry, ...archivedMatches().filter((match) => match.id !== entry.id)].slice(0, LIMIT);
  cached = next;
  try { window.localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* storage full or blocked: kept for this visit */ }
  for (const listener of listeners) listener();
}

const EMPTY: ArchivedMatch[] = [];
export function useArchivedMatches() {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, archivedMatches, () => EMPTY);
}
