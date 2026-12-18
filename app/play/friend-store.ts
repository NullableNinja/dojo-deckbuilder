// Postcard duels on this device: the latest postcard of each, whose move it is, and how it ended.
import { useSyncExternalStore } from "react";
import { saveStorage, tryWrite } from "../platform/save-store.ts";
import { guardUnreadable, isJsonList } from "../platform/unreadable-saves.ts";
import { watchRecord } from "../result/watched-record.ts";

import { saveKey } from "../platform/save-manifest.ts";
type DuelStatus = "your-move" | "their-move" | "finished" | "invited";
type HandoffStep = { at: string; status: DuelStatus; moves?: number; shared?: true };
type DuelEntry = { id: string; names: [string, string]; fighters: [string, string]; mySeat: number; code: string; status: DuelStatus; winner: number | null; updatedAt: string; draft?: true; moves?: number; shared?: true; history?: HandoffStep[] };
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
  guardUnreadable(saveStorage, KEY, "your postcard duels", isJsonList);
  tryWrite(saveStorage, KEY, JSON.stringify(cached)); // storage blocked: kept for this visit
  for (const listener of listeners) listener();
}

// A record from before `shared` existed: a non-draft invite had already been sent, so it counts as shared.
function handoffStep(entry: DuelEntry): HandoffStep {
  return { at: entry.updatedAt, status: entry.status, moves: entry.moves, shared: entry.shared ?? (entry.status === "invited" && !entry.draft ? true : undefined) };
}

export function duelHandoffs(entry: DuelEntry): HandoffStep[] {
  return entry.history?.length ? entry.history : [handoffStep(entry)];
}

export function fileDuel(entry: DuelEntry) {
  const entries = duelEntries();
  const previous = entries.find((duel) => duel.id === entry.id);
  // Opening a postcard files it again; an unchanged one adds no hand-off step and keeps its place on the list.
  if (previous?.code === entry.code && previous.status === entry.status && previous.draft === entry.draft) return;
  const history = [...(previous ? duelHandoffs(previous) : []), handoffStep(entry)].slice(-8);
  store([{ ...entry, history }, ...entries.filter((duel) => duel.id !== entry.id)].slice(0, 20));
}

/** The invite left this device (shared or copied): the draft becomes a sent invite, in place on the list. */
export function markInviteSent(id: string) {
  const entries = duelEntries();
  if (!entries.some((duel) => duel.id === id && duel.draft)) return;
  store(entries.map((duel) => duel.id === id ? sharedEntry({ ...duel, draft: undefined }) : duel));
}

function sharedEntry(duel: DuelEntry): DuelEntry {
  const history = duelHandoffs(duel);
  return { ...duel, shared: true, history: [...history.slice(0, -1), { ...history[history.length - 1], shared: true }] };
}

/** A link is handed off only after the share sheet or clipboard succeeds. */
export function markPostcardShared(id: string, code: string) {
  const entries = duelEntries();
  if (!entries.some((duel) => duel.id === id && duel.code === code && !duel.shared)) return;
  store(entries.map((duel) => duel.id === id && duel.code === code ? sharedEntry(duel) : duel));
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

// useSyncExternalStore needs the same server snapshot each call; a fresh [] would re-render forever.
const EMPTY: DuelEntry[] = [];
export function useDuelEntries() {
  return useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, duelEntries, () => EMPTY);
}
