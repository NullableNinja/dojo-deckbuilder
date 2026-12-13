// The filed day: a device clock set back must never reopen a day that was already filed (a second first-win bonus, a
// second Card of the Day, a fresh set of Quarterly attempts). Every daily gate reads "today" as max(the calendar day,
// the latest day filed): the career keeps that latest day (CareerState.latestDay) and app/today/local-day.ts remembers
// the latest a visit has seen. An honest player never notices; a clock moved forward and back again only means a day's
// extra is not paid twice. Pure and framework-free.

const pad = (value: number) => String(value).padStart(2, "0");
/** "2026-12-05": the local calendar date of `date`. */
export const calendarDay = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** The later of two "YYYY-MM-DD" days (either may be missing). */
export const laterDay = (left: string | null | undefined, right: string | null | undefined): string | null => {
  const days = [left, right].filter((day): day is string => typeof day === "string" && DAY_PATTERN.test(day));
  return days.length ? days.reduce((later, day) => (day > later ? day : later)) : null;
};
/** Local midnight at the start of a "YYYY-MM-DD" day, in milliseconds. */
export const dayStart = (day: string) => { const [year, month, date] = day.split("-").map(Number); return new Date(year, month - 1, date).getTime(); };

/**
 * `now` unless the latest day filed (`floor`) is later than now's calendar day: then midday of that day, so every
 * day-keyed gate keyed off it (local day, day number, ISO week) reads the floor day.
 */
export function filedDate(now: Date, floor: string | null | undefined): Date {
  const today = calendarDay(now);
  const latest = laterDay(today, floor);
  if (!latest || latest === today) return now;
  const [year, month, date] = latest.split("-").map(Number);
  return new Date(year, month - 1, date, 12);
}
