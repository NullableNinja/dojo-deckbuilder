// The Clearance weight of a watched Ladder reel: a free Timesheet source counts by the seconds it was on screen against
// today's reel (earnRules.clearance.referenceReelSeconds), so credit per second of reel stays the same whatever the
// reel's pacing or speed (lead, Dec 18; docs/decisions/reel-pacing-credit.md, option B). A receipt without the seconds
// keeps the speed rule (watchedBySpeed). Pure; part of the payroll (engine/economy/payroll.mjs).

/**
 * The weight of a free (watched) Timesheet source: its own weight times min(1, `watchedSeconds` / referenceReelSeconds)
 * when the receipt says how long the reel was on screen (a 30 s reel counts as today; a 10 s one a third). Without the
 * seconds, a reel watched faster than 1x is scaled by watchedBySpeed. Null for any other source: its own weight applies.
 */
export function watchedSourceWeight(e, source, speed, watchedSeconds) {
  const { clearanceWeight, earn, timesheetRules, watchedWeightAt } = e;
  if (!source || !timesheetRules?.sources?.[source]?.free) return null;
  const reference = Number(earn.clearance?.referenceReelSeconds);
  const seconds = Number(watchedSeconds);
  if (watchedSeconds !== undefined && Number.isFinite(seconds) && seconds >= 0 && reference > 0) return clearanceWeight(source) * Math.min(1, seconds / reference);
  const fast = Number(speed) || 1;
  return fast <= 1 ? null : clearanceWeight(source) * (watchedWeightAt(fast) / watchedWeightAt(1));
}
