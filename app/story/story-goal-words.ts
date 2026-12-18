// The board goal in words (rebuild-2026-12 §5.3, S2): what a space is to the goal on its info sheet, which goals print
// a count, and the ticker's line for each goal moment the engine logs (engine/story/objectives.mjs). Words only; the
// rules stay in the engine.
import type { LogEntry } from "./story-view.ts";

/** What a space is to a goal still in play (engine objectiveRole). */
export type GoalRole = "goal" | "avoid" | "pickup" | "dropoff";

/** Goal kinds whose count is spaces landed on: only these print "2 of 3" (an underRolls count is a roll limit). */
export const COUNTED_GOALS: readonly string[] = ["collect", "key", "exact"];

/** What a space is to the board goal, for its info sheet. */
export const GOAL_WORDS: Record<GoalRole, string> = {
  goal: "Landing here counts toward the board goal.",
  avoid: "Keep clear: the board goal is lost or set back here.",
  pickup: "Pick up what the board goal asks you to carry.",
  dropoff: "Bring what you carry here, landing or passing, to meet the board goal.",
};

/** Why a goal was missed (the engine's fail reasons). */
const MISSED_WORDS: Record<string, string> = { bout: "a lost fight dropped it", hazard: "lost on a keep-clear space", rolls: "too many rolls", hp: "HP fell below the line" };

/** The ticker's line for each goal moment the new objective kinds log (the counting kinds log "objective"). */
export const GOAL_NOTES: Record<string, (entry: LogEntry) => string> = {
  objectivePickup: () => "Picked up for the board bonus",
  objectiveHit: () => "Landed on a keep-clear space",
  objectiveDone: () => "Board bonus met",
  objectiveFailed: (entry) => `Board bonus missed: ${MISSED_WORDS[String(entry.reason)] ?? "the line broke"}`,
};
