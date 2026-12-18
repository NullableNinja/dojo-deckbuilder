// What kind of card a hand card is (Attack, Defense, Kata or its card type), read from its printed stats. Framework-free,
// so the mat's parts (app/mat/mat-parts.tsx) and the basic table's opening deal (app/mat/opening-deal.ts) share one rule.
import type { EngineCard } from "./clash-engine.ts";

type CardWithDetails = EngineCard & { details?: Record<string, string | number> };

export const num = (value: unknown) => Number.parseInt(String(value ?? 0), 10) || 0;
export const isAttackCard = (card: EngineCard) => num(card.stats?.["Attack Power"]) > 0;
export const isDefenseCard = (card: EngineCard) => num(card.stats?.Guard) > 0 && (card.subtype === "Defense" || (card as CardWithDetails).details?.Type === "Defense");
export const cardKind = (card: EngineCard) => isAttackCard(card) ? "attack" : isDefenseCard(card) ? "defense" : card.subtype === "Kata" ? "kata" : card.cardType.toLocaleLowerCase();
