// Postcard duels on this device: the latest postcard of each, whose move it is, and how it ended.
import { useSyncExternalStore } from "react";
import { saveStorage } from "../platform/save-store.ts";
import { watchRecord } from "../result/watched-record.ts";

import { saveKey } from "../platform/save-manifest.ts";
type DuelEntry = { id: string; names: [string, string]; fighters: [string, string]; mySeat: number; code: string; status: "your-move" | "their-move" | "finished" | "invited"; winner: number | null; updatedAt: string; draft?: true };
// `draft` marks an invite written but not yet shared or copied. Older records never carry it, so they read as sent.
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

/** Keep `entries` as this device's list and tell every reader. */
function store(entries: DuelEntry[]) {
  cached = entries;
  try { saveStorage.setItem(KEY, JSON.stringify(cached)); } catch { /* storage blocked: kept for this visit */ }
  for (const listener of listeners) listener();
}

export function fileDuel(entry: DuelEntry) {
  store([entry, ...duelEntries().filter((duel) => duel.id !== entry.id)].slice(0, 20));
}

/** The invite left this device (shared or copied): the draft becomes a sent invite, in place on the list. */
export function markInviteSent(id: string) {
  const entries = duelEntries();
  if (!entries.some((duel) => duel.id === id && duel.draft)) return;
  store(entries.map((duel) => (duel.id === id ? { ...duel, draft: undefined } : duel)));
}

/** What a duel's row says about it. */
export function duelLabel(duel: DuelEntry): string {
  if (duel.status === "your-move") return "Your move";
  if (duel.status === "their-move") return `Waiting on ${duel.names[1 - duel.mySeat]}`;
  if (duel.status === "invited") return duel.draft ? "Invite ready" : "Invite sent";
  return duel.winner === duel.mySeat ? "You won" : "Finished";
}

/** Take a duel off this device's list (a retired First Printing postcard or invite, app/play/retired-match.ts). */
export function removeDuel(id: string) {
  store(duelEntries().filter((duel) => duel.id !== id));
}

const EMPTY: DuelEntry[] = [];
export function useDuelEntries() {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, duelEntries, () => EMPTY);
}
