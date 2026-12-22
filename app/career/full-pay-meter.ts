// Auto's full pay today (content/packs.json earnRules.fullPay; engine/economy/full-pay.mjs), for the screens that let
// Auto play an open-ended mode (the Corporate Ladder, Quick Duel, Boss Blitz): how much of the day's full pay is left,
// in Merit (lead, Dec 22: honest, never a clock). Told positively (the owner found "Auto pays X%" demeaning): what is
// left while there is some, and once it is used up, that Auto is still earning Merit. Framework-free, so tests read it.
import { calendarDay, filedDate } from "./filed-day.ts";
import { careerStore, economy, type CareerState } from "./career.ts";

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
  const merit = `${status.left.toLocaleString("en-US")} Merit`;
  return status.ticketsSpent ? `Full pay today: ${merit} left` : `Full pay today: ${merit} · ${status.ticketsLeft} ${status.ticketsLeft === 1 ? "ticket" : "tickets"} left`;
}
