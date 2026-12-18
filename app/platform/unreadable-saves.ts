// Saved progress this build can't read is never written over without a trace. Before a store replaces a record whose
// stored text it can't read (damaged, cut short, or written by a newer build), the old text is kept aside here, one
// copy per record, and the player is told once (app/platform/unreadable-notice.tsx). A later build that can read it
// again, or support, can still recover it. Framework-free, so stores and tests use it without React.
import { saveKey } from "./save-manifest.ts";
import { saveStorage, type StorageBackend } from "./save-store.ts";
import { softFailure } from "./soft-failure.ts";

/** Where the kept texts live: one internal record (never synced or exported), keyed by the record's storage key. */
export const UNREADABLE_KEY = saveKey("paper-fu-unreadable-v1");

type Store = Pick<StorageBackend, "getItem" | "setItem">;
/** What was kept aside: the record's key, the words the notice uses for it, and when. */
export type KeptAside = { key: string; label: string; at: string };

const fresh: KeptAside[] = [];
const listeners = new Set<() => void>();

function readKept(store: Store): Record<string, { text: string; label: string; at: string }> {
  try { return JSON.parse(store.getItem(UNREADABLE_KEY) ?? "{}") ?? {}; } catch (error) { softFailure("unreadable-saves-read", error); return {}; }
}

/**
 * Keep `text` (the stored text of `key` this build can't read) before it is written over. `label` names it for the
 * player ("your Story Mode save"). The newest unreadable copy per record is kept. Returns whether it was stored.
 */
export function keepAside(key: string, text: string, label: string, store: Store | null = saveStorage, now = new Date()): boolean {
  if (!store) return false;
  const kept = readKept(store);
  if (kept[key]?.text === text) return true;
  const at = now.toISOString();
  try {
    store.setItem(UNREADABLE_KEY, JSON.stringify({ ...kept, [key]: { text, label, at } }));
  } catch (error) {
    softFailure("unreadable-saves-write", error);
    return false;
  }
  fresh.push({ key, label, at });
  listeners.forEach((listener) => listener());
  return true;
}

/** Everything kept aside in this visit that the player has not been told about yet, oldest first. */
export const keptThisVisit = (): KeptAside[] => [...fresh];

/** The player has seen the notice: forget this visit's list (the kept texts stay stored). */
export function acknowledgeKept() { fresh.length = 0; listeners.forEach((listener) => listener()); }

/** Hear about each newly kept record. Returns the unsubscribe function. */
export function onKeptAside(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }

/** Stored texts that hold no progress, so there is nothing to keep. */
const EMPTY_TEXTS = new Set(["", "null", "{}", "[]", "\"\""]);

/**
 * Guard a write: when the stored text of `key` is present and `readable(text)` says this build can't read it, keep it
 * aside first. `known` is the last text this store read or wrote itself, which needs no check.
 */
export function guardUnreadable(store: Store | null, key: string, label: string, readable: (text: string) => boolean, known?: string | null) {
  if (!store) return;
  let stored: string | null = null;
  try { stored = store.getItem(key); } catch (error) { softFailure("unreadable-saves-guard", error); return; }
  if (stored === null || stored === known || EMPTY_TEXTS.has(stored.trim()) || readable(stored)) return;
  keepAside(key, stored, label, store);
}

/** `readable` for a list record: the stored text is a JSON array. */
export function isJsonList(text: string): boolean {
  try { return Array.isArray(JSON.parse(text)); } catch (error) { softFailure("unreadable-saves-list", error); return false; }
}

/** Keep the stored text of `key` aside as it is now (a store about to replace readable text it can't use). */
export function keepStoredAside(key: string, label: string, store: Store | null = saveStorage) {
  let stored: string | null = null;
  try { stored = store?.getItem(key) ?? null; } catch (error) { softFailure("unreadable-saves-keep", error); }
  if (stored && !EMPTY_TEXTS.has(stored.trim())) keepAside(key, stored, label, store);
}
