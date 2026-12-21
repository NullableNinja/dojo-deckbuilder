// The Clearance weight of a watched Ladder reel: a free Timesheet source counts by the seconds it was on screen against
// what that reel takes at 1x (lead, Dec 18; docs/decisions/reel-pacing-credit.md, option B). A reel of `reelBeats` beats
// takes earnRules.clearance.referenceBeatSeconds a beat at 1x, so a whole reel watched at 1x counts in full at any length,
// and 2x or a faster pacing counts its share. A receipt without its beats keeps the 30 s rule (referenceReelSeconds);
// one without its seconds keeps the speed rule (watchedBySpeed). Pure; part of the payroll (engine/economy/payroll.mjs).

/** Seconds a watched reel counts in full: its beats at 1x, or the fixed reference when the receipt has no beats. */
function fullCreditSeconds(clearance, reelBeats) {
  const perBeat = Number(clearance?.referenceBeatSeconds);
  const beats = Number(reelBeats);
  if (Number.isFinite(beats) && beats > 0 && perBeat > 0) return beats * perBeat;
  return Number(clearance?.referenceReelSeconds);
}

/**
 * The weight of a free (watched) Timesheet source: its own weight times min(1, `watchedSeconds` / the reel's full-credit
 * seconds) when the receipt says how long the reel was on screen. Without the seconds, a reel watched faster than 1x is
 * scaled by watchedBySpeed. Null for any other source: its own weight applies.
 */
export function watchedSourceWeight(e, source, speed, watchedSeconds, reelBeats) {
  const { clearanceWeight, earn, timesheetRules, watchedWeightAt } = e;
  if (!source || !timesheetRules?.sources?.[source]?.free) return null;
  const reference = fullCreditSeconds(earn.clearance, reelBeats);
  const seconds = Number(watchedSeconds);
  if (watchedSeconds !== undefined && Number.isFinite(seconds) && seconds >= 0 && reference > 0) return clearanceWeight(source) * Math.min(1, seconds / reference);
  const fast = Number(speed) || 1;
  return fast <= 1 ? null : clearanceWeight(source) * (watchedWeightAt(fast) / watchedWeightAt(1));
}
