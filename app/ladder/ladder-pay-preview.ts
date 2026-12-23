import { economy, forecastMatchPay, matchIdFor, type CareerState, type MatchReceipt } from "../career/career.ts";
import { timesheetReceipt } from "../../engine/economy/timesheet.mjs";
import { isTestBench } from "../career/career-match.ts";
import type { TableOptions } from "../mat/engine-session.ts";
import { boutSetup } from "./ladder-run.ts";
import { formatAmount } from "../ui/amount.ts";

type BoutSetup = ReturnType<typeof boutSetup>;
/** A reel's planned length for the forecast: only the share watched counts (watchedSeconds over reelSeconds), so any length does. */
const PLANNED_REEL_SECONDS = 60;
type OutcomePay = { merit: number; clearance: number };

/** A bout's Merit from a loss to a win, for the pay chip under each bout button (W2-12): "18–45 Merit", or "0 Merit". */
export function meritRange({ loss, win }: { loss: OutcomePay; win: OutcomePay }) {
  const low = Math.min(loss.merit, win.merit), high = Math.max(loss.merit, win.merit);
  return `${low === high ? formatAmount(low) : `${formatAmount(low)}–${formatAmount(high)}`} Merit`;
}

function forecast(state: CareerState, input: MatchReceipt): OutcomePay {
  const payroll = forecastMatchPay(state, input);
  return { merit: payroll.merit, clearance: payroll.counted ?? payroll.merit };
}

/**
 * Preview the current stop with the same tables and career rules as its real receipts. No career is written. `watch`:
 * whether Auto-battle plays its reel on screen (the run view's switch, on by default), so the chip prices the source the
 * tap files: a watched reel (ladder-watched: free, paid as by hand under full pay) or an unwatched bout (ladder-auto).
 * `speed`: the reel's speed (Ringside's 1x, 2x or 4x): a watched reel is forecast as watched in full at it, as it files
 * when it plays to its end, so the level figure is exact at every speed.
 */
export function ladderPayPreview(state: CareerState, setup: BoutSetup, table: TableOptions, day: string, { watch, speed = 1 }: { watch: boolean; speed?: number }) {
  if (setup.event.kind !== "field-test" || isTestBench(table)) return null;
  const mode = "quick-duel" as const;
  const matchId = matchIdFor({ mode, seed: setup.seed, fighters: [setup.fighterId, setup.opponentId] });
  const common = {
    matchId, mode, event: setup.event.kind, day, at: `${day}T12:00:00.000Z`, promotions: 0, opponents: 1, difficulty: setup.difficulty,
    rounds: economy.packs.earnRules.eligibility.minimumCompletedRounds,
  };
  // Step (speed 0) plays a beat a tap: watched at the player's own pace, never faster than 1x.
  const pace = Math.max(1, speed);
  const fullWatch = { speed: pace, watchedSeconds: PLANNED_REEL_SECONDS / pace, reelSeconds: PLANNED_REEL_SECONDS };
  const estimate = (table: string, source: "hand" | "ladder-watched" | "ladder-auto") => {
    const options = source === "ladder-watched" ? fullWatch : {};
    return {
      loss: forecast(state, timesheetReceipt({ ...common, table, result: "loss" }, source, options)),
      win: forecast(state, timesheetReceipt({ ...common, table, result: "win" }, source, options)),
    };
  };
  return { hand: estimate("vs-bots", "hand"), auto: estimate("auto-battle", watch ? "ladder-watched" : "ladder-auto"), watch };
}
