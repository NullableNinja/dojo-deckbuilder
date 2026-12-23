// Auto's full pay today (content/packs.json earnRules.fullPay; engine/economy/full-pay.mjs), for the screens that let
// Auto play an open-ended mode (the Corporate Ladder, Quick Duel, Boss Blitz): how much of the day's full pay is left,
// in Merit (lead, Dec 22: honest, never a clock). Told positively (the owner found "Auto pays X%" demeaning): what is
// left while there is some, and once it is used up, that Auto is still earning Merit. Framework-free, so tests read it.
import { calendarDay, filedDate } from "./filed-day.ts";
import { careerStore, economy, type CareerState } from "./career.ts";
import { boundedByContent } from "../../engine/economy/full-pay.mjs";
import { formatAmount } from "../ui/amount.ts";

export type FullPayStatus = { allowance: number; used: number; left: number; spent: boolean; ticketsLeft: number; ticketsSpent: boolean };
type FullPayReader = { fullPay?: (state: CareerState, day: string | null) => FullPayStatus };

/** Today's full-pay allowance for a career, or null without a career or without full-pay rules. */
export function fullPayToday(now: () => Date = () => new Date()): FullPayStatus | null {
  const { state } = careerStore.get();
  const read = (economy as unknown as FullPayReader).fullPay;
  return state && read ? read(state, calendarDay(filedDate(now(), state.latestDay))) : null;
}

/**
 * The meter's words: "Full pay today: 4,170 Merit · 9 tickets left" (lead, Dec 22: both, briefly), "Full pay today:
 * 4,170 Merit left" once its tickets are used, or once it is all used, "Bonus pay used up for today — still earning Merit."
 */
export function fullPayWords(status: FullPayStatus | null) {
  if (!status) return null;
  if (status.spent) return "Bonus pay used up for today — still earning Merit.";
  const merit = `${formatAmount(status.left)} Merit`;
  return status.ticketsSpent ? `Full pay today: ${merit} left` : `Full pay today: ${merit} · ${status.ticketsLeft} ${status.ticketsLeft === 1 ? "ticket" : "tickets"} left`;
}

/**
 * The share of hand pay Auto on a match of this event kind earns now, for the mat's running estimate: in full in the
 * modes bounded by their content and while today's full pay lasts, as the payroll routes it (engine/economy/full-pay.mjs
 * payRouted); past it, the base rules' Auto share (Codex on #544). `today`: the career's allowance (fullPayToday).
 */
export function autoMeritShareNow(event: string | null | undefined, today: FullPayStatus | null = fullPayToday()) {
  const fullPay = (economy.packs.earnRules as unknown as { fullPay?: { boundedEvents: string[] } }).fullPay;
  if (!fullPay) return economy.autoMeritShare(event);
  if (boundedByContent(fullPay, event)) return 1;
  return today && !today.spent ? 1 : economy.autoMeritShare(event);
}
