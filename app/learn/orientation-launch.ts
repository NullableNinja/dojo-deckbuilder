// Orientation Day's launch hand-off and its "done" flag, kept light so Home and Quick Start can import it (the match
// set-up, app/learn/orientation.ts, and the spotlight tour load at the tap). Every launch
// is the guided first match: it starts the first-match spotlight tour from its first step (app/learn/tour/tour-progress.ts).
import { NEEDS_THE_PLAYER } from "../play/launch-queue.ts";
import { withMatchTable } from "../result/match-tables";
import { defineRecord } from "../platform/save-record.ts";
import { saveKey } from "../platform/save-manifest.ts";
import { careerStore } from "../career/career.ts";

type OrientationStatus = { completed: boolean; won: boolean; declined?: true };

const orientationRecord = defineRecord<OrientationStatus>({ label: "Orientation record",
  key: saveKey("paper-fu-orientation-v1"),
  version: 1,
  parse: (value) => {
    const saved = value as Partial<OrientationStatus> | null;
    return { completed: Boolean(saved?.completed), won: Boolean(saved?.won), ...(saved?.declined === true ? { declined: true as const } : {}) };
  },
  empty: () => ({ completed: false, won: false }),
});

export const orientationStatus = (): OrientationStatus => orientationRecord.read();

/** A career that has filed any match or pay already knows the turn (a restored or imported save included). */
export const careerHasFiled = () => { const state = careerStore.get().state; return (state?.merit ?? 0) > 0 || (state?.receipts?.length ?? 0) > 0; };

/**
 * Whether to invite this player to Orientation Day: never done it, and never filed a match. One question for Home, the
 * Desk, Learn and Quick Start, so a Level 30 player never reads "First day at the Department?" (design study W1-06).
 */
export const needsOrientation = () => !orientationStatus().completed && !careerHasFiled();

export function completeOrientation(won: boolean) {
  const before = orientationStatus();
  if (before.completed && !before.declined && (before.won || !won)) return; // already filed: write once
  orientationRecord.write({ completed: true, won: before.won || won }); // false when storage is blocked
}

/** Orientation Day: the seeded first match, with Auto hidden (decision 249) and the spotlight tour from its first step. */
export function launchOrientation() {
  withMatchTable((matchTable, [{ ORIENTATION, orientationSetup }, { startTour }, { FIRST_MATCH_TOUR }, { openActivityBout }]) => {
    openActivityBout({
      mode: "quick-duel", fighterId: ORIENTATION.fighterId, opponentId: ORIENTATION.opponentId, seed: ORIENTATION.seed,
      table: matchTable("orientation", { ...ORIENTATION.table, houseRules: [] }), difficulty: ORIENTATION.difficulty,
      event: { kind: "orientation" }, auto: NEEDS_THE_PLAYER, ...orientationSetup(),
    }, { beforeOpen: () => { startTour(FIRST_MATCH_TOUR); } });
  }, () => Promise.all([import("./orientation.ts"), import("./tour/tour-progress.ts"), import("./tour/tours.ts"), import("../today/event-handoff.ts")]));
}

/** "I know the drill": Home stops inviting; Orientation Day stays one button away in Quick Start. */
export function skipOrientation() {
  const before = orientationStatus();
  if (before.completed) return;
  orientationRecord.write({ completed: true, won: false, declined: true }); // false when storage is blocked
}

export function undoOrientationSkip() {
  if (orientationStatus().declined) orientationRecord.write({ completed: false, won: false });
}
