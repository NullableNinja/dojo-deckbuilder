// Records arriving from somewhere else (a cloud merge, a loaded save file or transfer code) are text anyone can edit,
// so each one is checked before it is trusted, in two steps that both entry points share:
//   1. the envelope (isBundle, isCloudSave): every record is text within RECORD_MAX_CHARS (isRecordText, below);
//   2. the record itself: its own reader, the one it declared once with registerReadable (every defineRecord record,
//      the career, the Story Mode save, the Corporate Ladder run), must read its text.
// A record its reader can't read is set aside through the kept-aside path (app/platform/unreadable-saves.ts): its text
// goes to that record's stash, the player sees the usual "Kept aside" note, and the device's own copy stays. The rest
// of the save goes on exactly as before, so a save whose records all read is merged and loaded byte for byte as it was.
// A record whose module has not loaded yet has no reader here: it gets the envelope check, and its own reader keeps it
// aside on its first read and write (writeGuarded), as it would any unreadable text. Never branches on a record's name.
import { RECORD_MAX_CHARS } from "./record-limits.ts";
import { saveKey } from "./save-manifest.ts";
import { saveStorage, type StorageBackend } from "./save-store.ts";
import { isEmptyText, keepAside, readerFor } from "./unreadable-saves.ts";

/** One record's text as a save may carry it: a string, no longer than one record may hold. */
export const isRecordText = (value: unknown): value is string => typeof value === "string" && value.length <= RECORD_MAX_CHARS;

/**
 * The names of the records whose own reader can't read the text they carry. Text that holds no progress ("", "{}",
 * "null") is never unreadable, as for a write over it. Has no side effects, so the load preview can ask too.
 */
export function unreadableRecords(records: Record<string, string>): string[] {
  return Object.entries(records).filter(([name, text]) => {
    const reader = readerFor(saveKey(name));
    return reader !== undefined && !isEmptyText(text) && !reader.readable(text);
  }).map(([name]) => name);
}

/** `records` without the named ones. */
export function withoutRecords<T>(records: Record<string, T>, names: readonly string[]): Record<string, T> {
  if (!names.length) return records;
  return Object.fromEntries(Object.entries(records).filter(([name]) => !names.includes(name)));
}

type StashStore = Pick<StorageBackend, "getItem" | "setItem"> & Partial<Pick<StorageBackend, "removeItem" | "key" | "length">>;

/** Keep the arriving text of each named record aside and tell the player; the copy on this device is not touched. */
export function keepArrivalsAside(records: Record<string, string>, names: readonly string[], store: StashStore | null = saveStorage) {
  for (const name of names) {
    const reader = readerFor(saveKey(name));
    if (reader) keepAside(saveKey(name), records[name], reader.label, store, "kept-here");
  }
}
