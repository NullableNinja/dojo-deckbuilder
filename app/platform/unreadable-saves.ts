// Saved progress this build can't read is never written over without a trace. Before a store replaces a record whose
// stored text it can't read (cut short, or written by a newer build), the old text is kept aside in that record's own
// stash, `paper-fu-unreadable-v1.<record>`: the latest unreadable text only, on this device only (never synced, never
// in a save file, code, bundle or account stash), within a size cap for one record and for the whole stash family. A
// stash that would stop the real write is undone. Progress records tell the player once per record and text per visit
// (again when the outcome changes) in the words below, and a notice not yet dismissed survives a reload of the tab;
// settings and the device's own chores are kept quietly. Not a migration: nothing reads a kept copy back. The same
// notice also tells of an arriving copy this build reads that had no room to be written (`tellNotStored`).
import { recordName, recordSpec, saveKey } from "./save-manifest.ts";
import { onBeforeReplace, saveStorage, visitStorage, type StorageBackend } from "./save-store.ts";
import { softFailure } from "./soft-failure.ts";
import { RECORD_MAX_CHARS } from "./record-limits.ts";

/** The stash family: one internal record per kept record, named after it. */
export const UNREADABLE_PREFIX = "paper-fu-unreadable-v1.";
/** The most text every stash together may hold, in characters: well inside a browser's storage for the whole site. */
export const STASH_FAMILY_MAX_CHARS = 1_000_000;
/** The stash that holds `key`'s latest unreadable text. */
export const stashKeyFor = (key: string) => saveKey(`${UNREADABLE_PREFIX}${recordName(key) ?? key}`);

type Store = Pick<StorageBackend, "getItem" | "setItem"> & Partial<Pick<StorageBackend, "removeItem" | "key" | "length">>;
/** How keeping went: kept, too large for one record, or no room left in the stash family. `not-stored`: nothing was
 *  unreadable, but an arriving copy this build reads had no room to be written here (a cloud merge tries it again). */
const KEPT_RESULTS = ["kept", "too-large", "no-room", "not-stored"] as const;
export type KeptResult = typeof KEPT_RESULTS[number];
/** What the record does next: starts fresh, was restored from its own backup (the career), was replaced by a copy
 *  arriving from a save file or the cloud, or keeps this device's copy while the arriving one is kept aside (`kept-here`). */
const KEPT_OUTCOMES = ["fresh", "restored", "replaced", "kept-here"] as const;
export type KeptOutcome = typeof KEPT_OUTCOMES[number];
/** What the notice tells the player about one record. */
export type KeptAside = { key: string; label: string; result: KeptResult; outcome: KeptOutcome };

/** What the notice says happens next, for each outcome. */
const NEXT_WORDS: Record<KeptOutcome, string> = {
  fresh: "This version starts it fresh.",
  restored: "Your last good copy was restored.",
  replaced: "Your other saved copy took its place.",
  "kept-here": "The copy on this device stays as it was.",
};
/** The notice's words, in one place: its heading ("Kept aside"), and "A saved Story Mode save couldn't be read; it's been kept aside." */
export function keptAsideWords(entry: KeptAside): { heading: string; title: string; message: string } {
  const heading = entry.result === "not-stored" ? "Not saved on this device" : "Kept aside";
  return { heading, ...noticeBody(entry) };
}

/** The notice's title and message for one record. */
function noticeBody({ label, result, outcome }: KeptAside): { title: string; message: string } {
  const next = NEXT_WORDS[outcome];
  if (result === "not-stored") return { title: `An arriving copy of your ${label} couldn't be saved on this device`, message: `There was no room left on this device to save it. ${next} The next sync tries again.` };
  const unread = outcome === "kept-here" ? "The copy that couldn't be read" : "The old copy";
  if (result === "kept") return { title: `A saved ${label} couldn't be read; it's been kept aside`, message: `${next} ${unread} stays on this device.` };
  const why = result === "too-large" ? "It was too large to keep aside on this device." : "There was no room left on this device to keep it aside.";
  return { title: `A saved ${label} couldn't be read`, message: `${why} ${next}` };
}

/** Stored texts that hold no progress, so there is nothing to keep (and a slot holding one is empty). */
export const isEmptyText = (text: string | null | undefined) => !text || ["", "null", "{}", "[]", "\"\""].includes(text.trim());

// The notices not yet dismissed are also kept in this tab's visit storage, so a reload (a loaded save reloads the page,
// and so does an account switch after a sync) never drops one the player has not seen. Read back once as the module loads.
const CARRIED_KEY = saveKey("paper-fu-kept-aside-v1");
const isKeptAside = (value: unknown): value is KeptAside => {
  const entry = value as KeptAside | null;
  return entry !== null && typeof entry === "object" && typeof entry.key === "string" && typeof entry.label === "string"
    && (KEPT_RESULTS as readonly unknown[]).includes(entry.result) && (KEPT_OUTCOMES as readonly unknown[]).includes(entry.outcome);
};
function carriedNotices(): KeptAside[] {
  try {
    const carried: unknown = JSON.parse(visitStorage.getItem(CARRIED_KEY) ?? "[]");
    return Array.isArray(carried) ? carried.filter(isKeptAside) : [];
  } catch (error) { softFailure("unreadable-saves-carried-read", error); return []; }
}
function carryNotices(entries: KeptAside[]) {
  try {
    if (entries.length) visitStorage.setItem(CARRIED_KEY, JSON.stringify(entries));
    else visitStorage.removeItem(CARRIED_KEY);
  } catch (error) { softFailure("unreadable-saves-carried-write", error); }
}

let fresh: KeptAside[] = carriedNotices();
const told = new Map<string, string>();
const listeners = new Set<() => void>();
const notify = () => { carryNotices(fresh); listeners.forEach((listener) => listener()); };
/** A short fingerprint of a text, so a different unreadable text is told as news and the same one is not. */
function fingerprint(text: string) {
  let hash = 5381;
  for (let index = 0; index < text.length; index += 1) hash = (hash * 33 + text.charCodeAt(index)) >>> 0;
  return `${text.length}:${hash.toString(36)}`;
}
/** Tell the player about `entry` (once per record and text per visit, again when the result changes); settings and device chores stay quiet. */
function announce(entry: KeptAside, text: string) {
  const spec = recordSpec(recordName(entry.key) ?? "");
  // A setting, or a device record that isn't the player's (a layout, a reminder day), is kept without a word.
  if (spec?.policy === "setting" || (spec?.policy === "device" && !spec.player)) { softFailure("unreadable-saves-quiet", new Error(`${entry.key}: ${entry.result}`)); return; }
  const said = `${entry.result}/${entry.outcome}/${fingerprint(text)}`;
  if (told.get(entry.key) === said) return;
  told.set(entry.key, said);
  fresh = [...fresh.filter((shown) => shown.key !== entry.key), entry];
  notify();
}

/** Characters every other stash holds now (0 when the store can't be listed). */
function familyChars(store: Store, except: string): number {
  if (typeof store.length !== "number" || !store.key) return 0;
  const prefix = saveKey(UNREADABLE_PREFIX);
  let total = 0;
  for (let index = 0; index < store.length; index += 1) {
    const key = store.key(index);
    if (key && key.startsWith(prefix) && key !== except) total += store.getItem(key)?.length ?? 0;
  }
  return total;
}

/** A stash write that can be undone: its key and what it held before (null when it held nothing). */
export type StashWrite = { stash: string; before: string | null } | null;

/**
 * Keep `text` (the stored text of `key` this build can't read) in `key`'s stash before it is written over, replacing any
 * older stash. `label` names the record for the player. Too large a text, or one the stash family has no room for, is
 * not kept (and a stale stash of this record is cleared), and the notice says so. Returns the stash write, to undo it
 * if the real write then fails.
 */
export function keepAside(key: string, text: string, label: string, store: Store | null = saveStorage, outcome: KeptOutcome = "fresh"): StashWrite {
  if (!store || isEmptyText(text)) return null;
  const stash = stashKeyFor(key);
  const before = store.getItem(stash);
  let result: KeptResult = text.length > RECORD_MAX_CHARS ? "too-large" : familyChars(store, stash) + text.length > STASH_FAMILY_MAX_CHARS ? "no-room" : "kept";
  if (result === "kept") {
    try { store.setItem(stash, text); } catch (error) { softFailure("unreadable-saves-keep", error); result = "no-room"; }
  }
  if (result !== "kept" && before !== null) {
    try { store.removeItem?.(stash); } catch (error) { softFailure("unreadable-saves-clear", error); }
  }
  announce({ key, label, result, outcome }, text);
  return result === "kept" ? { stash, before } : null;
}

/**
 * Tell the player that `text`, an arriving copy of `key` this build can read, could not be written here (storage full):
 * the same notice and rules as a record kept aside, with this device's copy left as it was.
 */
export function tellNotStored(key: string, text: string, label: string) { announce({ key, label, result: "not-stored", outcome: "kept-here" }, text); }

/** Undo a stash write whose real write then failed (the original record is still in place). */
export function undoKeep(write: StashWrite, store: Store | null = saveStorage) {
  if (!write || !store) return;
  try {
    if (write.before === null) store.removeItem?.(write.stash);
    else store.setItem(write.stash, write.before);
  } catch (error) { softFailure("unreadable-saves-undo", error); }
}

/**
 * Guard a write: when the stored text of `key` is present and `readable(text)` says this build can't read it, keep it
 * aside first. `known` is the last text this store read or wrote itself, which needs no check. Returns the stash write.
 */
export function guardUnreadable(store: Store | null, key: string, label: string, readable: (text: string) => boolean, known?: string | null, outcome: KeptOutcome = "fresh"): StashWrite {
  if (!store) return null;
  let stored: string | null = null;
  try { stored = store.getItem(key); } catch (error) { softFailure("unreadable-saves-guard", error); return null; }
  if (stored === null || stored === known || isEmptyText(stored) || readable(stored)) return null;
  return keepAside(key, stored, label, store, outcome);
}

/**
 * The one guarded write: keep an unreadable stored text aside, write `text`, and undo the stash when the write fails (a
 * full store must never lose its real write to a stash). Returns whether `text` was stored.
 */
export function writeGuarded(store: Store | null, key: string, text: string, label: string, readable: (text: string) => boolean, known?: string | null, outcome: KeptOutcome = "fresh"): boolean {
  if (!store) return false;
  const stashed = guardUnreadable(store, key, label, readable, known, outcome);
  try { store.setItem(key, text); return true; } catch (error) {
    undoKeep(stashed, store);
    softFailure("unreadable-saves-write", error);
    return false;
  }
}

/** Every record kept aside (or not keepable) this visit that the player has not dismissed yet, oldest first. */
export const keptThisVisit = (): KeptAside[] => fresh;
/** The player dismissed `key`'s notice: it stays quiet until its result changes. */
export function dismissKept(key: string) { fresh = fresh.filter((entry) => entry.key !== key); notify(); }
/** Forget this visit's notices entirely (tests). */
export function resetKeptNotices() { told.clear(); fresh = []; notify(); }
/** Hear about each change to the list. Returns the unsubscribe function. */
export function onKeptAside(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }

/** `readable` for a list record: the stored text is a JSON array. */
export function isJsonList(text: string): boolean {
  try { return Array.isArray(JSON.parse(text)); } catch (error) { softFailure("unreadable-saves-list", error); return false; }
}

/** `readable` for a plain-object record: the stored text is a JSON object (not an array). */
export function isJsonObject(text: string): boolean {
  try { const value = JSON.parse(text); return Boolean(value) && typeof value === "object" && !Array.isArray(value); } catch (error) { softFailure("unreadable-saves-object", error); return false; }
}

/** How each record that declared it (registerReadable) tells text this build can read, for writes that bypass the record. */
const readers = new Map<string, { label: string; readable: (text: string) => boolean }>();
/** Declare how `key` is read, so a cloud merge or a loaded save replacing it keeps unreadable text aside first. */
export function registerReadable(key: string, label: string, readable: (text: string) => boolean) { readers.set(key, { label, readable }); }
/** How `key` is read, when its record has declared it (app/platform/record-screen.ts checks arriving records with it). */
export const readerFor = (key: string) => readers.get(key);
/** Before a cloud merge or a loaded save replaces `key`: keep its stored text aside when its record can't read it. */
export function keepAsideBeforeReplace(store: Store | null, key: string) {
  const reader = readers.get(key);
  if (reader) guardUnreadable(store, key, reader.label, reader.readable, null, "replaced");
}
onBeforeReplace(keepAsideBeforeReplace);

/**
 * Keep the stored text of `key` aside as it is now: for a store about to replace text that parses but no longer plays
 * (a Story chapter log that no longer replays), which a readability check can't see.
 */
export function keepStoredAside(key: string, label: string, store: Store | null = saveStorage) {
  let stored: string | null = null;
  try { stored = store?.getItem(key) ?? null; } catch (error) { softFailure("unreadable-saves-keep", error); }
  if (stored) keepAside(key, stored, label, store);
}
