// The Daily Bout's launch hand-off. Home uses daily-roster directly for its match preview.
import { DAILY_DIFFICULTY, dayLabel, type DailyBout } from "./daily-bout.ts";
import { dailyFormat, dailyTableFor } from "./quota-contract.ts";
import { OFFERS_AUTO } from "../play/launch-queue.ts";
import { withMatchTable } from "../result/match-tables";
import { activityIsSaved, openActivityBout } from "./event-handoff.ts";
import { todaysBout } from "./daily-roster.ts";

export { fighterById, fighterName, todaysBout, type Fighter } from "./daily-roster.ts";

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

