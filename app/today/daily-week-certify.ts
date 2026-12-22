// Certifying the Daily Bout's weekly binder page (docs/decisions/daily-bout-week-page.md): the part the Daily's reward
// path runs after filing a card (app/today/daily-reward.ts), kept apart from the page's words and pockets
// (app/today/daily-week-page.ts) so the mat, which files Daily results, carries only this. A week is Monday to Sunday;
// filing `certifyAt` of its days' cards certifies it once, through the one reward door, under the earn rule
// content/daily-bout.json weekPage names (which pays nothing while it is off). Framework-free.
import config from "../../content/daily-bout.json" with { type: "json" };
import type { Payroll } from "../career/career.ts";
import { dailyReceiptId } from "./daily-challenge.ts";

/** The page's rule and threshold (content/daily-bout.json weekPage). A calendar week is always seven days. */
export const WEEK_PAGE = config.weekPage;
export const WEEK_DAYS = 7;

/** The Monday that starts a day's week (day 0, 1 January 1970, was a Thursday). */
export const weekStart = (day: number) => day - ((day + 3) % 7);
/** The week's days, Monday to Sunday. */
export const weekDays = (start: number) => Array.from({ length: WEEK_DAYS }, (_, index) => start + index);
/** The receipt a week's page is certified under: once per week, for good. */
export const weekReceiptId = (start: number) => `${WEEK_PAGE.earnRule}:${start}`;

/** Whether a receipt id was paid on this career. */
export type Paid = (receiptId: string) => boolean;
/** How many of the week's day cards were filed. */
export const filedDays = (paid: Paid, start: number) => weekDays(start).filter((day) => paid(dailyReceiptId(day))).length;

/** The career the page files to: what it has been paid, and the one reward door. */
export type WeekPageCareer = { wasPaid: Paid; fileIdeaPay: (ruleId: string, receiptId: string, usage: { card?: string }) => Payroll };

/**
 * Certify the week holding `day` once its page reaches `certifyAt`: paid once per week through the reward door, which
 * pays nothing while the rule is off. Null when the page is not full enough or was already certified. Safe to call
 * again: after a filing, and whenever the page is read (a page switched on mid-week is certified when next seen).
 */
export function certifyWeekPage(career: WeekPageCareer, day: number): Payroll | null {
  const start = weekStart(day);
  if (career.wasPaid(weekReceiptId(start)) || filedDays(career.wasPaid, start) < WEEK_PAGE.certifyAt) return null;
  return career.fileIdeaPay(WEEK_PAGE.earnRule, weekReceiptId(start), {});
}
