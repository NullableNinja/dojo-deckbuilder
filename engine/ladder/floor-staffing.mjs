// Floor staffing: who a Corporate Ladder bout puts across the mat. The run rules deal each bout's opponent; a staffing
// hook may staff the stop with someone else (Former Employees: a ghost of an earlier run, lane 29). Framework-free and
// deterministic: a hook reads only what it is given (the run, the stop, the dealt opponent and the run's seeded `rng`)
// and never names a card, fighter or event ID.
//
// Append-only registry: a new kind of staffing adds ONE line to FLOOR_STAFFING_HOOKS. Each entry on its own line.
// Hooks are asked in order; the first one that answers staffs the stop. With no hook answering, the dealt opponent
// stays, so an empty list changes nothing (every ladder:measure number and equivalence digest stays the same).
import { formerEmployeeStaffing } from "./ghost-staffing.mjs";

/**
 * @typedef {object} StaffingContext
 * @property {object} run The run record (read-only).
 * @property {object} stop The stop the bout is at (read-only).
 * @property {string} opponentId The opponent the run rules dealt.
 * @property {{ next: () => number }} rng A seeded stream for this stop.
 *
 * @typedef {object} Staffing
 * @property {string} opponentId The fighter who takes the stop.
 * @property {object} [seat] Seat fields laid over the dealt opponent's seat (engine/positions.mjs), e.g. a `deck`.
 * @property {string} [source] Who staffed it (for the Run Report and tests), e.g. "former-employee".
 *
 * @typedef {(context: StaffingContext) => Staffing | null} StaffingHook
 */

/** @type {readonly StaffingHook[]} */
export const FLOOR_STAFFING_HOOKS = Object.freeze([
  formerEmployeeStaffing,
]);

/** Who staffs this stop: the first hook's answer, else the dealt opponent unchanged. */
export function staffFloor(context, hooks = FLOOR_STAFFING_HOOKS) {
  for (const hook of hooks) {
    const staffed = hook(context);
    if (staffed?.opponentId) return staffed;
  }
  return { opponentId: context.opponentId };
}
