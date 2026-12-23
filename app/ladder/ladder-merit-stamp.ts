// The "+N Merit" stamp (design study W2-12): on an auto-battled bout's report, and on the reel's finished frame. The
// report reads the amount the payroll filed. The reel's finish comes before the bout is filed (it files when the reel
// closes, so Take over stays open until then), so its stamp asks the reward door what filing would pay at that moment
// (careerStore.forecastResult: the same gates and the same receipt tag as fileResult, nothing written). A bout that pays
// nothing (no career, a grudge match off the clock, Timesheet full, already paid) gets no stamp. If another filing
// changes the career between the stamp and the close, the report says so instead of contradicting it silently.
import type { MatchReceipt, Payroll, ResultSource } from "../career/career.ts";
import { formatAmount } from "../ui/amount.ts";

/**
 * What the player saw of an auto-battled bout: its reel watched to the end, and the fastest speed it ran at.
 * `seconds`: how long the reel played on screen; `planned`: how long it plays at 1x (app/mat/reel-timing.ts
 * reelPlannedSeconds); its level credit is the one over the other (engine/economy/watched-source.mjs). `beats`: for the
 * record.
 */
export type ReelSeen = { watched: boolean; speed: number; seconds?: number; planned?: number; beats?: number };

/** A filing's source and options: what careerStore.fileResult and forecastResult take. */
export type LadderFiling = { source: ResultSource; speed: number; watchedSeconds?: number; reelSeconds?: number; reelBeats?: number };

/** The share of its 1x length a watched reel played on screen (1 when not known): the run's commendation counts by it. */
export const watchPace = (seen: ReelSeen) => (seen.watched && seen.seconds !== undefined && seen.planned ? Math.min(1, Math.round((100 * seen.seconds) / seen.planned) / 100) : 1);

/** The watched source of each way a Ladder bout plays unwatched: the stop's reel, or the auto-continue chain. */
const WATCHED: Partial<Record<ResultSource, ResultSource>> = { "ladder-auto": "ladder-watched", "auto-continue": "auto-continue-watched" };

/**
 * How an auto-battled bout files: a reel watched to its end as the watched source of its way (`ladder-watched` for the
 * stop's reel, `auto-continue-watched` for a bout on orders), with its seconds; otherwise as `unwatched`.
 */
export function ladderFiling(seen: ReelSeen, unwatched: ResultSource = "ladder-auto"): LadderFiling {
  if (!seen.watched) return { source: unwatched, speed: 1 };
  const optional = { ...(seen.seconds !== undefined ? { watchedSeconds: seen.seconds } : {}), ...(seen.planned ? { reelSeconds: seen.planned } : {}), ...(seen.beats ? { reelBeats: seen.beats } : {}) };
  return { source: WATCHED[unwatched] ?? "ladder-watched", speed: seen.speed, ...optional };
}

/** The Merit the filed payroll paid for this bout, or null when it paid none. */
export const filedMeritStamp = (payroll: Pick<Payroll, "eligible" | "merit"> | null | undefined) =>
  payroll && payroll.eligible && payroll.merit > 0 ? payroll.merit : null;

/** The door's read-only forecast (careerStore.forecastResult), as the stamp needs it. */
type Forecaster = { forecastResult: (receipt: Omit<MatchReceipt, "day" | "at">, source: ResultSource, options: Omit<LadderFiling, "source">) => Payroll };

/** What filing this bout's receipt would pay now, exactly as fileResult would file it (the reel's stamp and payoff read it). */
export function reelForecast(door: Forecaster, receipt: Omit<MatchReceipt, "day" | "at">, seen: ReelSeen) {
  const { source, ...options } = ladderFiling(seen);
  return door.forecastResult(receipt, source, options);
}

/** The Merit filing this bout's receipt would pay now, or null when it would pay none. */
export const reelMeritStamp = (door: Forecaster, receipt: Omit<MatchReceipt, "day" | "at">, seen: ReelSeen) => filedMeritStamp(reelForecast(door, receipt, seen));

/** The reel stamp's words for a screen reader: a forecast, since the bout is filed when the reel closes. */
export const reelStampWords = (merit: number | null) => (merit ? `This bout pays ${formatAmount(merit)} Merit when you close the reel.` : "");

/**
 * The report's line when the reel promised one amount and the filing paid another, because another filing landed while
 * the reel was open (auto-continue in a second tab using the same Timesheet room, say). Empty when they agree, or when
 * the reel showed no stamp.
 */
export function reelStampChanged(promised: number | null | undefined, filed: number | null) {
  if (!promised || promised === filed) return "";
  return `The reel showed +${formatAmount(promised)} Merit; another filing landed while it was open, so this bout paid ${filed ? `+${formatAmount(filed)}` : "none"}.`;
}
