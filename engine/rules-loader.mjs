// Loads the generated game data (definition, cards, rules, card effects) from app/data for Node scripts and tests,
// including the Second Printing set-up.
import { readFile } from "node:fs/promises";
import { tempoRuleProblems } from "./tempo.mjs";

const root = new URL("../", import.meta.url);
const readJson = async (path) => JSON.parse(await readFile(new URL(path, root), "utf8"));

export async function loadGameData() {
  const [definition, catalog, rules, cardEffects] = await Promise.all([
    readJson("app/data/game-definition.json"),
    readJson("app/data/cards.json"),
    readJson("app/data/rules.json"),
    readJson("app/data/card-effects.json"),
  ]);
  if (!rules.version.startsWith(definition.rulesVersion) || !catalog.version.startsWith(definition.rulesVersion)) throw new Error("Rules, card catalog, and engine definition versions must match");
  if (cardEffects.rulesVersion !== definition.rulesVersion || cardEffects.rulesRevision !== definition.rulesRevision) throw new Error("Card-effect registry and engine definition versions must match");
  if (catalog.total !== catalog.cards.length) throw new Error("Card catalog count is corrupt");
  const tempoProblems = tempoRuleProblems(definition);
  if (tempoProblems.length) throw new Error(`Tempo rule: ${tempoProblems.join("; ")}`);
  const byId = new Map(catalog.cards.map((card) => [card.catalogId, card]));
  for (const entry of definition.starterDeck) if (!byId.has(entry.catalogId)) throw new Error(`Missing starter card ${entry.catalogId}`);
  const cardEffectById = new Map(Object.entries(cardEffects.cards ?? {}));
  const comboRequirements = await readJson("app/data/combo-requirements.json");
  if (comboRequirements.rulesVersion !== definition.rulesVersion || comboRequirements.rulesRevision !== definition.rulesRevision) throw new Error("Combo requirement registry version does not match engine definition");
  // The Card Forge menu (engine/custom-cards.mjs) builds a table's custom cards when it brings some.
  const forge = await readJson("content/card-forge.json");
  const upgrades = await readJson("content/fighter-upgrades.json");
  return { definition, cards: catalog.cards, rules, cardEffects, cardEffectById, comboRequirements, byId, forge, upgrades };
}

/**
 * The Second Printing's engine data, as the browser builds it (app/mat/engine-session.ts secondPrintingData): the shared
 * base above with the Second Printing pack laid over it (engine/game.mjs createSecondPrintingData).
 * `starters` is the starter rule ("second-printing", or "canonical" for older tables and the Kata Problems).
 */
export async function loadSecondPrintingGameData({ starters = "second-printing" } = {}) {
  const { createSecondPrintingData } = await import("./game.mjs");
  const [base, pack, statuses] = await Promise.all([
    loadGameData(),
    readJson("content/editions/second-printing/runtime.json"),
    readJson("content/editions/second-printing/statuses.json"),
  ]);
  return createSecondPrintingData(base, { cards: pack.cards, programs: pack.programs, statuses, learnedCombos: pack.learnedCombos, tempo: pack.tempo }, { starters });
}
