// What Today deals on a local day (docs/cleanup/plan.md §2.6): the Contract of the Day is the Daily Bout on weekdays and
// the Night Shift on Saturdays and Sundays (moved from Story Mode, not deleted). The Daily Bout's streak is untouched:
// the bout is still on offer every day, so a weekend never breaks it. Framework-free, so Node tests read it.
import { localDay } from "./local-day.ts";

export type ContractOfTheDay = "daily-bout" | "night-shift";

/** Saturday and Sunday, in the player's own calendar. */
export const isNightShiftDay = (date: Date) => date.getDay() === 0 || date.getDay() === 6;

/** The next shift opens at the start of the next local weekend day. */
export function nextNightShiftDate(from: Date): Date {
  const next = new Date(from.getFullYear(), from.getMonth(), from.getDate() + 1);
  while (!isNightShiftDay(next)) next.setDate(next.getDate() + 1);
  return next;
}

/** The day's headline contract; `nightShiftOpen` is false while Story Mode is still closed to this player. */
export const contractOfTheDay = (date: Date, nightShiftOpen = true): ContractOfTheDay => (nightShiftOpen && isNightShiftDay(date) ? "night-shift" : "daily-bout");

/** The Night Shift days ("YYYY-MM-DD") among the `span` days ending on `from`, newest first: the archive's nights. */
export function recentNightShiftDays(from: Date, span = 14): string[] {
  return Array.from({ length: span }, (_, back) => new Date(from.getFullYear(), from.getMonth(), from.getDate() - back)).filter(isNightShiftDay).map((date) => localDay(date));
}
