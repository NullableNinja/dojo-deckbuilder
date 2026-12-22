// Auto's full pay today (content/packs.json earnRules.fullPay; engine/economy/full-pay.mjs), for the screens that let
// Auto play an open-ended mode (the Corporate Ladder, Quick Duel, Boss Blitz): how much of the day's full pay is left,
// in plain words. Told positively (lead, Dec 22: the owner found "Auto pays X%" demeaning): time left while there is
// some, and once it is used up, that Auto is still earning Merit. Framework-free, so Node tests read it.
import { calendarDay, filedDate } from "./filed-day.ts";
import { careerStore, economy, type CareerState } from "./career.ts";

export type FullPayStatus = { allowance: number; used: number; left: number; minutesLeft: number; spent: boolean };
type FullPayReader = { fullPay?: (state: CareerState, day: string | null) => FullPayStatus };

/** Today's full-pay allowance for a career, or null without a career or without full-pay rules. */
export function fullPayToday(now: () => Date = () => new Date()): FullPayStatus | null {
  const { state } = careerStore.get();
  const read = (economy as unknown as FullPayReader).fullPay;
  return state && read ? read(state, calendarDay(filedDate(now(), state.latestDay))) : null;
}

/** "2h 10m", "45m": minutes of hand play, as the meter says them. */
export function hoursAndMinutes(minutes: number) {
  const whole = Math.max(0, Math.floor(minutes));
  const hours = Math.floor(whole / 60);
  return hours ? `${hours}h ${String(whole % 60).padStart(2, "0")}m` : `${whole}m`;
}

/** The meter's words: "Full pay today: 2h 10m left", or once it is used up, "Bonus pay used up for today — still earning Merit." */
export function fullPayWords(status: FullPayStatus | null) {
  if (!status) return null;
  return status.spent ? "Bonus pay used up for today — still earning Merit." : `Full pay today: ${hoursAndMinutes(status.minutesLeft)} left`;
}
