// One "today" for every daily (docs/cleanup/plan.md §2.5): the player's local calendar day. The Job Board, the Daily
// Bout and the Today checklist all turn over at the player's own midnight, and each is seeded by the date alone, so
// everyone on the same calendar date gets the same board and the same bout. Framework-free, so Node tests read it.

const DAY_MS = 86_400_000;
const pad = (value: number) => String(value).padStart(2, "0");

const calendarDay = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// ---- The filed day ---------------------------------------------------------------------------------------------------
// A device clock set back must never reopen a day that was already filed (a second first-win bonus, a second Card of
// the Day, a fresh set of Quarterly attempts). Every daily gate reads "today" as max(the calendar day, the latest day
// filed): the career keeps that latest day (CareerState.latestDay) and this visit remembers the latest it has seen. An
// honest player never notices; a clock moved forward and back again only means a day's extra is not paid twice.

/** The later of two "YYYY-MM-DD" days (either may be missing). */
export const laterDay = (left: string | null | undefined, right: string | null | undefined): string | null => {
  const days = [left, right].filter((day): day is string => typeof day === "string" && DAY_PATTERN.test(day));
  return days.length ? days.reduce((later, day) => (day > later ? day : later)) : null;
};
/** Local midnight at the start of a "YYYY-MM-DD" day, in milliseconds. */
export const dayStart = (day: string) => { const [year, month, date] = day.split("-").map(Number); return new Date(year, month - 1, date).getTime(); };

/**
 * `now` unless the latest day filed (`floor`) is later than now's calendar day: then midday of that day, so every
 * day-keyed gate keyed off it (local day, day number, ISO week) reads the floor day. Pure.
 */
export function filedDate(now: Date, floor: string | null | undefined): Date {
  const today = calendarDay(now);
  const latest = laterDay(today, floor);
  if (!latest || latest === today) return now;
  const [year, month, date] = latest.split("-").map(Number);
  return new Date(year, month - 1, date, 12);
}

let floorSource: () => string | null | undefined = () => null;
let sessionFloor: string | null = null;
/** Where the latest day filed is kept (the browser's career store registers itself; app/career/career.ts). */
export function setDayFloor(source: () => string | null | undefined) { floorSource = source; }
/** The latest day filed: the career's or this visit's, whichever is later. */
export const dayFloor = () => laterDay(sessionFloor, floorSource());

/** Today as the daily gates read it: the clock, never earlier than the latest day filed. Remembered for this visit. */
export function filedToday(): Date {
  const date = filedDate(new Date(), dayFloor());
  sessionFloor = laterDay(sessionFloor, calendarDay(date));
  return date;
}
/** `filedToday()` in milliseconds. */
export const filedNow = () => filedToday().getTime();
/** The clock in milliseconds, never before the start of the latest day filed (the away clock reads this). */
export const flooredClock = (now = Date.now()) => { const floor = dayFloor(); return floor ? Math.max(now, dayStart(floor)) : now; };

/** "2026-12-05": the local calendar date of `date` (default: today as filed). */
export const localDay = (date = filedToday()) => calendarDay(date);

/** The local calendar date of `now` as a day count since 1970-01-01 (the Daily Bout numbers its days this way). */
export const localDayNumber = (now = filedNow()) => { const date = new Date(now); return Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS); };

/** Milliseconds from `now` to the next local midnight, when every daily turns over. */
export const untilLocalMidnight = (now = Date.now()) => { const date = new Date(now); return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime() - now; };
