// The fighters the Daily Bout deals, by catalog ID, in catalog order. The day's bout itself is
// app/today/daily-challenge.ts.
import { FIGHTER_CARDS } from "../cards/card-index.ts";

export type Fighter = { catalogId: string; name: string; cardType: string; flavorText?: string | null; stats?: Record<string, string | number>; image?: string | null };
export const fighterById = new Map<string, Fighter>(FIGHTER_CARDS.map((card) => [card.catalogId, card]));
export const fighterName = (catalogId: string) => fighterById.get(catalogId)?.name ?? "A fighter";
