// The Daily Bout's launch hand-off, kept light so other pages can import it without the Daily Bout page.
import { FIGHTER_CARDS } from "../cards/card-index.ts";
import { fighterIllustrationUrl } from "../mat/fighter-art";
import { DAILY_DIFFICULTY, dailyBout, type DailyBout } from "./daily-bout.ts";
import { dailyTableFor } from "./quota-contract.ts";
import { localDayNumber } from "./local-day.ts";
import { OFFERS_AUTO, queueLaunch } from "../play/launch-queue.ts";
import { withMatchTable } from "../result/match-tables";
import { navigate } from "../shell/routing";

export type Fighter = { catalogId: string; name: string; cardType: string; flavorText?: string | null; stats?: Record<string, string | number>; image?: string | null };
const FIGHTERS: Fighter[] = FIGHTER_CARDS.filter((card) => fighterIllustrationUrl(card));
export const fighterById = new Map(FIGHTERS.map((card) => [card.catalogId, card]));

/** The fighters the Daily Bout chooses from (every Character with stage art), in catalog order. */
const DAILY_FIGHTER_IDS = FIGHTERS.map((card) => card.catalogId);
export const todaysBout = (day = localDayNumber()) => dailyBout(day, DAILY_FIGHTER_IDS);
export const fighterName = (catalogId: string) => fighterById.get(catalogId)?.name ?? "A fighter";

/** Queue today's bout for #play and go there, at the day's Contract of the Day format (app/today/quota-contract.ts). */
export function launchDailyBout(bout: DailyBout = todaysBout()) {
  withMatchTable((matchTable) => {
    queueLaunch({ mode: "quick-duel", fighterId: bout.fighterId, opponentId: bout.opponentId, seed: bout.seed, table: matchTable("daily", dailyTableFor(bout.day)), difficulty: DAILY_DIFFICULTY, event: { kind: "daily", day: bout.day }, auto: OFFERS_AUTO });
    navigate({ page: "playtest" });
  });
}

