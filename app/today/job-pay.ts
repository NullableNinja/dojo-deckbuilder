// What the Job Board pays besides each contract's fee: the full-board bonus for clearing a day's three contracts, a met
// bonus clause and the punch card's prize. All are idea pay rules (content/packs.json earnRules.ideas, rules
// `job-board-full-board`, `job-board-bonus-clause` and `job-board-punch-card`), read through the one earn-rule reader (engine/economy/earn-rules.mjs). While the punch-card
// rule is off, the prize is the older earnRules.jobBoard.punchCard. Framework-free, so Node tests read it.
import packs from "../data/packs-rules.json" with { type: "json" };
import { ideaPay, ideaRule } from "../../engine/economy/earn-rules.mjs";

/** A grant as packs.json writes it: a count per wallet currency ({ "merit": 40 }, { "foil-sheet": 1 }). */
export type Grant = Record<string, number>;
type GrantReward = { kind: string; count: number };
type JobBoardRules = { punchCard?: Grant & { label?: string }; fees?: Record<string, Grant> };

const EARN = packs.earnRules as Record<string, unknown>;
const RULES = (EARN.jobBoard ?? {}) as JobBoardRules;
const FULL_BOARD_RULE = "job-board-full-board";
const PUNCH_CARD_RULE = "job-board-punch-card";
export const BONUS_CLAUSE_RULE = "job-board-bonus-clause";
const MERIT = packs.levelTrack.currency;
const NAMES = new Map(packs.earnRules.currencies.map((currency) => [currency.id, currency]));

/** A grant's counts, dropping labels and zeros. A bare number is Merit. */
export function grantOf(value: unknown): Grant {
  if (typeof value === "number") return value > 0 ? { [MERIT]: value } : {};
  if (!value || typeof value !== "object") return {};
  return Object.fromEntries(Object.entries(value).filter(([, count]) => typeof count === "number" && count > 0)) as Grant;
}
export const rewardsOf = (grant: Grant): GrantReward[] => Object.entries(grant).map(([kind, count]) => ({ kind, count }));

/** A grant in words: "40 Merit", "a Foil Sheet", "5 Booster Tickets + 1 Ticket Stub". */
export function grantWords(grant: Grant, none = "nothing yet") {
  const words = Object.entries(grant).map(([kind, count]) => {
    const currency = NAMES.get(kind) as { name?: string; plural?: string } | undefined;
    const name = currency?.name ?? kind;
    if (kind === MERIT) return `${count} ${name}`;
    return count === 1 ? `a ${name}` : `${count} ${currency?.plural ?? `${name}s`}`;
  });
  return words.join(" + ") || none;
}

export const feeLabel = (tier: string) => grantWords(grantOf(RULES.fees?.[tier]), "No fee");

/** The full-board bonus: the idea rule's grants, empty while the rule is off. */
export const FULL_BOARD_BONUS = grantOf(ideaPay(EARN, FULL_BOARD_RULE));
/** What a met bonus clause pays: the idea rule's grants, empty while the rule is off. */
export const BONUS_CLAUSE_PAY = grantOf(ideaPay(EARN, BONUS_CLAUSE_RULE));
/**
 * Whether only a bout fought by hand earns the bonus clause (the rule's `byHandOnly`). Owner, Dec 17 ("STOP PENALIZING
 * AUTO"): off, so a clause Auto meets pays too; it still pays only with the fee, once per contract per day.
 */
export const BONUS_CLAUSE_BY_HAND_ONLY = (ideaRule(EARN, BONUS_CLAUSE_RULE) as { byHandOnly?: boolean } | null)?.byHandOnly === true;
/** The punch card's prize: the idea rule's grants when it is on, else earnRules.jobBoard.punchCard. */
export const PUNCH_PRIZE = grantOf(ideaRule(EARN, PUNCH_CARD_RULE) ? ideaPay(EARN, PUNCH_CARD_RULE) : RULES.punchCard ?? {});
/** Receipt ids: a day's full board pays once, a contract's bonus clause once per posted day, a punch card once (the id earlier punch cards were filed under). */
export const fullBoardReceipt = (day: string) => `full-board:${day}`;
export const bonusClauseReceipt = (day: string, contractId: string) => `job-bonus:${day}:${contractId}`;
export const punchCardReceipt = (card: number) => `punch-card:${card}`;
