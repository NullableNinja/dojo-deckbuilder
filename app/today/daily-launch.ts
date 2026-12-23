// The Daily Bout's launch hand-off: the day's challenge (app/today/daily-challenge.ts) on the daily table, from the
// challenge's starting position. Home pictures the day's fighters from daily-roster and the lazy challenge hook.
import { dailyChallenge, type DailyChallenge } from "./daily-challenge.ts";
import { dailyEvent, dailyLaunchRequest } from "./daily-launch-request.ts";
import { withMatchTable } from "../result/match-tables";
import { activityIsSaved, openActivityBout } from "./event-handoff.ts";
import { localDayNumber } from "./local-day.ts";

export { fighterById, fighterName, type Fighter } from "./daily-roster.ts";

/** Today's bout (by the filed clock): the day's challenge. */
export const todaysBout = (day = localDayNumber()) => dailyChallenge(day);

export function dailyBoutAction(bout: DailyChallenge, practice: boolean) {
  return activityIsSaved(dailyEvent(bout, practice)) ? "Resume today's bout" : practice ? "Retry for the card" : "Fight";
}

/**
 * Queue the challenge's table and starting position, or continue the exact saved issue. Resolves once the table builder
 * has loaded: true when the bout opened, false when the player kept a saved match instead (the launch button is offered
 * again). A failed load shows its own notice and never resolves.
 */
export function launchDailyBout(bout: DailyChallenge = todaysBout(), practice = false, from = "#today/daily"): Promise<boolean> {
  return new Promise((opened) => withMatchTable((matchTable) => { opened(openActivityBout(dailyLaunchRequest(bout, practice, from, matchTable))); }));
}
