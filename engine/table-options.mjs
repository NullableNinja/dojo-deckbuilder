/**
 * Table options: the switches a table agrees on before a game starts (Tempo, Locations, the
 * Market pool, a balanced opening row, canonical house rules and the card pool). Each option is described in
 * `definition.tableOptions` (content/dojo-game.json), so the engine and every UI read the same
 * ids, labels, defaults and parameters. Nothing here knows a card by name.
 */

import { normaliseCustomCardPlacement, normaliseCustomCardsOption } from "./custom-cards.mjs";
import { normaliseSeatUpgradesOption } from "./seat-upgrades.mjs";
import { STAKES_HOUSE_RULE, normaliseStakesOption } from "./table-rules/stakes.mjs";

const TABLE_OPTION_IDS = /* @__PURE__ */ Object.freeze(["tempo", "locations", "balancedMarket", "balancedMarketCaps", "learnedCombos", "houseRules", "cardPool", "customCards", "customCardPlacement", "seatUpgrades", "stakes"]);

function optionDefinitions(definition) {
  const declared = Array.isArray(definition?.tableOptions) ? definition.tableOptions : [];
  return new Map(declared.map((option) => [option.id, option]));
}

/** The declaration of one table option, or null when the rules do not declare it. */
export function tableOption(definition, id) { return optionDefinitions(definition).get(id) ?? null; }

/** House-rule variants the engine can execute, keyed by their content/rules.json id. */
function houseRuleVariants(definition) {
  return new Map((tableOption(definition, "houseRules")?.variants ?? []).map((variant) => [variant.id, variant]));
}

/**
 * House rules that are assists (a variant marked `assist`, e.g. the Care Package): they help one player, so a host
 * keeps them out of matches everyone plays alike (a shared daily or weekly match, a friend match). The engine plays
 * them like any other house rule.
 */
export function assistHouseRules(definition) {
  return [...houseRuleVariants(definition).values()].filter((variant) => variant.assist).map((variant) => variant.id);
}

// Used only when older generated data declares no tableOptions: today's engine behaviour.
const FALLBACK_DEFAULTS = /* @__PURE__ */ Object.freeze({ tempo: true, locations: true, balancedMarket: false });

function resolveBoolean(declared, id, requested) {
  if (requested === undefined) return Boolean(declared.get(id)?.default ?? FALLBACK_DEFAULTS[id]);
  if (typeof requested !== "boolean") throw new Error(`Table option ${id} must be true or false`);
  return requested;
}

/** A choice option (`choices`): left out or null plays its default and is not recorded; anything else must be declared. */
function resolveChoice(declared, id, requested) {
  if (requested === undefined || requested === null) return null;
  const choices = declared.get(id)?.choices ?? [];
  if (!choices.includes(requested)) throw new Error(`Table option ${id} must be left out or one of: ${choices.join(", ")}`);
  return requested;
}

/** Every data set without an edition stamp is the First Printing (createSecondPrintingData stamps its own). */
const DEFAULT_EDITION = "first-printing";

/** Whether a house-rule variant may be played in this edition: a variant without `editions` fits every edition. */
const variantFitsEdition = (variant, edition) => !variant.editions || variant.editions.includes(edition);

function resolveHouseRules(definition, requested = [], edition = DEFAULT_EDITION) {
  if (!Array.isArray(requested)) throw new Error("Table option houseRules must be an array of house-rule ids");
  const variants = houseRuleVariants(definition);
  for (const id of requested) {
    if (!variants.has(id)) throw new Error(`House rule ${id} has no engine variant in definition.tableOptions`);
    if (!variantFitsEdition(variants.get(id), edition)) throw new Error(`House rule ${id} is not part of the ${edition} (it plays only in ${variants.get(id).editions.join(", ")})`);
  }
  // Canonical order, no duplicates: the same set of rules always produces the same setup.
  return [...variants.keys()].filter((id) => requested.includes(id));
}

// Used only when older generated data declares no cardPool option.
const FALLBACK_POOLED_DECKS = /* @__PURE__ */ Object.freeze(["Technique Deck", "Item Deck", "Combo Deck", "Location Deck", "Boss Profile Deck"]);

/** The decks a card pool filters (definition.tableOptions cardPool.pooledDecks). */
export function pooledDecks(definition) {
  return tableOption(definition, "cardPool")?.pooledDecks ?? FALLBACK_POOLED_DECKS;
}

/**
 * The card pool: null (the full catalog) or a sorted, de-duplicated list of Catalog IDs, so the
 * same collections always produce the same setup, whatever order they arrived in.
 */
function resolveCardPool(requested) {
  if (requested === undefined || requested === null) return null;
  if (!Array.isArray(requested) || requested.some((id) => typeof id !== "string" || !id)) throw new Error("Table option cardPool must be null or an array of Catalog IDs");
  return [...new Set(requested)].sort();
}

/**
 * House rules a table rule plays (engine/table-rules/): Play offers them beside the canonical ones, but they switch on a
 * table option instead of an engine variant, so they never reach `houseRules`. Escalate to HR is `stakes`.
 */
const TABLE_RULE_HOUSE_RULES = /* @__PURE__ */ Object.freeze([STAKES_HOUSE_RULE]);
const choosesHouseRule = (requested, id) => Array.isArray(requested) && requested.includes(id);
const withoutTableRuleHouseRules = (requested) => (Array.isArray(requested) ? requested.filter((id) => !TABLE_RULE_HOUSE_RULES.includes(id)) : requested);

/**
 * Merge the requested table options with the canonical defaults.
 * Unknown option ids are rejected so a typo never silently plays a different game, and so is a house rule that is
 * not part of the table's edition (a variant's `editions`). `forgeMenu` (content/card-forge.json, data.forge) caps how
 * many custom cards a Market-placed table brings; `upgradeRules` (content/fighter-upgrades.json, data.upgrades) checks
 * the seat upgrades Gold Stars bought (engine/seat-upgrades.mjs).
 */
export function resolveTableOptions(definition, requested = {}, edition = DEFAULT_EDITION, forgeMenu = null, upgradeRules = null) {
  const declared = optionDefinitions(definition);
  for (const id of Object.keys(requested ?? {})) if (!TABLE_OPTION_IDS.includes(id)) throw new Error(`Unknown table option ${id}`);
  const options = {
    tempo: resolveBoolean(declared, "tempo", requested?.tempo),
    locations: resolveBoolean(declared, "locations", requested?.locations),
    balancedMarket: resolveBoolean(declared, "balancedMarket", requested?.balancedMarket),
    houseRules: resolveHouseRules(definition, withoutTableRuleHouseRules(requested?.houseRules ?? declared.get("houseRules")?.default ?? []), edition),
  };
  // Balanced Market price caps are recorded only at a table that keeps the older fixed caps (engine/economy/market-guarantees.mjs).
  const balancedMarketCaps = resolveChoice(declared, "balancedMarketCaps", requested?.balancedMarketCaps);
  if (balancedMarketCaps) options.balancedMarketCaps = balancedMarketCaps;
  // Combo learning (Second Printing) is recorded only at a table that keeps it off (set up before table revision 4).
  const learnedCombos = resolveChoice(declared, "learnedCombos", requested?.learnedCombos);
  if (learnedCombos) options.learnedCombos = learnedCombos;
  // The full catalog is recorded by leaving the pool out, so setups, results and fingerprints of
  // tables without a pool stay exactly as they were before pools existed.
  const cardPool = resolveCardPool(requested?.cardPool);
  if (cardPool) options.cardPool = cardPool;
  // Custom cards (engine/custom-cards.mjs, the Card Forge's) likewise only when a table brings some, and their
  // placement only when it is the Market: a table that deals them into a deck records exactly what it did before.
  const placement = normaliseCustomCardPlacement(requested?.customCardPlacement);
  const customCards = normaliseCustomCardsOption(requested?.customCards, placement, forgeMenu);
  if (customCards) options.customCards = customCards;
  if (customCards && placement === "market") options.customCardPlacement = placement;
  // Seat upgrades (engine/seat-upgrades.mjs) likewise only when a seat carries some.
  const seatUpgrades = normaliseSeatUpgradesOption(requested?.seatUpgrades, upgradeRules);
  if (seatUpgrades) options.seatUpgrades = seatUpgrades;
  // Raised stakes (engine/table-rules/stakes.mjs, Escalate to HR) likewise only at a table that plays them.
  const stakes = normaliseStakesOption(requested?.stakes ?? (choosesHouseRule(requested?.houseRules, STAKES_HOUSE_RULE) ? { doubling: true } : undefined));
  if (stakes) options.stakes = stakes;
  return options;
}

/** True when every option equals its canonical default. */
export function tableOptionsAreDefault(definition, options, edition = DEFAULT_EDITION) {
  return JSON.stringify(options) === JSON.stringify(resolveTableOptions(definition, {}, edition));
}

function setPath(target, path, value) {
  const keys = path.split(".");
  const last = keys.pop();
  let cursor = target;
  for (const key of keys) {
    if (cursor?.[key] === undefined) throw new Error(`House rule path ${path} does not exist in the game definition`);
    cursor = cursor[key];
  }
  if (!(last in cursor)) throw new Error(`House rule path ${path} does not exist in the game definition`);
  cursor[last] = value;
}

/** Fast Belts style rule: lower every threshold from a named Belt on, keeping a minimum step. */
function reduceBeltThresholds(belts, { fromBelt, reduceBy = 0, minimumAbovePrevious = 1 }) {
  const start = belts.findIndex((belt) => belt.name === fromBelt || belt.id === fromBelt);
  if (start < 1) throw new Error(`House rule names unknown or first Belt ${fromBelt}`);
  for (let index = start; index < belts.length; index += 1) {
    belts[index].xp = Math.max(Number(belts[index - 1].xp) + Number(minimumAbovePrevious), Number(belts[index].xp) - Number(reduceBy));
  }
}

const VARIANT_APPLIERS = {
  set: (definition, changes) => { for (const [path, value] of Object.entries(changes)) setPath(definition, path, value); },
  beltThresholds: (definition, rule) => reduceBeltThresholds(definition.progression.belts, rule),
};

/**
 * The game definition the engine plays under these options. House rules are applied to a copy,
 * so the shared canonical definition is never mutated. Without house rules the canonical object
 * is returned unchanged.
 */
export function effectiveDefinition(definition, options) {
  if (!options.houseRules.length) return definition;
  const effective = structuredClone(definition);
  const variants = houseRuleVariants(definition);
  for (const id of options.houseRules) {
    const { id: _id, editions: _editions, assist: _assist, ...changes } = variants.get(id);
    for (const [kind, parameters] of Object.entries(changes)) {
      const apply = VARIANT_APPLIERS[kind];
      if (!apply) throw new Error(`House rule ${id} uses unsupported variant kind ${kind}`);
      apply(effective, parameters);
    }
  }
  return effective;
}

const repricedByRules = new WeakMap();

/**
 * The cards a table buys at the price its house rules set. A card may print a price per house rule
 * (`fpCostByHouseRule`, e.g. a Second Printing Weapon's smaller Wear price under Durability); while that rule is on,
 * its `fpCost` is that price and `printedFpCost` keeps the printed one, so the Market, purchase discounts, bots and
 * effect programs all read the active price with no other change. Returns the canonical data unchanged when no card
 * is repriced; otherwise a cached copy. The canonical data is never mutated. Two active rules repricing one card is
 * refused, since no rule says which price wins.
 */
export function applyHouseRuleCosts(data, houseRules) {
  const active = new Set(houseRules ?? []);
  const priceFor = (card) => {
    const rules = Object.keys(card.fpCostByHouseRule ?? {}).filter((id) => active.has(id));
    if (rules.length > 1) throw new Error(`House rules ${rules.join(" and ")} both reprice ${card.catalogId}`);
    return rules.length ? card.fpCostByHouseRule[rules[0]] : undefined;
  };
  if (!data.cards.some((card) => priceFor(card) !== undefined)) return data;
  const key = [...active].sort().join("+");
  const cached = repricedByRules.get(data)?.get(key);
  if (cached) return cached;
  const cards = data.cards.map((card) => {
    const price = priceFor(card);
    return price === undefined ? card : { ...card, fpCost: price, printedFpCost: card.fpCost };
  });
  const repriced = { ...data, cards, byId: new Map(cards.map((card) => [card.catalogId, card])) };
  if (!repricedByRules.has(data)) repricedByRules.set(data, new Map());
  repricedByRules.get(data).set(key, repriced);
  return repriced;
}
