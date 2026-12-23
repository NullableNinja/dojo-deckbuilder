// One "today" for every daily (docs/cleanup/plan.md §2.5): the player's local calendar day. The Job Board, the Daily
// Bout and the Today checklist all turn over at the player's own midnight, and each is seeded by the date alone, so
// everyone on the same calendar date gets the same board and the same bout. Framework-free, so Node tests read it.

const DAY_MS = 86_400_000;

// The pure filed-day rules live with the career, which keeps the latest day (app/career/filed-day.ts).
import { calendarDay, dayStart, filedDate, laterDay } from "../career/career.ts";
import { reportAudit } from "../platform/internal-audit.ts";
import { defineRecord } from "../platform/save-record.ts";
import { saveKey } from "../platform/save-manifest.ts";

export { dayStart, filedDate, laterDay };

let floorSource: () => string | null | undefined = () => null;
let sessionFloor: string | null = null;
let visitFloor: string | null = null;
/** Where the latest day filed is kept (the browser's career store registers itself; app/career/career.ts). */
export function setDayFloor(source: () => string | null | undefined) { floorSource = source; visitFloor = laterDay(source(), null); }
/** The latest day filed as this visit found it, before anything this visit filed or read (the away clock's floor). */
export const visitStartFloor = () => visitFloor;
/** The latest day filed: the career's or this visit's, whichever is later. */
export const dayFloor = () => laterDay(sessionFloor, floorSource());

/**
 * The latest calendar day this device's own clock has reached: a device-only record, so a later day merged in from
 * another device (whose clock may run ahead) never counts as this device's.
 */
const ownDayRecord = defineRecord<string | null>({ label: "device day record", key: saveKey("paper-fu-own-latest-day-v1"), version: 1, parse: (value) => (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : null), empty: () => null });
let ownDayCache: string | null | undefined;
const ownDay = () => (ownDayCache === undefined ? (ownDayCache = ownDayRecord.read()) : ownDayCache);
function noteOwnDay(day: string) {
  if (laterDay(ownDay(), day) === ownDay()) return;
  ownDayCache = day;
  ownDayRecord.write(day);
}

/** Calendar days of drift a clock may show without being a rollback: travel west and an honest clock fix stay silent. */
const ROLLBACK_DAYS = 2;
const dayCount = (day: string) => { const [year, month, date] = day.split("-").map(Number); return Math.round(Date.UTC(year, month - 1, date) / DAY_MS); };
/** Whether `now` sits at least ROLLBACK_DAYS calendar days before the latest day this device's own clock reached. */
export const clockRolledBack = (now: Date, own: string | null) => Boolean(own) && dayCount(calendarDay(now)) <= dayCount(own!) - ROLLBACK_DAYS;

/**
 * Runs `build` and then puts back the day state this module keeps (the visit's floor and the device's own latest day),
 * for a Node probe that builds a later day's bout at a pinned clock (scripts/probes/a11y-states.mjs): the pinned day
 * must not become the process's own today, or a later build would read a future floor.
 */
export function keepingDayState<T>(build: () => T): T {
  const kept = { sessionFloor, visitFloor, ownDayCache, ownRecord: ownDayRecord.read() };
  try { return build(); }
  finally {
    sessionFloor = kept.sessionFloor; visitFloor = kept.visitFloor; ownDayCache = kept.ownDayCache;
    if (kept.ownRecord === null) ownDayRecord.clear(); else ownDayRecord.write(kept.ownRecord);
  }
}

/** Today as the daily gates read it: the clock, never earlier than the latest day filed. Remembered for this visit. */
export function filedToday(): Date {
  const now = new Date(), floor = dayFloor();
  if (clockRolledBack(now, ownDay())) reportAudit("audit-clock-rollback");
  else noteOwnDay(calendarDay(now));
  const date = filedDate(now, floor);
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
