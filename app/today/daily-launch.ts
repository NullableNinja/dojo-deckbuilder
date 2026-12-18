// The Daily Bout's launch hand-off: the day's challenge (app/today/daily-challenge.ts) on the daily table, from the
// challenge's starting position. Home pictures the day's fighters from daily-roster and the lazy challenge hook.
import { DAILY_DIFFICULTY, dayLabel } from "./daily-bout.ts";
import { challengeStart, challengeTable, dailyChallenge, type DailyChallenge } from "./daily-challenge.ts";
import { OFFERS_AUTO } from "../play/launch-queue.ts";
import { withMatchTable } from "../result/match-tables";
import { activityIsSaved, openActivityBout } from "./event-handoff.ts";
import { localDayNumber } from "./local-day.ts";

export { fighterById, fighterName, type Fighter } from "./daily-roster.ts";

/** Today's bout (by the filed clock): the day's challenge. */
export const todaysBout = (day = localDayNumber()) => dailyChallenge(day);

/** Keep the same issue number and official/practice state when a Daily leaves its desk; the strip names the challenge. */
export function dailyEvent(bout: DailyChallenge, practice: boolean, from = "#today/daily") {
  return {
    kind: "daily", day: bout.day, from, ...(practice ? { practice: true as const } : {}),
    context: { title: `Daily Bout #${bout.number}`, badge: practice ? "Practice" : "Official bout", facts: [{ label: dayLabel(bout.day), value: bout.type.name }, { label: "Card", value: bout.card.name }] },
  };
}

export function dailyBoutAction(bout: DailyChallenge, practice: boolean) {
  return activityIsSaved(dailyEvent(bout, practice)) ? "Resume today's bout" : practice ? "Retry the challenge" : "Take the challenge";
}

/** Queue the challenge's table and starting position, or continue the exact saved issue. */
export function launchDailyBout(bout: DailyChallenge = todaysBout(), practice = false, from = "#today/daily") {
  withMatchTable((matchTable) => {
    openActivityBout({ mode: "quick-duel", fighterId: bout.fighterId, opponentId: bout.opponentId, seed: bout.seed, table: matchTable("daily", challengeTable(bout)), position: challengeStart(bout), difficulty: DAILY_DIFFICULTY, event: dailyEvent(bout, practice, from), auto: OFFERS_AUTO });
  });
}
