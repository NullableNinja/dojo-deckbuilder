// The Daily Bout's launch hand-off, kept light so other pages can import it without the Daily Bout page.
import { FIGHTER_CARDS } from "../cards/card-index.ts";
import { fighterIllustrationUrl } from "../mat/fighter-art";
import { DAILY_DIFFICULTY, dailyBout, dayLabel, type DailyBout } from "./daily-bout.ts";
import { dailyFormat, dailyTableFor } from "./quota-contract.ts";
import { localDayNumber } from "./local-day.ts";
import { OFFERS_AUTO } from "../play/launch-queue.ts";
import { withMatchTable } from "../result/match-tables";
import { activityIsSaved, openActivityBout } from "./event-handoff.ts";

export type Fighter = { catalogId: string; name: string; cardType: string; flavorText?: string | null; stats?: Record<string, string | number>; image?: string | null };
const FIGHTERS: Fighter[] = FIGHTER_CARDS.filter((card) => fighterIllustrationUrl(card));
export const fighterById = new Map(FIGHTERS.map((card) => [card.catalogId, card]));

/** The fighters the Daily Bout chooses from (every Character with stage art), in catalog order. */
const DAILY_FIGHTER_IDS = FIGHTERS.map((card) => card.catalogId);
export const todaysBout = (day = localDayNumber()) => dailyBout(day, DAILY_FIGHTER_IDS);
export const fighterName = (catalogId: string) => fighterById.get(catalogId)?.name ?? "A fighter";

/** Keep the same issue number and official/practice state when a Daily leaves its desk. */
export function dailyEvent(bout: DailyBout, practice: boolean, from = "#today/daily") {
  return {
    kind: "daily", day: bout.day, from, ...(practice ? { practice: true as const } : {}),
    context: { title: `Daily Bout #${bout.number}`, badge: practice ? "Practice" : "Official bout", facts: [{ label: dayLabel(bout.day), value: dailyFormat(bout.day).label }] },
  };
}

export function dailyBoutAction(bout: DailyBout, practice: boolean) {
  return activityIsSaved(dailyEvent(bout, practice)) ? "Resume today's bout" : practice ? "Practice today's bout" : "Fight today's bout";
}

/** Queue the shared table, or continue the exact saved issue. */
export function launchDailyBout(bout: DailyBout = todaysBout(), practice = false, from = "#today/daily") {
  withMatchTable((matchTable) => {
    openActivityBout({ mode: "quick-duel", fighterId: bout.fighterId, opponentId: bout.opponentId, seed: bout.seed, table: matchTable("daily", dailyTableFor(bout.day)), difficulty: DAILY_DIFFICULTY, event: dailyEvent(bout, practice, from), auto: OFFERS_AUTO });
  });
}

