// A fighter card with plain stats and no powers, never in the catalog: The Fundamentals' examiners and Orientation Day's
// Dummy. It rides in the session setup as `characterCards`, so saves and replays rebuild it. Shaped like a catalog
// Character (any one is copied), with everything that matters replaced and the rules text empty.
import cardsJson from "../data/cards.json" with { type: "json" };
import type { EngineCard } from "./clash-engine.ts";

type Card = { cardType: string };
const TEMPLATE = (cardsJson as unknown as { cards: Card[] }).cards.find((card) => card.cardType === "Character")! as unknown as Record<string, unknown>;

type PlainFighter = { catalogId: string; name: string; flavor: string; hp: number; stats: Record<string, string>; lineage: string };

export function plainFighterCard({ catalogId, name, flavor, hp, stats, lineage }: PlainFighter): EngineCard {
  const details = { ...(TEMPLATE.details as Record<string, unknown>), "Card Name": name, "Rules Text": "", "Flavor Text": flavor };
  return { ...TEMPLATE, id: catalogId.toLowerCase(), catalogId, name, rulesText: "", flavorText: flavor, tags: [], buildPaths: [], details, stats: { "Starting HP": String(hp), ...stats }, lineage } as unknown as EngineCard;
}
