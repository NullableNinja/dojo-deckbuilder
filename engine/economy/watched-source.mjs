// The Clearance weight of a watched Ladder reel by its speed (lead review of PR #106, B1): a free Timesheet source counts
// by watchedBySpeed like watched Auto on the mat, so watching never out-levels playing per minute. Pure; part of the
// payroll (engine/economy/payroll.mjs).

/**
 * The weight of a free (watched) Timesheet source watched faster than 1x (receipt.timesheet.speed): its weight scaled by
 * watchedBySpeed, as watched Auto on the mat is, so a Ladder reel at 2x counts half and watching never out-levels playing
 * per minute (lead review of PR #106). Null for any other source or speed: the source's own weight applies.
 */
export function watchedSourceWeight(e, source, speed) {
  const { clearanceWeight, timesheetRules, watchedWeightAt } = e;
  const fast = Number(speed) || 1;
  if (!source || fast <= 1 || !timesheetRules?.sources?.[source]?.free) return null;
  return clearanceWeight(source) * (watchedWeightAt(fast) / watchedWeightAt(1));
}
