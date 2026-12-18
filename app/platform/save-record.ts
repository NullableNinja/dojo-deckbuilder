// One storage door for a single saved record (docs/cleanup/clean-code-plan.md §3.3 P3-C).
//
// A module describes its record once — the key, how to read the stored value, what an empty record is, and how older
// shapes become the current one — and gets back `read()` / `write()` / `update()` / `clear()`. The parsing, the
// try/catch for blocked or full storage and the JSON round trip live here, not in every module.
//
// Same keys, same bytes: `write` stores `JSON.stringify(value)` (or the record's own `serialize`), exactly what the
// hand-written stores did, so no save changes shape by moving onto this helper. Records go through `saveStorage`, so
// they keep their change times and change notices.
import { saveStorage, type StorageBackend } from "./save-store.ts";
import { registerReadable, writeGuarded } from "./unreadable-saves.ts";

/** The part of a store a record needs. `saveStorage` by default; tests pass an in-memory map. */
export type RecordStore = Pick<StorageBackend, "getItem" | "setItem" | "removeItem">;
type ReadStore = Pick<StorageBackend, "getItem">;
type WriteStore = Pick<StorageBackend, "setItem"> & Partial<Pick<StorageBackend, "getItem">>;

type RecordSpec<T> = {
  /** The full storage key (`saveKey(name)`). Never renamed: map an old name at the save boundary instead. */
  key: string;
  /** The shape version this module writes. Passed to `migrate` with the stored value. */
  version: number;
  /** The stored value (already JSON-parsed and migrated) as the current shape, or null when it is unusable. */
  parse: (value: unknown) => T | null;
  /** The record when nothing usable is stored (missing, unreadable, blocked). A fresh value on every call. */
  empty: () => T;
  /** Turn an older stored shape into one `parse` accepts. The identity when omitted. */
  migrate?: (value: unknown, version: number) => unknown;
  /** The text written. `JSON.stringify` when omitted. */
  serialize?: (value: T) => string;
  /** The stored text as a value before `migrate`/`parse`. `JSON.parse` when omitted. */
  deserialize?: (text: string) => unknown;
  /** What the record is, as a plain noun ("Pass-and-Play friendly": "A saved Pass-and-Play friendly couldn't be read"), for the kept-aside notice. */
  label: string;
  /**
   * Whether this build can read a stored text, when `parse` would read it as an empty record rather than null (an
   * unknown or newer version migrated to empty). Unreadable text is kept aside before a write (unreadable-saves.ts).
   */
  readable?: (text: string) => boolean;
  /** A read-only view of a record another module writes and declares the reader for: this one registers none. */
  view?: boolean;
};

export type SaveRecord<T> = {
  readonly key: string;
  readonly version: number;
  /** The stored record, or `empty()` when it is missing, unreadable or storage is blocked. Never throws. */
  read(store?: ReadStore | null): T;
  /** The stored record, or null when nothing usable is stored (callers that tell "never saved" from "empty"). */
  peek(store?: ReadStore | null): T | null;
  /** Store the record. False when storage is blocked or full (the value then lasts only this visit). Never throws. */
  write(value: T, store?: WriteStore | null): boolean;
  /** Read, change and write back. Returns the new value, whether or not it could be stored. */
  update(change: (current: T) => T, store?: RecordStore | null): T;
  /** Remove the record. False when storage is blocked. Never throws. */
  clear(store?: Pick<StorageBackend, "removeItem"> | null): boolean;
  /** The stored text unchanged (or null). */
  raw(store?: ReadStore | null): string | null;
  /** The record parsed from a text (a stored value, a save file) — the same steps `read` uses. */
  fromText(text: string | null): T | null;
};

/** A plain write for a store that can't be read back (it has no stored text to check). */
function tryStore(store: WriteStore, key: string, text: string) {
  try { store.setItem(key, text); return true; } catch { return false; /* storage blocked or full */ }
}

export function defineRecord<T>(spec: RecordSpec<T>): SaveRecord<T> {
  const { key, version, parse, empty } = spec;
  const migrate = spec.migrate ?? ((value: unknown) => value);
  const serialize = spec.serialize ?? ((value: T) => JSON.stringify(value));
  const deserialize = spec.deserialize ?? ((text: string) => JSON.parse(text) as unknown);

  const raw = (store: ReadStore | null = saveStorage) => {
    try { return store?.getItem(key) ?? null; } catch { return null; /* storage blocked: nothing stored */ }
  };
  const fromText = (text: string | null): T | null => {
    if (text === null) return null;
    try { return parse(migrate(deserialize(text), version)); } catch { return null; /* unreadable: treated as missing */ }
  };
  // The last text this record read cleanly or wrote: a write over it needs no unreadable check.
  let known: string | null = null;
  // Saved progress this build can't read is kept aside before it is written over (app/platform/unreadable-saves.ts).
  // A record from a newer build (a higher `version` than this module writes) is never read as this build's empty.
  const notNewer = (text: string) => { const stored = asObject(deserialize(text)); return !(typeof stored?.version === "number" && stored.version > version); };
  const readsAsItself = (text: string) => notNewer(text) && (spec.readable?.(text) ?? true);
  const readable = (text: string) => fromText(text) !== null && readsAsItself(text);
  const peek = (store?: ReadStore | null) => {
    const text = raw(store);
    const value = fromText(text);
    // Only text this build reads as itself is known; one read as empty is still checked before it is written over.
    if (value !== null && readsAsItself(text!)) known = text;
    return value;
  };
  const read = (store?: ReadStore | null) => peek(store) ?? empty();
  if (!spec.view) registerReadable(key, spec.label, readable);
  const write = (value: T, store: WriteStore | null = saveStorage) => {
    if (!store) return false;
    const text = serialize(value);
    const stored = store.getItem ? writeGuarded(store as Pick<StorageBackend, "getItem" | "setItem" | "removeItem">, key, text, spec.label, readable, known) : tryStore(store, key, text);
    if (stored) known = text;
    return stored;
  };
  const update = (change: (current: T) => T, store: RecordStore | null = saveStorage) => {
    const next = change(read(store));
    write(next, store);
    return next;
  };
  const clear = (store: Pick<StorageBackend, "removeItem"> | null = saveStorage) => {
    if (!store) return false;
    try { store.removeItem(key); return true; } catch { return false; /* storage blocked */ }
  };
  return { key, version, read, peek, write, update, clear, raw, fromText };
}

/** `parse` helper: a plain object (not null, not an array), else null. */
export const asObject = (value: unknown): Record<string, unknown> | null =>
  value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
