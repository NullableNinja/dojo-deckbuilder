// The Clearance weight of a watched Ladder reel (lead, Dec 22: "an hour watched levels you as fast as an hour played",
// whatever the reel's length). A free Timesheet source counts each reel by the share of its 1x length it played on
// screen, times the source's factor: weight x min(1, earnRules.clearance.watchedReelShare[source] x watchedSeconds /
// reelSeconds). The factor is tuned per way of watching (the stop's reel, the auto-continue chain), over seeded reels and
// each way's real time between reels, so an hour of either at 1x counts within 5% under an hour of the Ladder by hand
// (scripts/measure/auto-pacing-measure.mjs watchedReelShareFor). Watching faster plays fewer seconds, so it counts less.
// A receipt without both seconds keeps the speed rule (watchedBySpeed). Such a line's whole credit is dithered by the
// receipt's id (ditheredMerit) rather than rounded. Pure; part of the payroll (payroll.mjs).
import { textRng } from "../run/seeds.mjs";

/**
 * The weight of a free (watched) Timesheet source, or null for any other source (its own weight applies) and for a 1x
 * reel filed without its seconds.
 */
export function watchedSourceWeight(e, source, speed, watchedSeconds, reelSeconds) {
  const { clearanceWeight, earn, timesheetRules, watchedWeightAt } = e;
  if (!source || !timesheetRules?.sources?.[source]?.free) return null;
  const share = Number(earn.clearance?.watchedReelShare?.[source]);
  const [seconds, planned] = [Number(watchedSeconds), Number(reelSeconds)];
  if (share > 0 && Number.isFinite(seconds) && seconds >= 0 && planned > 0) return clearanceWeight(source) * Math.min(1, (share * seconds) / planned);
  const fast = Number(speed) || 1;
  return fast <= 1 ? null : clearanceWeight(source) * (watchedWeightAt(fast) / watchedWeightAt(1));
}

/**
 * Whole level credit for a line weighted by a watched reel's time (watched-source.mjs): rounded down or up, up with
 * the chance of its fraction, drawn from the receipt's id and the line (the seeded textRng, never Math.random or the
 * clock), so the same receipt always counts the same and many reels count their exact total on average. Plain
 * rounding moved a watched chain's credit in steps wider than OPA-3's band (economy-owner-path-audit.md).
 */
export function ditheredMerit(value, key, line) {
  const whole = Math.floor(value);
  const fraction = value - whole;
  return fraction > 0 && textRng(`credit:${key}:${line}`).next() < fraction ? whole + 1 : whole;
}
