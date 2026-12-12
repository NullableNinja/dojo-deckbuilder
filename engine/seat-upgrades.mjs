/**
 * Seat upgrades: what Gold Stars buy, delivered to a table as data (docs/card-forge-v5-plan.md part B).
 * The table option `seatUpgrades` lists, per seat, the Field Commendations that seat's fighters carry and the Market
 * cards it refined:
 *
 *   [{ seat: 0,
 *      commendations: [{ character: "<catalog ID>", effect: { kind: "maxHp", amount: 1 } }],
 *      refinements: [{ catalogId: "<catalog ID>", stat: "Attack Power", amount: 1 }] }]
 *
 * Every effect and refinement is checked against the upgrade rules (content/fighter-upgrades.json, passed in as
 * data.upgrades): an effect that is not one of the file's options, a refinement whose stat or amount no option
 * allows, or more refinements than `cardRefinement.maxPerMatch` are refused, never guessed. Which cards may be refined
 * is checked once the table's cards are known (seatUpgradeCardProblems). A commendation names its fighter by catalog
 * ID as data, exactly as `customCards` names its cards: nothing here knows a card or a fighter by ID or name.
 *
 * A table without the option deals exactly as before, and the option is recorded in the setup with the rest of the
 * table, so saves and replays rebuild the same match.
 */

const MAX_SEATS = 8;
const MAX_COMMENDATIONS = 64;
const CATALOG_ID = /^[A-Za-z0-9:_-]{1,64}$/;

/** A key that is the same for the same plain JSON value, whatever order its fields were written in. */
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
  return JSON.stringify(value);
}

const commendationEffects = (rules) => (rules?.fighterCommendation?.options ?? []).map((option) => option.effect);
const refinementOptions = (rules) => rules?.cardRefinement?.options ?? [];
const maxRefinements = (rules) => Number(rules?.cardRefinement?.maxPerMatch ?? 0);

/** The effect as the rules file prints it, or null when no option prints it. */
function knownEffect(rules, effect) {
  const key = canonical(effect);
  const match = commendationEffects(rules).find((candidate) => canonical(candidate) === key);
  return match ? structuredClone(match) : null;
}

function normaliseCommendations(rules, requested) {
  if (requested === undefined) return [];
  if (!Array.isArray(requested) || requested.length > MAX_COMMENDATIONS) throw new Error(`Table option seatUpgrades commendations must be an array of up to ${MAX_COMMENDATIONS}`);
  const characters = new Set();
  return requested.map((entry) => {
    const character = String(entry?.character ?? "");
    if (!CATALOG_ID.test(character)) throw new Error("Table option seatUpgrades commendation must name its fighter's catalog ID");
    if (characters.has(character)) throw new Error(`Table option seatUpgrades files two commendations for ${character}`);
    characters.add(character);
    const effect = knownEffect(rules, entry?.effect);
    if (!effect) throw new Error(`Table option seatUpgrades commendation effect is not one the upgrade rules offer: ${canonical(entry?.effect)}`);
    return { character, effect };
  });
}

function normaliseRefinements(rules, requested) {
  if (requested === undefined) return [];
  if (!Array.isArray(requested) || requested.length > maxRefinements(rules)) throw new Error(`Table option seatUpgrades refinements must be an array of up to ${maxRefinements(rules)}`);
  const ids = new Set();
  return requested.map((entry) => {
    const catalogId = String(entry?.catalogId ?? "");
    if (!CATALOG_ID.test(catalogId)) throw new Error("Table option seatUpgrades refinement must name a catalog ID");
    if (ids.has(catalogId)) throw new Error(`Table option seatUpgrades refines ${catalogId} twice`);
    ids.add(catalogId);
    const option = refinementOptions(rules).find((candidate) => candidate.stat === entry?.stat && candidate.amount === entry?.amount);
    if (!option) throw new Error(`Table option seatUpgrades refinement of ${catalogId} is not one the upgrade rules offer`);
    return { catalogId, stat: option.stat, amount: option.amount };
  });
}

/**
 * The seatUpgrades option, checked against the upgrade rules: null (no upgrades, and nothing recorded) or one entry
 * per seat, in seat order. Throws on anything the rules do not offer.
 */
export function normaliseSeatUpgradesOption(requested, rules) {
  if (requested === undefined || requested === null) return null;
  if (!rules) throw new Error("Table option seatUpgrades needs the upgrade rules (data.upgrades)");
  if (!Array.isArray(requested) || requested.length > MAX_SEATS) throw new Error(`Table option seatUpgrades must be an array of up to ${MAX_SEATS} seats`);
  const seats = new Set();
  const entries = requested.map((entry) => {
    const seat = entry?.seat;
    if (!Number.isInteger(seat) || seat < 0 || seat >= MAX_SEATS) throw new Error("Table option seatUpgrades entry must name its seat");
    if (seats.has(seat)) throw new Error(`Table option seatUpgrades lists seat ${seat} twice`);
    seats.add(seat);
    return { seat, commendations: normaliseCommendations(rules, entry.commendations), refinements: normaliseRefinements(rules, entry.refinements) };
  }).filter((entry) => entry.commendations.length || entry.refinements.length);
  return entries.length ? entries.sort((left, right) => left.seat - right.seat) : null;
}

/** Why a refinement cannot be dealt at this table (its card is not a Market card of a refinable kind), or []. */
export function seatUpgradeCardProblems(data, upgrades) {
  const rules = data.upgrades;
  const marketDecks = data.definition.economy.market.decks;
  const problems = [];
  for (const { seat, refinements } of upgrades ?? []) {
    for (const { catalogId, stat } of refinements) {
      const card = data.byId.get(catalogId);
      const option = refinementOptions(rules).find((candidate) => candidate.stat === stat);
      if (!card || !marketDecks.includes(card.deck) || card.custom) problems.push(`seat ${seat}: ${catalogId} is not a Market card`);
      else if (card.subtype !== option.subtype || card.stats?.[stat] === undefined) problems.push(`seat ${seat}: ${catalogId} has no ${stat} to refine`);
    }
  }
  return problems;
}

// ---------- At the table ----------

/** What one seat carries: its commendation for the fighter it plays (or null) and its refinements by catalog ID. */
export function seatUpgradesFor(upgrades, seat, character) {
  const entry = (upgrades ?? []).find((candidate) => candidate.seat === seat);
  if (!entry) return { commendation: null, refinements: new Map() };
  const commendation = entry.commendations.find((candidate) => candidate.character === character?.catalogId)?.effect ?? null;
  return { commendation, refinements: new Map(entry.refinements.map((refinement) => [refinement.catalogId, refinement])) };
}

/** The catalog IDs a seat's refinements place once in the opening Market row (cardRefinement.openingRow). */
export function refinedOpeningRow(upgrades, rules) {
  if (!rules?.cardRefinement?.openingRow) return [];
  return (upgrades ?? []).flatMap((entry) => entry.refinements.map((refinement) => refinement.catalogId));
}

/** Max HP a commendation adds (a `maxHp` effect), else 0. */
export const commendationMaxHp = (effect) => (effect?.kind === "maxHp" ? Number(effect.amount) || 0 : 0);

/** Whether a commendation registers the fighter's Belt-gated ability from the first turn. */
export const commendationOpensBeltAbility = (effect) => effect?.kind === "beltAbilityFromStart";

/**
 * A commendation ability's vocabulary: the moments it listens to, the conditions it checks and the actions it takes.
 * The rules file names them; an ability that names anything else does nothing rather than guess.
 */
const CONDITIONS = {
  hpAtOrBelowHalfMax: (player) => player.hp > 0 && player.hp <= player.maxHp / 2,
};
const ACTIONS = {
  heal: (player, amount) => {
    const before = player.hp;
    player.hp = Math.min(player.maxHp, player.hp + amount);
    return player.hp - before;
  },
};

/**
 * Run a commendation ability at a moment (`startOfTurn`). `usage` is the player's per-game usage record (the same
 * effectUsage.game the printed abilities count in). Returns what happened, for the game's event log, or null.
 */
export function runCommendationAbility(effect, moment, player, usage) {
  if (effect?.kind !== "ability" || effect.trigger !== moment) return null;
  const condition = CONDITIONS[effect.condition];
  const action = ACTIONS[effect.action];
  if (!condition || !action) return null;
  const key = `commendation:${effect.action}`;
  const limit = effect.limit?.per === "game" ? Number(effect.limit.count ?? 1) : Infinity;
  if ((usage[key] ?? 0) >= limit || !condition(player)) return null;
  usage[key] = (usage[key] ?? 0) + 1;
  return { action: effect.action, amount: action(player, Number(effect.amount) || 0) };
}

/** A card bought by a seat that refined it: that copy carries the refinement (its stat raised, and marked). */
export function refineInstance(card, refinement) {
  if (!refinement || card.refined) return false;
  const printed = Number(card.stats?.[refinement.stat]);
  if (!Number.isFinite(printed)) return false;
  card.stats = { ...card.stats, [refinement.stat]: String(printed + refinement.amount) };
  card.refined = { stat: refinement.stat, amount: refinement.amount };
  return true;
}
