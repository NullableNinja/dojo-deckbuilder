// Orientation Day's launch hand-off and its "done" flag, kept light so Home and Quick Start can import it.
import { ORIENTATION } from "./orientation.ts";
import { queueLaunch } from "./launch-queue.ts";
import { navigate } from "./routing";

const KEY = "paper-fu-orientation-v1";
export type OrientationStatus = { completed: boolean; won: boolean };

export function orientationStatus(): OrientationStatus {
  try {
    const saved = JSON.parse(window.localStorage.getItem(KEY) ?? "null") as Partial<OrientationStatus> | null;
    return { completed: Boolean(saved?.completed), won: Boolean(saved?.won) };
  } catch {
    return { completed: false, won: false };
  }
}

export function completeOrientation(won: boolean) {
  const before = orientationStatus();
  try { window.localStorage.setItem(KEY, JSON.stringify({ completed: true, won: before.won || won })); } catch { /* storage blocked */ }
}

export function launchOrientation() {
  queueLaunch({ mode: "quick-duel", fighterId: ORIENTATION.fighterId, opponentId: ORIENTATION.opponentId, seed: ORIENTATION.seed, table: { ...ORIENTATION.table, houseRules: [] }, difficulty: ORIENTATION.difficulty, event: { kind: "orientation" } });
  navigate({ page: "playtest" });
}

/** "I know the drill": Home stops inviting; Orientation Day stays one button away in Quick Start. */
export function skipOrientation() {
  const before = orientationStatus();
  if (before.completed) return;
  try { window.localStorage.setItem(KEY, JSON.stringify({ completed: true, won: false })); } catch { /* storage blocked */ }
}
