// The Daily Bout's weekly binder page (case study proposal 11; docs/decisions/daily-bout-week-page.md). Each card a
// player earns from the Daily Bout (the `daily-bout:<day>` receipt, app/today/daily-reward.ts) fills the pocket for its
// day, Monday to Sunday. Filing `certifyAt` of the `pockets` certifies the page once a week through the one reward door
// (careerStore.fileIdeaPay, the earn rule content/daily-bout.json weekPage names). That rule's `enabled` is the page's
// switch: off, nothing is shown and nothing is paid. Framework-free, so Node tests hand in what was paid.
import config from "../../content/daily-bout.json" with { type: "json" };
import packs from "../../content/packs.json" with { type: "json" };
import { ideaPay, ideaRule } from "../../engine/economy/earn-rules.mjs";
import type { Payroll } from "../career/career.ts";
import { DAY_MS } from "./daily-bout.ts";
import { dailyChallenge, dailyReceiptId, rotationSpan } from "./daily-challenge.ts";

const PAGE = config.weekPage;
const EARN = packs.earnRules as Record<string, unknown>;

/** Whether the weekly page is switched on (its earn rule is enabled). */
export const weekPageOn = (earnRules: Record<string, unknown> = EARN) => ideaRule(earnRules, PAGE.earnRule) !== null;
/** What a certified page pays, as packs.json writes it; empty while the rule is off. */
export const weekPageReward = (earnRules: Record<string, unknown> = EARN) => ideaPay(earnRules, PAGE.earnRule) as Record<string, number>;

/** The Monday that starts a day's week (day 0, 1 January 1970, was a Thursday). */
export const weekStart = (day: number) => day - ((day + 3) % 7);
/** The receipt a week's page is certified under: once per week, for good. */
export const weekReceiptId = (start: number) => `${PAGE.earnRule}:${start}`;
/** "Mon", "Tue", ...: a pocket's day, in the player's own calendar day (Daily days are UTC-dated calendar days). */
export const weekdayLabel = (day: number) => new Date(day * DAY_MS).toLocaleDateString(undefined, { weekday: "short", timeZone: "UTC" });

export type PocketState = "filed" | "missed" | "today" | "ahead";
export type Pocket = { day: number; state: PocketState; card: string | null };
export type WeekPage = { start: number; pockets: Pocket[]; filed: number; certifyAt: number; certified: boolean };

/** Whether a receipt id was paid on this career. */
type Paid = (receiptId: string) => boolean;

/**
 * The page for the week holding `today`. A pocket names its card once the day has come (a day ahead stays blank, so
 * the page never spoils a coming bout); a past day whose card was not earned is "missed".
 */
export function readWeekPage(paid: Paid, today: number): WeekPage {
  const start = weekStart(today);
  const pockets = Array.from({ length: PAGE.pockets }, (_, index): Pocket => {
    const day = start + index;
    const state: PocketState = paid(dailyReceiptId(day)) ? "filed" : day < today ? "missed" : day === today ? "today" : "ahead";
    return { day, state, card: state === "ahead" ? null : dailyChallenge(day).card.name };
  });
  const filed = pockets.filter((pocket) => pocket.state === "filed").length;
  return { start, pockets, filed, certifyAt: PAGE.certifyAt, certified: paid(weekReceiptId(start)) };
}

/** The career the page files to: what it has been paid, and the one reward door. */
export type WeekPageCareer = { wasPaid: Paid; fileIdeaPay: (ruleId: string, receiptId: string, usage: { card?: string }) => Payroll };

/**
 * Certify the week holding `day` once its page reaches `certifyAt`: paid once per week through the reward door, which
 * pays nothing while the rule is off. Null when the page is not full enough or was already certified.
 */
export function certifyWeekPage(career: WeekPageCareer, day: number): Payroll | null {
  const page = readWeekPage(career.wasPaid, day);
  if (page.certified || page.filed < page.certifyAt) return null;
  return career.fileIdeaPay(PAGE.earnRule, weekReceiptId(page.start), {});
}

/** The day a card next comes round in the rotation (every card returns within one full turn of it). */
export function nextTurn(day: number) {
  const card = dailyChallenge(day).card.catalogId;
  const { days } = rotationSpan();
  for (let next = day + 1; next <= day + days; next += 1) if (dailyChallenge(next).card.catalogId === card) return next;
  return day + days;
}

/** "about 2.3 years": how far off a day is, in plain words for a missed card's return. */
export function yearsAway(from: number, to: number) {
  const years = Math.round(((to - from) / 365.25) * 10) / 10;
  return years >= 1 ? `about ${years} ${years === 1 ? "year" : "years"}` : `${to - from} days`;
}

/** The whole rotation's length in days: every card's turn comes round within it. */
export const rotationDays = () => rotationSpan().days;
