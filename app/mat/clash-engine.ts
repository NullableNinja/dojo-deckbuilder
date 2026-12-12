// Browser loader for the canonical base data (definition, fighters, starters, effect records) the Second Printing
// engine is built on (app/mat/engine-session.ts). Builds the same data object engine/rules-loader.mjs builds in Node.
import definition from "../data/game-definition.json" with { type: "json" };
import catalog from "../data/cards.json" with { type: "json" };
import rules from "../data/rules.json" with { type: "json" };
import cardEffects from "../data/card-effects.json" with { type: "json" };
import comboRequirements from "../data/combo-requirements.json" with { type: "json" };
import cardForgeMenu from "../../content/card-forge.json" with { type: "json" };
import fighterUpgrades from "../../content/fighter-upgrades.json" with { type: "json" };

export type EngineCard = { id: string; catalogId: string; name: string; cardType: string; subtype?: string; zone?: string; rulesText?: string | null; stats: Record<string, string>; fpCost?: number | string; focusValue?: number | string; image?: string; instanceId?: string; tags?: string[] };

let cached: Record<string, unknown> | null = null;

export function clashData() {
  if (cached) return cached;
  const cards = (catalog as unknown as { cards: EngineCard[] }).cards;
  cached = {
    definition,
    cards,
    rules,
    cardEffects,
    cardEffectById: new Map(Object.entries((cardEffects as unknown as { cards: Record<string, unknown> }).cards ?? {})),
    comboRequirements,
    byId: new Map(cards.map((card) => [card.catalogId, card])),
    // The Card Forge menu (engine/custom-cards.mjs) builds a table's forged cards when it brings some.
    forge: cardForgeMenu,
    // What Gold Stars buy (engine/seat-upgrades.mjs) checks a table's seatUpgrades when it brings some.
    upgrades: fighterUpgrades,
  };
  return cached;
}

/** A card of the base catalog by Catalog ID, so logs can name it. */
export const clashCardByCatalogId = (catalogId: string) => (clashData().byId as Map<string, EngineCard>).get(catalogId);
