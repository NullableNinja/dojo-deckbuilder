import { economy, forecastMatchPay, matchIdFor, type CareerState, type MatchReceipt } from "../career/career.ts";
import { isTestBench } from "../career/career-match.ts";
import type { TableOptions } from "../mat/engine-session.ts";
import { boutSetup } from "./ladder-run.ts";
import { formatAmount } from "../ui/amount.ts";

type BoutSetup = ReturnType<typeof boutSetup>;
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

/** Preview the current stop with the same tables and career rules as its real receipts. No career is written. */
export function ladderPayPreview(state: CareerState, setup: BoutSetup, table: TableOptions, day: string) {
  if (setup.event.kind !== "field-test" || isTestBench(table)) return null;
  const mode = "quick-duel" as const;
  const matchId = matchIdFor({ mode, seed: setup.seed, fighters: [setup.fighterId, setup.opponentId] });
  const common = {
    matchId, mode, event: setup.event.kind, day, at: `${day}T12:00:00.000Z`, promotions: 0, opponents: 1, difficulty: setup.difficulty,
    rounds: economy.packs.earnRules.eligibility.minimumCompletedRounds,
  };
  const estimate = (table: string) => ({
    loss: forecast(state, { ...common, table, result: "loss" }),
    win: forecast(state, { ...common, table, result: "win" }),
  });
  return { hand: estimate("vs-bots"), auto: estimate("auto-battle") };
}
