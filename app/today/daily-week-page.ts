// The Daily Bout's weekly binder page (case study proposal 11; docs/decisions/daily-bout-week-page.md): this week's
// pockets, Monday to Sunday, each filled when the career was paid that day's Daily card (the `daily-bout:<day>`
// receipt), and what a certified page pays. Certifying itself is app/today/daily-week-certify.ts. The earn rule's
// `enabled` is the page's switch: off, the desk mounts nothing. Loaded with the desk only. Framework-free.
import packs from "../../content/packs.json" with { type: "json" };
import { ideaPay, ideaRule } from "../../engine/economy/earn-rules.mjs";
import { DAY_MS } from "./daily-bout.ts";
import { dailyChallenge, dailyReceiptId, rotationSpan } from "./daily-challenge.ts";
import { filedDays, WEEK_PAGE, weekDays, weekReceiptId, weekStart, type Paid } from "./daily-week-certify.ts";

const EARN = packs.earnRules as Record<string, unknown>;

/** Whether the weekly page is switched on (its earn rule is enabled). */
export const weekPageOn = (earnRules: Record<string, unknown> = EARN) => ideaRule(earnRules, WEEK_PAGE.earnRule) !== null;
/** What a certified page pays, as packs.json writes it; empty while the rule is off. */
export const weekPageReward = (earnRules: Record<string, unknown> = EARN) => ideaPay(earnRules, WEEK_PAGE.earnRule) as Record<string, number>;

/** "Mon", "Tue", ...: a pocket's day (Daily days are UTC-dated calendar days). */
export const weekdayLabel = (day: number) => new Date(day * DAY_MS).toLocaleDateString(undefined, { weekday: "short", timeZone: "UTC" });

export type PocketState = "filed" | "missed" | "today" | "ahead";
export type Pocket = { day: number; state: PocketState; card: string | null };
export type WeekPage = { start: number; pockets: Pocket[]; filed: number; certifyAt: number; certified: boolean };

/**
 * The page for the week holding `today`. A pocket names its card once the day has come (a day ahead stays blank, so
 * the page never spoils a coming bout); a past day whose card was not earned is "missed".
 */
export function readWeekPage(paid: Paid, today: number): WeekPage {
  const start = weekStart(today);
  const pockets = weekDays(start).map((day): Pocket => {
    const state: PocketState = paid(dailyReceiptId(day)) ? "filed" : day < today ? "missed" : day === today ? "today" : "ahead";
    return { day, state, card: state === "ahead" ? null : dailyChallenge(day).card.name };
  });
  return { start, pockets, filed: filedDays(paid, start), certifyAt: WEEK_PAGE.certifyAt, certified: paid(weekReceiptId(start)) };
}

/** The day a card next comes round in the rotation (every card returns within one full turn of it). */
export function nextTurn(day: number) {
  const card = dailyChallenge(day).card.catalogId;
  const { days } = rotationSpan();
  for (let next = day + 1; next <= day + days; next += 1) if (dailyChallenge(next).card.catalogId === card) return next;
  return day + days;
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

/**
 * How long until a missed card is back, in plain words worked out from the real wait: "12 days", "5 months",
 * "1.5 years". A card can come back within weeks or after nearly three years, so no fixed phrase is right.
 */
export function returnWords(from: number, to: number) {
  const days = to - from;
  if (days < 60) return plural(days, "day");
  if (days < 365) return plural(Math.round(days / 30.44), "month");
  const years = Math.round((days / 365.25) * 2) / 2;
  return `${years} ${years === 1 ? "year" : "years"}`;
}

/** The whole rotation's length in days: every card's turn comes round within it. */
export const rotationDays = () => rotationSpan().days;
