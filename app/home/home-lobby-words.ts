// The words on Home's lobby (design study W2-03): the resource strip's packs chip and each "Today's work" medallion's
// state. Pure, for tests.
import { dailyNumber } from "../today/daily-bout.ts";

/** The packs chip's label under its count: packs to open at the counter, or tickets saved until the level that opens it. */
export function packChipLabel(tickets: number, packsAt: number | null): string | null {
  if (tickets <= 0) return null;
  if (packsAt !== null) return `${tickets === 1 ? "ticket" : "tickets"} · opens L${packsAt}`;
  return `${tickets === 1 ? "pack" : "packs"} to open`;
}

/** The Daily Bout's state: once today's result is filed, when the next one opens. */
export const dailyState = (today: number, filed: boolean) => filed ? `Back tomorrow · Bout #${dailyNumber(today + 1)}` : `Bout #${dailyNumber(today)}`;

/** The Job Board's state: the contracts still open today. */
export const jobsState = (open: number) => open ? `${open} ${open === 1 ? "job" : "jobs"} left` : "All done today";

/** The Quarterly Review's state: today's tries, else back tomorrow. */
export const reviewState = (left: number) => left ? `${left} ${left === 1 ? "try" : "tries"} left` : "Back tomorrow";
