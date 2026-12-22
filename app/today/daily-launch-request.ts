// The launch request a Daily Bout sends to the mat: today's challenge, its table and starting position, and its event.
// Kept apart from the button's hand-off (app/today/daily-launch.ts) so Node tests check the very request the mat will
// check (app/play/launch-guard.ts, app/mat/mat-session.ts), not a copy of it.
import { DAILY_DIFFICULTY, dayLabel } from "./daily-bout.ts";
import { challengeStart, challengeTable, type DailyChallenge } from "./daily-challenge.ts";
import { OFFERS_AUTO } from "../play/launch-queue.ts";

type TableBuilder = <T extends ReturnType<typeof challengeTable>>(activity: "daily", table: T) => T;

/** Keep the same issue number and official/practice state when a Daily leaves its desk; the strip names the challenge. */
export function dailyEvent(bout: DailyChallenge, practice: boolean, from = "#today/daily") {
  return {
    kind: "daily", day: bout.day, from, ...(practice ? { practice: true as const } : {}),
    context: { title: `Daily Bout #${bout.number}`, badge: practice ? "Practice" : "Official bout", facts: [{ label: dayLabel(bout.day), value: bout.type.name }, { label: "Card", value: bout.card.name }] },
  };
}

/** The request for a challenge, on the table the builder makes of the challenge's own. */
export function dailyLaunchRequest(bout: DailyChallenge, practice: boolean, from: string, matchTable: TableBuilder) {
  return { mode: "quick-duel" as const, fighterId: bout.fighterId, opponentId: bout.opponentId, seed: bout.seed, table: matchTable("daily", challengeTable(bout)), position: challengeStart(bout), difficulty: DAILY_DIFFICULTY, event: dailyEvent(bout, practice, from), auto: OFFERS_AUTO, autoGoal: { seat: 0, goal: bout.type.goal as Record<string, unknown>, card: bout.card.catalogId } };
}
