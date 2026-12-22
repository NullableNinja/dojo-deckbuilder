// Where a Story bout's Ringside reel had got to (bug hunt, owner path item 4). Kept on this device beat by beat, so a
// reload, or a phone that closed the app, reopens the reel at that beat with the watch so far (the speeds it ran at and
// the seconds it played), not from the bell. The reel is the bout's seeded tape, so the same key replays the same beats.
// One bout at a time; filing the bout forgets it.
import { defineRecord } from "../platform/save-record.ts";
import { saveKey } from "../platform/save-manifest.ts";

/** A reel's place: the bout (`boutKey`), the beat on screen, and how it had been watched up to there. */
export type RingsidePosition = { key: string; beat: number; speedRuns: [number, number][]; watchedSeconds: number };

const NOWHERE: RingsidePosition = { key: "", beat: -1, speedRuns: [], watchedSeconds: 0 };
const isRun = (run: unknown): run is [number, number] => Array.isArray(run) && run.length === 2 && run.every((part) => Number.isFinite(part) && part >= 0);

function positionFrom(stored: unknown): RingsidePosition | null {
  const value = stored && typeof stored === "object" ? stored as Partial<RingsidePosition> : null;
  if (!value || typeof value.key !== "string" || !Number.isInteger(value.beat) || !Array.isArray(value.speedRuns) || !value.speedRuns.every(isRun)) return null;
  const watchedSeconds = Number.isFinite(value.watchedSeconds) && value.watchedSeconds! >= 0 ? value.watchedSeconds! : 0;
  return { key: value.key, beat: value.beat!, speedRuns: value.speedRuns, watchedSeconds };
}

const positionRecord = defineRecord<RingsidePosition>({
  label: "Ringside position", key: saveKey("paper-fu-story-ringside-v1"), version: 1, parse: positionFrom, empty: () => ({ ...NOWHERE }),
});

/** Where the reel of bout `key` was left, or null when it wasn't (a new reel starts at the bell). */
export function ringsidePosition(key: string): RingsidePosition | null {
  const position = positionRecord.read();
  return key && position.key === key && position.beat >= 0 ? position : null;
}

/** Remembers the reel's place (each beat). */
export const keepRingsidePosition = (position: RingsidePosition) => { positionRecord.write(position); };

/** Forgets the reel of bout `key` once it is filed or handed to the mat. Another bout's place is left alone. */
export function forgetRingsidePosition(key: string) {
  if (positionRecord.read().key === key) positionRecord.clear();
}
