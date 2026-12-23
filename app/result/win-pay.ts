// What a win pays, said before the fight in the same numbers its result adds up. A Job Board card named only its fee,
// and the Daily Bout named nothing, while the result paid the fee and the bout's own pay together. The forecast files
// the receipt matchReceipt would file (app/career/career-match.ts setupReceipt) through the reward door's read-only
// forecast (careerStore.forecastResult), adds a contract's fee the way the board pays it, and sums them with
// combinePayrolls, as the result's one receipt does (app/result/match-result.tsx). The result's verdict words its own
// pay with the same winPayWords, so the line before the fight and the result never disagree.
import { careerStore, forecastContractPay, type CareerStore, type MatchReceipt, type Payroll } from "../career/career.ts";
import { setupReceipt } from "../career/career-match.ts";
import { matSetup, type MatLaunch } from "../mat/mat-session.ts";
import { combinePayrolls } from "./payroll-combine.ts";
import packsJson from "../../content/packs.json" with { type: "json" };
import { formatAmount } from "../ui/amount.ts";

/** A win's pay: the Merit in all, the contract fee's part of it (0 without a fee) and its Hands-on bonus (0 on Auto). */
export type WinPay = { merit: number; fee: number; handsOn: number };
/** The contract a Job Board bout pays a fee for, as the board files it (careerStore.recordContract). */
export type ContractFee = { day: string; contractId: string; tier: string };
type Control = NonNullable<MatchReceipt["control"]>;
/** The reward door, as a forecast reads it. */
type Door = Pick<CareerStore, "get" | "forecastResult">;

/** The rounds a match must complete to pay (earnRules.eligibility): a forecast assumes the shortest paid win. */
const PAID_ROUNDS = packsJson.earnRules.eligibility.minimumCompletedRounds;
/** Every turn on Auto, watched at 1x: how the line words a bout handed to Auto. */
const WATCHED_AUTO: Control = { turns: 8, autoTurns: 8 };

/** The Hands-on bonus line's id in a payroll (engine/economy/hands-on.mjs). */
const HANDS_ON = "hands-on";
const handsOnOf = (payroll: Payroll | null | undefined) => payroll?.lines?.find((line) => line.id === HANDS_ON)?.merit ?? 0;

/** A won match's pay and its fee, added up as the result adds them. */
export function winPayOf(match: Payroll | null | undefined, fee: Payroll | null | undefined): WinPay {
  const paidFee = fee?.eligible ? fee : null;
  return { merit: combinePayrolls([match, paidFee])?.merit ?? 0, fee: paidFee?.merit ?? 0, handsOn: handsOnOf(match) + handsOnOf(paidFee) };
}

/** "about 150 Merit (50 fee + 100 bout pay)", or "about 100 Merit" without a fee; `about` false for what was paid. */
export function winPayWords({ merit, fee }: Pick<WinPay, "merit" | "fee">, about = true): string {
  const amount = `${about ? "about " : ""}${formatAmount(merit)} Merit`;
  return fee > 0 && fee < merit ? `${amount} (${formatAmount(fee)} fee + ${formatAmount(merit - fee)} bout pay)` : amount;
}

/**
 * A match to forecast: the mat's launch, and `career` for an ordinary career table (a Quick Duel, whose session is
 * marked a career table only once it opens; an event's own launch needs none).
 */
export type ForecastLaunch = MatLaunch & { career?: boolean };

/** What winning `launch` would pay now, by hand or with `control`; null without a career. Nothing is written. */
export function forecastWinPay(launch: ForecastLaunch, fee: ContractFee | null = null, control: Control | null = null, store: Door = careerStore): WinPay | null {
  const state = store.get().state;
  if (!state) return null;
  // A career in Open Dojo plays the full catalog on loan, which pays nothing: its table is no career table.
  const setup = { ...matSetup(launch, { rulesVersion: "", table: {}, difficulty: launch.difficulty ?? "" }), ...(launch.career && !state.openDojo ? { career: true } : {}) };
  const receipt = { ...setupReceipt(setup), played: {}, ...(control ? { control } : {}), result: "win" as const, rounds: PAID_ROUNDS, promotions: 0, opponents: 1 };
  const match = store.forecastResult(receipt);
  return winPayOf(match.eligible ? match : null, fee ? forecastContractPay(state, { ...fee, ...(control ? { control } : {}) }) : null);
}

/**
 * The line a fight's brief prints before Fight. The win's full pay comes first, as Auto you watch earns it, and playing
 * it yourself is a bonus on top (owner: Auto must never read as second-class): "A win pays about 150 Merit. Play it
 * yourself for a Hands-on bonus of about +135." Where Auto would not be paid, the win by hand alone.
 */
export function winPayLine(launch: ForecastLaunch, fee: ContractFee | null = null, store: Door = careerStore): string | null {
  const hand = forecastWinPay(launch, fee, null, store);
  if (!hand || hand.merit <= 0) return null;
  const watched = forecastWinPay(launch, fee, WATCHED_AUTO, store);
  if (!watched || watched.merit <= 0) return `A win pays ${winPayWords(hand)}.`;
  const bonus = hand.handsOn > 0 ? ` Play it yourself for a Hands-on bonus of about +${formatAmount(hand.handsOn)}.` : "";
  return `A win pays ${winPayWords(watched)}.${bonus}`;
}

/** Quick Duel's line at its setup: the player's fighter at `difficulty`, on their own career table. */
export const quickDuelWinLine = (fighterId: string, difficulty: string, store: Door = careerStore) =>
  winPayLine({ mode: "quick-duel", fighterId, opponentId: fighterId, difficulty, career: true }, null, store);
