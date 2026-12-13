// Pay Grades: the Corporate Ladder's difficulty layers, per fighter (content/pay-grades.json). Grade N carries the
// burdens of Grades 1 to N, and every burden is table data the engine already takes: a seat twist on every bout
// (engine/run/twists.mjs), a difficulty step, house rules and table switches, and run fields set at the start. A run
// without a grade (`payGrade` absent or 0) is untouched, so ungraded runs, ladder:measure and the equivalence digests
// stay the same. Framework-free and deterministic; nothing here names a card, fighter or event.
import data from "../../content/pay-grades.json" with { type: "json" };
import { mergeTwists } from "../run/effects.mjs";

/** Every grade in order (Grade 1 first). */
export const PAY_GRADES = Object.freeze(data.grades.map((grade) => Object.freeze(grade)));
/** The highest grade there is. */
export const TOP_GRADE = PAY_GRADES.length;
/** The Personnel seal that opens a fighter's Grade 1. */
export const UNLOCK_SEAL = data.unlockSeal;

/** A grade number clamped to 0..TOP_GRADE (anything unreadable is 0: no grade). */
export const gradeOf = (value) => {
  const grade = Math.floor(Number(value));
  return Number.isFinite(grade) ? Math.max(0, Math.min(TOP_GRADE, grade)) : 0;
};

/** The grades in force at `grade`: Grades 1 to `grade`. */
const inForce = (grade) => PAY_GRADES.slice(0, gradeOf(grade));

/** The seat twist every bout of a graded run carries (`{ them }`), or `{}` without a grade. */
export const gradeTwist = (grade) => inForce(grade).reduce((sum, entry) => mergeTwists(sum, { them: entry.them }), {});

/** How many difficulty steps every bout of a graded run plays up. */
export const gradeDifficultySteps = (grade) => inForce(grade).reduce((sum, entry) => sum + (entry.difficultyStep ?? 0), 0);

/** The run's table with the grade's house rules and table switches laid over it. The same table back without a grade. */
export function gradeTable(table, grade) {
  const grades = inForce(grade);
  if (!grades.length) return table;
  const houseRules = [...new Set([...(table.houseRules ?? []), ...grades.flatMap((entry) => entry.houseRules ?? [])])];
  return Object.assign({}, table, ...grades.map((entry) => entry.table ?? {}), { houseRules });
}

/** The fields a graded run starts with (laid over newRun's run by the run-start panel): the grade and its run fields. */
export const gradeRunPatch = (grade) => Object.assign({ payGrade: gradeOf(grade) }, ...inForce(grade).map((entry) => entry.run ?? {}));

/** The grade a finished run clears: its grade when it was won, else 0. */
export const clearedGrade = (run) => (run?.status === "won" ? gradeOf(run.payGrade) : 0);

/** The grades a fighter may choose: 1 up to one past the highest cleared (none past the top). */
export const openGrades = (highestCleared) => PAY_GRADES.slice(0, Math.min(TOP_GRADE, gradeOf(highestCleared) + 1));

/**
 * The Merit bonus a cleared grade pays, from content/packs.json `earnRules.payGrades.meritPerGrade` (lane 21, F5): the
 * grade times that rate. `earnRules` is passed in so the engine never reads a store. Off (0) until the rule is set.
 */
export const gradeMerit = (earnRules, grade) => Math.max(0, Math.floor(Number(earnRules?.payGrades?.meritPerGrade) || 0)) * gradeOf(grade);
