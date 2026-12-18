// The validator's rules for a chapter's board objective (rebuild-2026-12 §5.3): a known kind, and a board that can meet
// it. Counting kinds need enough marked spaces (or exact landings that give progress); carrying kinds name a pickup and
// a dropoff on the board; the hazard kinds mark at least one space; the gate kinds carry their line and never hold the
// gate shut on themselves (their goal is filed at the gate). Called by package-check.mjs; reports through its
// collector. Pure.
import { OBJECTIVE_KINDS } from "./objectives.mjs";

const COUNTING = /* @__PURE__ */ Object.freeze(["collect", "key", "exact"]);
const CARRYING = /* @__PURE__ */ Object.freeze(["deliver", "escort"]);
const MARKS_HAZARDS = /* @__PURE__ */ Object.freeze(["avoid", "escort"]);
const AT_THE_GATE = /* @__PURE__ */ Object.freeze(["underRolls", "hold"]);

/** The ways a board's objective can move: objective spaces, and exact landings that give objective progress. */
const objectiveSources = (board) => (board.tiles ?? []).filter((tile) => tile.objective || (tile.exact?.effects ?? []).some((effect) => effect.kind === "objective.progress")).length;
const marks = (board) => (board.tiles ?? []).filter((tile) => tile.objective);
const asksObjectiveDone = (condition) => JSON.stringify(condition ?? {}).includes('"objectiveDone"');
const positiveInteger = (value) => Number.isInteger(value) && value >= 1;

/** Checks a chapter's objective against its board (tiles as a Map by id). */
export function checkObjective(report, file, chapter, board, tiles) {
  const objective = chapter.objective;
  if (!objective) return;
  const kind = objective.kind ?? "collect";
  if (!OBJECTIVE_KINDS.includes(kind)) { report.error(file, "objective.kind", `"${kind}" is not an objective kind. Objective kinds: ${OBJECTIVE_KINDS.join(", ")}.`); return; }
  if (COUNTING.includes(kind) && objectiveSources(board) < objective.count) report.error(file, "tiles", `the objective needs ${objective.count} ways to progress; the board marks ${objectiveSources(board)} (objective spaces, or exact landings that give objective.progress).`);
  if (CARRYING.includes(kind)) checkCarry(report, file, objective, tiles);
  if (MARKS_HAZARDS.includes(kind) && !marks(board).length) report.error(file, "tiles", `a ${kind} objective needs at least one space marked "objective" (the spaces to keep clear of).`);
  if (kind === "avoid" && objective.allowed !== undefined && !(Number.isInteger(objective.allowed) && objective.allowed >= 0)) report.error(file, "objective.allowed", "allowed is how many marked spaces a clean lap may land on: a whole number, 0 or more.");
  if (kind === "underRolls" && !positiveInteger(objective.count)) report.error(file, "objective.count", "an underRolls objective needs count: the most rolls that reach the gate in time.");
  if (kind === "hold" && !positiveInteger(objective.line)) report.error(file, "objective.line", "a hold objective needs line: the HP the run must not fall below before the gate.");
  if (AT_THE_GATE.includes(kind) && asksObjectiveDone(chapter.laps?.gateOpens)) report.error(file, "laps.gateOpens", `a ${kind} objective is filed at the gate, so the gate cannot wait for it (objectiveDone).`);
}

function checkCarry(report, file, objective, tiles) {
  for (const end of ["pickup", "dropoff"]) if (!tiles.has(objective[end])) report.error(file, `objective.${end}`, `the ${end} must be a space on the board; "${objective[end]}" is not.`);
  if (objective.pickup && objective.pickup === objective.dropoff) report.error(file, "objective.dropoff", "the dropoff must be a different space from the pickup.");
  for (const end of ["pickup", "dropoff"]) if (tiles.get(objective[end])?.objective) report.error(file, `objective.${end}`, `the ${end} cannot also be a marked space.`);
}
