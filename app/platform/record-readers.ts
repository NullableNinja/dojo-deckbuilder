// How each hand-written saved record tells text this build can read, by shape alone, in one table that loads with the
// save adapter. Its writers guard their writes with it (app/platform/unreadable-saves.ts writeDeclared), and a cloud
// merge or a loaded save file checks it before replacing a record, even when that record's own module has not loaded
// this visit (Story Mode and the Ladder load lazily, after the startup merge). A module that loads later may register a
// fuller reader (registerReadable: the Story save's runs must replay), which then takes over.
//
// Shapes only: no engine, no rules, so the table costs the shell nothing. The version numbers it names are pinned to
// their owners by tests (tests/platform/unreadable-merge-readers.test.mjs).
import { softFailure } from "./soft-failure.ts";

/** How one record is named to the player and told readable. */
export type RecordReader = { label: string; readable: (text: string) => boolean };

/** The stored text as a value, or undefined when it is not JSON. */
function parsed(text: string): unknown {
  try { return JSON.parse(text) as unknown; } catch (error) { softFailure("record-readers-json", error); return undefined; }
}
const asPlainObject = (value: unknown) => (value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null);

/** `readable` for a list record: the stored text is a JSON array. */
export const isJsonList = (text: string) => Array.isArray(parsed(text));
/** `readable` for a plain-object record: the stored text is a JSON object (not an array). */
export const isJsonObject = (text: string) => asPlainObject(parsed(text)) !== null;

/** The Story Mode save version this build writes (engine/story/saga.mjs SAGA_VERSION). */
export const STORY_SAGA_VERSION = 2;
/** The newest Workshop record version this build reads (app/forge/workshop.ts REPRINTED). */
export const WORKSHOP_VERSION = 2;

/** The mat's save slot holds a mat save: format 1 or 2, with a setup. Whether it replays needs the engine (app/mat/resumable-save.ts). */
export function isMatSave(text: string): boolean {
  const saved = asPlainObject(parsed(text));
  return (saved?.format === 1 || saved?.format === 2) && asPlainObject(saved.setup) !== null;
}

/**
 * The Ladder record: a plain object (or null) whose run, if any, is this build's run version. A version 1 run on an
 * older floor plan reads too: it is retired by design, its bests kept (engine/ladder/career-record.mjs).
 */
export function ladderReadable(text: string): boolean {
  const value = parsed(text);
  if (value === null) return true;
  const saved = asPlainObject(value);
  const run = saved?.run as { version?: unknown } | null | undefined;
  return saved !== null && (run === null || run === undefined || run.version === 1);
}

/** The Workshop record: a plain object of this build's version or older. */
export function workshopReadable(text: string): boolean {
  const stored = asPlainObject(parsed(text));
  return stored !== null && !(typeof stored.v === "number" && stored.v > WORKSHOP_VERSION);
}

/** The Lost & Found record: version 1 with a whole-number salt. */
export function lostAndFoundReadable(text: string): boolean {
  const stored = asPlainObject(parsed(text));
  return stored?.version === 1 && Number.isInteger(stored.salt);
}

/** The finished-bout card: it carries a mat save of format 1 or 2. */
export function finishedAwayReadable(text: string): boolean {
  const saved = asPlainObject(asPlainObject(parsed(text))?.saved);
  return saved?.format === 1 || saved?.format === 2;
}

/** The Story Mode save by shape: this build's version. Its runs are checked by the fuller reader story-store.ts registers. */
const sagaShapeReadable = (text: string) => asPlainObject(parsed(text))?.version === STORY_SAGA_VERSION;

/** Every hand-written record, by record name (app/platform/save-manifest.ts). */
const READERS: Record<string, RecordReader> = {
  "paper-fu-cases-v1": { label: "Case Files record", readable: isJsonObject },
  "paper-fu-forge-workshop-v1": { label: "Workshop record", readable: workshopReadable },
  "paper-fu-story-saga-v1": { label: "Story Mode save", readable: sagaShapeReadable },
  "paper-fu-story-archive-v1": { label: "Story archive", readable: isJsonObject },
  "paper-fu-field-test-v1": { label: "Corporate Ladder record", readable: ladderReadable },
  "ddb-saved-teams": { label: "saved teams list", readable: isJsonList },
  "paper-fu-postcards-v1": { label: "postcard duel list", readable: isJsonList },
  "paper-fu-banter-v1": { label: "banter record", readable: isJsonObject },
  "paper-fu-lost-and-found-v1": { label: "Lost & Found record", readable: lostAndFoundReadable },
  "filed-matches-v1": { label: "filed-matches list", readable: isJsonList },
  "finished-bouts-v1": { label: "list of recent bout results", readable: isJsonList },
  "paper-fu-redos-v1": { label: "redo list", readable: isJsonList },
  "auto-finished-v1": { label: "finished-bout card", readable: finishedAwayReadable },
  "ddb-engine-duel": { label: "match", readable: isMatSave },
};

/** The reader this table declares for a record name, or null. */
export const declaredReader = (name: string): RecordReader | null => READERS[name] ?? null;

/** Records with no reader of their own: text that is not JSON is unreadable, whatever the record (`label` is generic). */
export const fallbackReader: RecordReader = { label: "record", readable: (text) => parsed(text) !== undefined };
