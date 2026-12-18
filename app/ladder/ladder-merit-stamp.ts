// The "+N Merit" stamp (design study W2-12): on an auto-battled bout's report, and on the reel's finished frame. The
// report reads the amount the payroll filed. The reel's finish comes before the bout is filed (it files when the reel
// closes, so Take over stays open until then), so its stamp reads the payroll that filing would pay at that moment:
// the same receipt, tagged the same way (ladderFiling, timesheetReceipt) and dated the same way (filedDay), through
// the reward door's own economy. Nothing is written. A bout that pays nothing (no career, a grudge match off the
// clock, Timesheet full, already paid) gets no stamp.
import { filedDay, forecastMatchPay, type CareerState, type MatchReceipt, type Payroll, type ResultSource } from "../career/career.ts";
import { timesheetReceipt } from "../../engine/economy/timesheet.mjs";

/** What the player saw of an auto-battled bout: its reel watched to the end, and the fastest speed it ran at. */
export type ReelSeen = { watched: boolean; speed: number };

/** How a Ladder auto-battle files: a reel watched to its end as `ladder-watched` at its speed, otherwise `ladder-auto`. */
export const ladderFiling = (seen: ReelSeen): { source: ResultSource; speed: number } =>
  seen.watched ? { source: "ladder-watched", speed: seen.speed } : { source: "ladder-auto", speed: 1 };

/** The Merit the filed payroll paid for this bout, or null when it paid none. */
export const filedMeritStamp = (payroll: Pick<Payroll, "eligible" | "merit"> | null | undefined) =>
  payroll && payroll.eligible && payroll.merit > 0 ? payroll.merit : null;

/** The Merit filing this bout's receipt would pay now, as fileResult would file it, or null when it would pay none. */
export function reelMeritStamp(state: CareerState | null | undefined, receipt: Omit<MatchReceipt, "day" | "at">, seen: ReelSeen, date = new Date()) {
  if (!state) return null;
  const { source, speed } = ladderFiling(seen);
  const tagged = timesheetReceipt(receipt, source, { speed }) as Omit<MatchReceipt, "day" | "at">;
  return filedMeritStamp(forecastMatchPay(state, { ...tagged, day: filedDay(state, date), at: date.toISOString() }));
}
