// Save health: which records failed to reach storage, so the player is told before a reload loses them.
//
// A store whose write fails (storage full or blocked) reports it here with a retry; a write that works clears it. The
// shell shows one non-blocking notice per failing area (app/platform/save-trouble.tsx) with a Retry button. Framework-
// free, so stores and tests use it without React.

/** A record that failed to save: `retry` writes it again and says whether it worked. */
export type SaveTrouble = { area: string; label: string; retry: () => boolean };

const troubles = new Map<string, SaveTrouble>();
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

/** A write of `area` failed: keep it listed (with the newest retry) until a write works. Each failure is a new entry,
    so a notice the player dismissed comes back when the next write fails too. */
export function reportSaveFailure(trouble: SaveTrouble) {
  troubles.set(trouble.area, { ...trouble });
  notify();
}

/** A write of `area` worked: it no longer needs a notice. */
export function clearSaveFailure(area: string) {
  if (troubles.delete(area)) notify();
}

/** Run a store's write and report what happened; returns whether it worked. */
export function recordSaveOutcome(saved: boolean, trouble: SaveTrouble) {
  if (saved) clearSaveFailure(trouble.area); else reportSaveFailure(trouble);
  return saved;
}

/** Every area waiting for a working write, oldest first. */
export const saveTroubles = (): SaveTrouble[] => [...troubles.values()];

/** Hear about every change to the list. Returns the unsubscribe function. */
export function onSaveTrouble(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }

/** Retry every failing area once; returns whether all of them saved. */
export function retryAllSaves() {
  return saveTroubles().map((trouble) => trouble.retry()).every(Boolean);
}
