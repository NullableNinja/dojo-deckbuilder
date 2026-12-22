// Where a bout reel was left (bug hunt, owner path item 4): kept on this device beat by beat, so a reload, or a phone
// that closed the app, reopens the reel at that beat with the watch so far (the speeds it ran at and the seconds it
// played), not from the bell. A reel replays a seeded tape, so the same key replays the same beats. One reel at a time,
// across modes; each mode names its reels within its own `scope` and forgets its own. Bookkeeping for this device only:
// never exported or synced, so a save opened on another device never reopens an old reel there.
import { defineRecord } from "../platform/save-record.ts";
import { saveKey } from "../platform/save-manifest.ts";
import { softFailure } from "../platform/soft-failure.ts";

/**
 * A reel's place: its key, the beat on screen, and how it had been watched up to there ([speed, beats] in order).
 * `missed`: it had already been skipped or played while the page was hidden, so it stays unwatched when it reopens.
 */
export type ReelPosition = { key: string; beat: number; speedRuns: [number, number][]; watchedSeconds: number; missed?: boolean };

const NOWHERE: ReelPosition = { key: "", beat: -1, speedRuns: [], watchedSeconds: 0 };
const isRun = (run: unknown): run is [number, number] => Array.isArray(run) && run.length === 2 && run.every((part) => Number.isFinite(part) && part >= 0);

/** The stored place; anything else is no place (never kept aside or announced: it is only bookkeeping, and goes stale). */
function positionFrom(stored: unknown): ReelPosition {
  const value = stored && typeof stored === "object" ? stored as Partial<ReelPosition> : null;
  if (!value || typeof value.key !== "string" || !Number.isInteger(value.beat) || !Array.isArray(value.speedRuns) || !value.speedRuns.every(isRun)) return { ...NOWHERE };
  const watchedSeconds = Number.isFinite(value.watchedSeconds) && value.watchedSeconds! >= 0 ? value.watchedSeconds! : 0;
  return { key: value.key, beat: value.beat!, speedRuns: value.speedRuns, watchedSeconds, ...(value.missed === true ? { missed: true } : {}) };
}

export const REEL_POSITION_KEY = saveKey("paper-fu-reel-position-v1");
const unreadableIsNothing = (text: string): unknown => {
  try { return JSON.parse(text); } catch (error) { softFailure("reel-position-unreadable", error); return null; }
};
const positionRecord = defineRecord<ReelPosition>({
  label: "Reel position", key: REEL_POSITION_KEY, version: 1, parse: positionFrom, deserialize: unreadableIsNothing, empty: () => ({ ...NOWHERE }),
});
const scoped = (scope: string, key: string) => `${scope}:${key}`;

/** Where reel `key` of `scope` was left, or null when it wasn't (a new reel starts at the bell). */
export function reelPosition(scope: string, key: string): ReelPosition | null {
  const position = positionRecord.read();
  return key && position.key === scoped(scope, key) && position.beat >= 0 ? { ...position, key } : null;
}

/** Remembers the reel's place (each beat). */
export const keepReelPosition = (scope: string, position: ReelPosition) => { positionRecord.write({ ...position, key: scoped(scope, position.key) }); };

/** Forgets reel `key` of `scope` once it is filed or handed on. Another reel's place is left alone. */
export function forgetReelPosition(scope: string, key: string) {
  if (positionRecord.read().key === scoped(scope, key)) positionRecord.clear();
}

/** Forgets a place `scope` kept for any reel but `current` (null: none is current), so a reel left behind is dropped. */
export function forgetStaleReelPosition(scope: string, current: string | null) {
  const stored = positionRecord.read().key;
  if (stored.startsWith(`${scope}:`) && stored !== (current === null ? null : scoped(scope, current))) positionRecord.clear();
}
