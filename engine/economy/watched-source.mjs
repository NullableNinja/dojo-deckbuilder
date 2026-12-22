// The Clearance weight of a watched Ladder reel (lead, Dec 22: "an hour watched levels you as fast as an hour played",
// whatever the reel's length). A free Timesheet source counts by the seconds its reel was on screen against
// earnRules.clearance.referenceBoutSeconds[source]: the seconds of watching that earn what the same time playing the
// Ladder by hand counts toward the level (tuned by scripts/measure/auto-pacing-measure.mjs, which keeps the two within 5%
// an hour). A reel watched in full at 1x counts its share of that; a shorter reel, or one watched faster, counts less;
// never more than in full. A receipt without its seconds keeps the speed rule (watchedBySpeed). Pure; part of the
// payroll (engine/economy/payroll.mjs).

/**
 * The weight of a free (watched) Timesheet source: its own weight times min(1, `watchedSeconds` / its reference
 * seconds) when the receipt says how long the reel was on screen. Without the seconds, a reel watched faster than 1x is
 * scaled by watchedBySpeed. Null for any other source: its own weight applies.
 */
export function watchedSourceWeight(e, source, speed, watchedSeconds) {
  const { clearanceWeight, earn, timesheetRules, watchedWeightAt } = e;
  if (!source || !timesheetRules?.sources?.[source]?.free) return null;
  const reference = Number(earn.clearance?.referenceBoutSeconds?.[source]);
  const seconds = Number(watchedSeconds);
  if (watchedSeconds !== undefined && Number.isFinite(seconds) && seconds >= 0 && reference > 0) return clearanceWeight(source) * Math.min(1, seconds / reference);
  const fast = Number(speed) || 1;
  return fast <= 1 ? null : clearanceWeight(source) * (watchedWeightAt(fast) / watchedWeightAt(1));
}
