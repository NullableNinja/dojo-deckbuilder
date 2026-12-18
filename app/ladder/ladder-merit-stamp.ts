// The "+N Merit" stamp (design study W2-12): on an auto-battled bout's report, and on the reel's finished frame. The
// report reads the amount the payroll filed. The reel's finish comes before the bout is filed (it files when the reel
// closes, so Take over stays open until then), so its stamp asks the reward door what filing would pay at that moment
// (careerStore.forecastResult: the same gates and the same receipt tag as fileResult, nothing written). A bout that pays
// nothing (no career, a grudge match off the clock, Timesheet full, already paid) gets no stamp. If another filing
// changes the career between the stamp and the close, the report says so instead of contradicting it silently.
import type { MatchReceipt, Payroll, ResultSource } from "../career/career.ts";

/** What the player saw of an auto-battled bout: its reel watched to the end, and the fastest speed it ran at. */
/** `seconds`: how long the reel was on screen, start to last beat (its credit is keyed to it). */
export type ReelSeen = { watched: boolean; speed: number; seconds?: number };

/** How a Ladder auto-battle files: a reel watched to its end as `ladder-watched` at its speed, otherwise `ladder-auto`. */
export const ladderFiling = (seen: ReelSeen): { source: ResultSource; speed: number; watchedSeconds?: number } =>
  seen.watched ? { source: "ladder-watched", speed: seen.speed, ...(seen.seconds !== undefined ? { watchedSeconds: seen.seconds } : {}) } : { source: "ladder-auto", speed: 1 };

/** The Merit the filed payroll paid for this bout, or null when it paid none. */
export const filedMeritStamp = (payroll: Pick<Payroll, "eligible" | "merit"> | null | undefined) =>
  payroll && payroll.eligible && payroll.merit > 0 ? payroll.merit : null;

/** The door's read-only forecast (careerStore.forecastResult), as the stamp needs it. */
type Forecaster = { forecastResult: (receipt: Omit<MatchReceipt, "day" | "at">, source: ResultSource, options: { speed?: number }) => Payroll };

/** The Merit filing this bout's receipt would pay now, exactly as fileResult would file it, or null when it would pay none. */
export function reelMeritStamp(door: Forecaster, receipt: Omit<MatchReceipt, "day" | "at">, seen: ReelSeen) {
  const { source, speed } = ladderFiling(seen);
  return filedMeritStamp(door.forecastResult(receipt, source, { speed }));
}

/** The reel stamp's words for a screen reader: a forecast, since the bout is filed when the reel closes. */
export const reelStampWords = (merit: number | null) => (merit ? `This bout pays ${merit.toLocaleString("en-US")} Merit when you close the reel.` : "");

/**
 * The report's line when the reel promised one amount and the filing paid another, because another filing landed while
 * the reel was open (auto-continue in a second tab using the same Timesheet room, say). Empty when they agree, or when
 * the reel showed no stamp.
 */
export function reelStampChanged(promised: number | null | undefined, filed: number | null) {
  if (!promised || promised === filed) return "";
  return `The reel showed +${promised.toLocaleString("en-US")} Merit; another filing landed while it was open, so this bout paid ${filed ? `+${filed.toLocaleString("en-US")}` : "none"}.`;
}
