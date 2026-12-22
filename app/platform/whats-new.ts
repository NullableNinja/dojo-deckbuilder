// What's new: the day's changes in plain words, read from content/whats-new.json (newest first), and whether this
// save has seen the newest one. The Field Agent card shows a dot on its What's new row until the sheet is opened;
// the mark is a progress record, so it moves with the account slot and every save keeps its own
// (docs/decisions/whats-new/README.md). Framework-free: tests point the record at a memory store.
import file from "../../content/whats-new.json" with { type: "json" };
import { saveKey } from "./save-manifest.ts";
import { defineRecord, type RecordStore } from "./save-record.ts";

export type WhatsNewEntry = { date: string; title: string; body: string; tryIt?: string };

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const ROUTE_HASH = /^#[a-z0-9][a-z0-9/-]*$/;
const FIELDS = new Set(["date", "title", "body", "tryIt"]);

/** How many sentences a body holds: each ends in . ! or ? followed by a space or the end. */
export const sentenceCount = (text: string) => text.trim().split(/(?<=[.!?])\s+/).filter(Boolean).length;

/** What is wrong with one entry, in words; empty when it is fine. */
function entryProblems(entry: unknown, index: number): string[] {
  const at = `entry ${index + 1}`;
  if (!entry || typeof entry !== "object" || Array.isArray(entry)) return [`${at} is not an object`];
  const record = entry as Record<string, unknown>;
  const problems = Object.keys(record).filter((key) => !FIELDS.has(key)).map((key) => `${at} has an unknown field "${key}"`);
  if (typeof record.date !== "string" || !DATE.test(record.date) || Number.isNaN(Date.parse(record.date))) problems.push(`${at} needs a date as YYYY-MM-DD`);
  if (typeof record.title !== "string" || !record.title.trim()) problems.push(`${at} needs a title`);
  if (typeof record.body !== "string" || !record.body.trim()) problems.push(`${at} needs a body`);
  else if (sentenceCount(record.body) > 3) problems.push(`${at}'s body is more than 3 sentences`);
  if (record.tryIt !== undefined && (typeof record.tryIt !== "string" || !ROUTE_HASH.test(record.tryIt))) problems.push(`${at}'s tryIt must be a route hash like #cards`);
  return problems;
}

/** Every problem in a whats-new file: a list of entries, each valid, newest first. */
export function whatsNewProblems(raw: unknown): string[] {
  const entries = (raw as { entries?: unknown } | null)?.entries;
  if (!Array.isArray(entries) || !entries.length) return ["the file needs a non-empty entries list"];
  const problems = entries.flatMap(entryProblems);
  entries.forEach((entry, index) => {
    const previous = entries[index - 1] as { date?: unknown } | undefined;
    const date = (entry as { date?: unknown } | null)?.date;
    if (previous && typeof previous.date === "string" && typeof date === "string" && date > previous.date) problems.push(`entry ${index + 1} is newer than the one above it (newest first)`);
  });
  return problems;
}

export const WHATS_NEW: readonly WhatsNewEntry[] = file.entries;

/** An entry's identity: its date and title, so a second change filed the same day still counts as new. */
export const entryKey = (entry: WhatsNewEntry) => `${entry.date}|${entry.title}`;

/** The newest entry this save has seen, by its key (null: none yet). */
export const whatsNewSeenRecord = defineRecord<string | null>({ label: "What's new mark", key: saveKey("paper-fu-whats-new-seen-v1"), version: 1, parse: (value) => (typeof value === "string" ? value : null), empty: () => null });

/** True while the newest entry is one this save has not opened the sheet on. */
export function whatsNewUnseen(entries: readonly WhatsNewEntry[] = WHATS_NEW, store?: RecordStore) {
  const newest = entries[0];
  return Boolean(newest) && whatsNewSeenRecord.read(store) !== entryKey(newest);
}

/** The sheet opened: everything up to the newest entry is seen. */
export function markWhatsNewSeen(entries: readonly WhatsNewEntry[] = WHATS_NEW, store?: RecordStore) {
  const newest = entries[0];
  if (newest) whatsNewSeenRecord.write(entryKey(newest), store);
}

/** A day as the sheet says it: "Tuesday 22 December" style, in the reader's locale, read at noon UTC so no zone moves it. */
export const entryDay = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
