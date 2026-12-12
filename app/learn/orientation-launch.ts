// Orientation Day's launch hand-off and its "done" flag, kept light so Home and Quick Start can import it (the match
// set-up, app/learn/orientation.ts, and the spotlight tour load at the tap). Every launch
// is the guided first match: it starts the first-match spotlight tour from its first step (app/learn/tour/tour-progress.ts).
import { NEEDS_THE_PLAYER, queueLaunch } from "../play/launch-queue.ts";
import { withMatchTable } from "../result/match-tables";
import { navigate } from "../shell/routing";
import { saveStorage } from "../platform/save-store.ts";

import { saveKey } from "../platform/save-manifest.ts";
const KEY = saveKey("paper-fu-orientation-v1");
type OrientationStatus = { completed: boolean; won: boolean };

export function orientationStatus(): OrientationStatus {
  try {
    const saved = JSON.parse(saveStorage.getItem(KEY) ?? "null") as Partial<OrientationStatus> | null;
    return { completed: Boolean(saved?.completed), won: Boolean(saved?.won) };
  } catch { /* storage blocked or the record unreadable: use the fallback */
    return { completed: false, won: false };
  }
}

export function completeOrientation(won: boolean) {
  const before = orientationStatus();
  if (before.completed && (before.won || !won)) return; // already filed: write once
  try { saveStorage.setItem(KEY, JSON.stringify({ completed: true, won: before.won || won })); } catch { /* storage blocked */ }
}

/** Orientation Day: the seeded first match, with Auto hidden (decision 249) and the spotlight tour from its first step. */
export function launchOrientation() {
  withMatchTable((matchTable, [{ ORIENTATION, orientationSetup }, { startTour }, { FIRST_MATCH_TOUR }]) => {
    startTour(FIRST_MATCH_TOUR);
    queueLaunch({ mode: "quick-duel", fighterId: ORIENTATION.fighterId, opponentId: ORIENTATION.opponentId, seed: ORIENTATION.seed, table: matchTable("orientation", { ...ORIENTATION.table, houseRules: [] }), difficulty: ORIENTATION.difficulty, event: { kind: "orientation" }, auto: NEEDS_THE_PLAYER, ...orientationSetup() });
    navigate({ page: "playtest" });
  }, () => Promise.all([import("./orientation.ts"), import("./tour/tour-progress.ts"), import("./tour/tours.ts")]));
}

/** "I know the drill": Home stops inviting; Orientation Day stays one button away in Quick Start. */
export function skipOrientation() {
  const before = orientationStatus();
  if (before.completed) return;
  try { saveStorage.setItem(KEY, JSON.stringify({ completed: true, won: false })); } catch { /* storage blocked */ }
}
