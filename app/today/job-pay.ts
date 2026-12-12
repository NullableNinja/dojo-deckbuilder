// What the Job Board pays besides each contract's fee (content/packs.json earnRules.jobBoard): the full-board bonus for
// clearing a day's three contracts, and the punch card's prize. Both are read with an off default, so the board runs
// before the earn rules name them. Framework-free, so Node tests read it.
import packs from "../../content/packs.json" with { type: "json" };

/** A grant as packs.json writes it: a count per wallet currency ({ "merit": 40 }, { "foil-sheet": 1 }). */
export type Grant = Record<string, number>;
export type GrantReward = { kind: string; count: number };
type JobBoardRules = { fullBoard?: number | Grant; punchCard?: Grant & { label?: string } };

const RULES = ((packs.earnRules as Record<string, unknown>).jobBoard ?? {}) as JobBoardRules;
const MERIT = packs.levelTrack.currency;
const NAMES = new Map(packs.earnRules.currencies.map((currency) => [currency.id, currency]));
// The engine's punch-card line (applyPunchCard) pays these; any other currency is granted as event rewards.
const LINE_CURRENCIES = new Set([MERIT, "booster-ticket", "ticket-stub"]);

/** A grant's counts, dropping labels and zeros. A bare number is Merit. */
export function grantOf(value: unknown): Grant {
  if (typeof value === "number") return value > 0 ? { [MERIT]: value } : {};
  if (!value || typeof value !== "object") return {};
  return Object.fromEntries(Object.entries(value).filter(([, count]) => typeof count === "number" && count > 0)) as Grant;
}
export const rewardsOf = (grant: Grant): GrantReward[] => Object.entries(grant).map(([kind, count]) => ({ kind, count }));
/** True when the engine's own punch-card line pays every currency in the grant. */
export const paidAsLine = (grant: Grant) => Object.keys(grant).every((kind) => LINE_CURRENCIES.has(kind));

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

/** The full-board bonus (earnRules.jobBoard.fullBoard): empty until the earn rules set it. */
export const FULL_BOARD_BONUS = grantOf(RULES.fullBoard ?? 0);
/** The punch card's prize (earnRules.jobBoard.punchCard). */
export const PUNCH_PRIZE = grantOf(RULES.punchCard ?? {});
/** Receipt ids: a day's full board pays once, a punch card once (the id the engine's punch-card line uses). */
export const fullBoardReceipt = (day: string) => `full-board:${day}`;
export const punchCardReceipt = (card: number) => `punch-card:${card}`;
