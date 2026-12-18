// Per-device record kept by the website pages (never by the game engine): Dojo Binder saves, Certified
// Reader stamps and recent searches. One place for the storage keys so Settings can show the record.
import { saveKey } from "../platform/save-manifest.ts";
import { defineRecord } from "../platform/save-record.ts";
export const PERSONAL_STORAGE_KEYS = {
  binder: saveKey("dojo-binder-v1"),
  rulesCertified: saveKey("paper-fu-rules-certified-v1"),
  recentSearches: saveKey("paper-fu-recent-searches-v1"),
} as const;

/** A stored list of ids (the strings in it; anything else is dropped). */
const listRecord = (key: string) => defineRecord<string[]>({ label: "personal record",
  key,
  version: 1,
  parse: (value) => Array.isArray(value) ? value.filter((entry): entry is string => typeof entry === "string") : [],
  empty: () => [],
});

export function readStoredList(key: string): string[] {
  if (typeof window === "undefined") return [];
  return listRecord(key).read();
}

/** Blocked storage: the list lasts this visit. */
export function writeStoredList(key: string, values: Iterable<string>) {
  listRecord(key).write([...values]);
}

export function readBinderCards() {
  return new Set(readStoredList(PERSONAL_STORAGE_KEYS.binder).map((id) => id.startsWith("SP:") ? id : `SP:${id}`));
}

export function readPersonalRecord() {
  return {
    binderCards: readBinderCards().size,
    certifiedChapters: readStoredList(PERSONAL_STORAGE_KEYS.rulesCertified).length,
    recentSearches: readStoredList(PERSONAL_STORAGE_KEYS.recentSearches).length,
  };
}
