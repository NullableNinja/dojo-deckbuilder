// Saved progress this build can't read is never written over without a trace. Before a store replaces a record whose
// stored text it can't read (cut short, or written by a newer build), the old text is kept aside in that record's own
// stash, `paper-fu-unreadable-v1.<record>`: the latest unreadable text only, on this device only (never synced, never
// in a save file or code), and no larger than the save path allows one record. The player is told once per record per
// visit (app/platform/unreadable-notice.tsx), in the words below. Keeping a copy is not a migration: nothing reads it.
import { recordName, saveKey } from "./save-manifest.ts";
import { saveStorage, type StorageBackend } from "./save-store.ts";
import { softFailure } from "./soft-failure.ts";
import { RECORD_MAX_CHARS } from "./record-limits.ts";

/** The stash family: one internal record per kept record, named after it. */
export const UNREADABLE_PREFIX = "paper-fu-unreadable-v1.";
/** The stash that holds `key`'s latest unreadable text. */
export const stashKeyFor = (key: string) => saveKey(`${UNREADABLE_PREFIX}${recordName(key) ?? key}`);

type Store = Pick<StorageBackend, "getItem" | "setItem">;
/** What the notice tells the player: which record, in their words, and whether its text was too large to keep. */
export type KeptAside = { key: string; label: string; tooLarge: boolean };

/** The notice's words, in one place: "A saved Story Mode save couldn't be read; it's been kept aside." */
export function keptAsideWords({ label, tooLarge }: KeptAside): { title: string; message: string } {
  return tooLarge
    ? { title: `A saved ${label} couldn't be read`, message: "It was too large to keep aside on this device, so this version starts it fresh." }
    : { title: `A saved ${label} couldn't be read; it's been kept aside`, message: "This version starts it fresh. The old copy stays on this device." };
}

/** Stored texts that hold no progress, so there is nothing to keep. */
const EMPTY_TEXTS = new Set(["", "null", "{}", "[]", "\"\""]);

const told = new Set<string>();
let fresh: KeptAside[] = [];
const listeners = new Set<() => void>();
const announce = (entry: KeptAside) => {
  if (told.has(entry.key)) return;
  told.add(entry.key);
  fresh = [...fresh, entry];
  listeners.forEach((listener) => listener());
};

/**
 * Keep `text` (the stored text of `key` this build can't read) in `key`'s stash before it is written over, replacing any
 * older stash. `label` names the record for the player ("Story Mode save"). Too large a text is not kept, and the
 * notice says so. Announced once per record per visit. Returns whether the text was kept.
 */
export function keepAside(key: string, text: string, label: string, store: Store | null = saveStorage): boolean {
  if (!store || EMPTY_TEXTS.has(text.trim())) return false;
  const tooLarge = text.length > RECORD_MAX_CHARS;
  let kept = false;
  if (!tooLarge) {
    try { store.setItem(stashKeyFor(key), text); kept = true; } catch (error) { softFailure("unreadable-saves-keep", error); }
  }
  announce({ key, label, tooLarge: !kept });
  return kept;
}

/** Every record kept aside (or too large to keep) this visit that the player has not dismissed yet, oldest first. */
export const keptThisVisit = (): KeptAside[] => fresh;
/** The player dismissed `key`'s notice: it stays quiet for the rest of the visit. */
export function dismissKept(key: string) { fresh = fresh.filter((entry) => entry.key !== key); listeners.forEach((listener) => listener()); }
/** Forget this visit's notices entirely (tests). */
export function resetKeptNotices() { told.clear(); fresh = []; listeners.forEach((listener) => listener()); }
/** Hear about each change to the list. Returns the unsubscribe function. */
export function onKeptAside(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }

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

/**
 * Keep the stored text of `key` aside as it is now: for a store about to replace text that parses but no longer plays
 * (a Story chapter log that no longer replays), which a readability check can't see.
 */
export function keepStoredAside(key: string, label: string, store: Store | null = saveStorage) {
  let stored: string | null = null;
  try { stored = store?.getItem(key) ?? null; } catch (error) { softFailure("unreadable-saves-keep", error); }
  if (stored) keepAside(key, stored, label, store);
}
