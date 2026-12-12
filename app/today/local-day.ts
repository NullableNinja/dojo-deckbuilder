// One "today" for every daily (docs/cleanup/plan.md §2.5): the player's local calendar day. The Job Board, the Daily
// Bout and the Today checklist all turn over at the player's own midnight, and each is seeded by the date alone, so
// everyone on the same calendar date gets the same board and the same bout. Framework-free, so Node tests read it.

const DAY_MS = 86_400_000;
const pad = (value: number) => String(value).padStart(2, "0");

/** "2026-12-05": the local calendar date of `date`. */
export const localDay = (date = new Date()) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

/** The local calendar date of `now` as a day count since 1970-01-01 (the Daily Bout numbers its days this way). */
export const localDayNumber = (now = Date.now()) => { const date = new Date(now); return Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS); };

/** Milliseconds from `now` to the next local midnight, when every daily turns over. */
export const untilLocalMidnight = (now = Date.now()) => { const date = new Date(now); return new Date(date.getFullYear(), date.getMonth(), date.getDate() + 1).getTime() - now; };
