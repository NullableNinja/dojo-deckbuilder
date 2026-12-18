import { FIGHTER_CARDS } from "../cards/card-index.ts";
import { fighterIllustrationUrl } from "../mat/fighter-art";
import { dailyBout } from "./daily-bout.ts";
import { localDayNumber } from "./local-day.ts";

export type Fighter = { catalogId: string; name: string; cardType: string; flavorText?: string | null; stats?: Record<string, string | number>; image?: string | null };
const FIGHTERS: Fighter[] = FIGHTER_CARDS.filter((card) => fighterIllustrationUrl(card));
export const fighterById = new Map(FIGHTERS.map((card) => [card.catalogId, card]));

/** The Daily Bout chooses from every Character with stage art, in catalog order. */
const DAILY_FIGHTER_IDS = FIGHTERS.map((card) => card.catalogId);
export const todaysBout = (day = localDayNumber()) => dailyBout(day, DAILY_FIGHTER_IDS);
export const fighterName = (catalogId: string) => fighterById.get(catalogId)?.name ?? "A fighter";
