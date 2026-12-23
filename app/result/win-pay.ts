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
import packsJson from "../data/packs-rules.json" with { type: "json" };
import { formatAmount } from "../ui/amount.ts";
import { bonusLabel, MATCH_WON } from "../career/payroll-bonus-words.ts";

/** One named part of a win's pay, by its payroll line's name: "Match won", "Contract fee" or a bonus ("First win of the day"). */
export type WinPart = { label: string; merit: number };
/** A win's pay: the Merit in all, the contract fee's part of it (0 without a fee), its Hands-on bonus (0 on Auto) and
 *  the parts it adds up from, Hands-on aside. */
export type WinPay = { merit: number; fee: number; handsOn: number; parts: WinPart[] };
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

/** The match's paying lines by the names the result slip gives them, Hands-on aside. */
const partsOf = (payroll: Payroll | null | undefined): WinPart[] => (payroll?.lines ?? [])
  .filter((line) => line.merit > 0 && line.id !== HANDS_ON)
  .map((line) => ({ label: line.id === "win" ? MATCH_WON : bonusLabel(line) ?? line.id, merit: line.merit }));

/** A won match's pay and its fee, added up as the result adds them. */
export function winPayOf(match: Payroll | null | undefined, fee: Payroll | null | undefined): WinPay {
  const paidFee = fee?.eligible ? fee : null;
  const parts = [...(paidFee ? [{ label: "Contract fee", merit: paidFee.merit - handsOnOf(paidFee) }] : []), ...partsOf(match)];
  return { merit: combinePayrolls([match, paidFee])?.merit ?? 0, fee: paidFee?.merit ?? 0, handsOn: handsOnOf(match) + handsOnOf(paidFee), parts };
}

/** "100 match won + 50 first win of the day": a win's parts in small words, or null when it is one part, or when its parts do
 *  not add up to its pay (a Timesheet cap takes Merit off the whole, not off one part). */
export function winPartsWords({ merit, handsOn, parts }: Pick<WinPay, "merit" | "handsOn" | "parts">): string | null {
  if (parts.length < 2 || parts.reduce((sum, part) => sum + part.merit, 0) !== merit - handsOn) return null;
  return parts.map((part) => `${formatAmount(part.merit)} ${part.label[0].toLowerCase()}${part.label.slice(1)}`).join(" + ");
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

/** The seed a forecast's setup carries when its launch names none: any fixed number does, the pay never reads it. */
const FORECAST_SEED = 0;

/** What winning `launch` would pay now, by hand or with `control`; null without a career. Nothing is written. */
export function forecastWinPay(launch: ForecastLaunch, fee: ContractFee | null = null, control: Control | null = null, store: Door = careerStore): WinPay | null {
  const state = store.get().state;
  if (!state) return null;
  // A career in Open Dojo plays the full catalog on loan, which pays nothing: its table is no career table.
  // A forecast deals nothing: a fixed seed, never a fresh draw, so showing a win's pay (on the Play page, as it renders)
  // takes no number from Math.random, which the duel that follows deals from. What a win pays does not depend on it.
  const dealt = { ...launch, seed: launch.seed ?? FORECAST_SEED };
  const setup = { ...matSetup(dealt, { rulesVersion: "", table: {}, difficulty: launch.difficulty ?? "" }), ...(launch.career && !state.openDojo ? { career: true } : {}) };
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
  return winPayShown(launch, fee, store)?.line ?? null;
}

/** A win as a setup card shows it: the line, the pay it names, and that pay's parts in words (winPartsWords). */
export type ShownWin = { line: string; pay: WinPay; parts: string | null };
const shown = (line: string, pay: WinPay): ShownWin => ({ line, pay, parts: winPartsWords(pay) });

/** The line and the pay it names (Auto you watch, or by hand where Auto would not be paid), for a card that shows both. */
export function winPayShown(launch: ForecastLaunch, fee: ContractFee | null = null, store: Door = careerStore): ShownWin | null {
  const hand = forecastWinPay(launch, fee, null, store);
  if (!hand || hand.merit <= 0) return null;
  const watched = forecastWinPay(launch, fee, WATCHED_AUTO, store);
  if (!watched || watched.merit <= 0) return shown(`A win pays ${winPayWords(hand)}.`, hand);
  const bonus = hand.handsOn > 0 ? ` Play it yourself for a Hands-on bonus of about +${formatAmount(hand.handsOn)}.` : "";
  return shown(`A win pays ${winPayWords(watched)}.${bonus}`, watched);
}

/** Quick Duel's win at its setup: the player's fighter at `difficulty`, on their own career table. */
export const quickDuelWin = (fighterId: string, difficulty: string, store: Door = careerStore) =>
  winPayShown({ mode: "quick-duel", fighterId, opponentId: fighterId, difficulty, career: true }, null, store);
/** Quick Duel's line at its setup (quickDuelWin's line). */
export const quickDuelWinLine = (fighterId: string, difficulty: string, store: Door = careerStore) => quickDuelWin(fighterId, difficulty, store)?.line ?? null;
