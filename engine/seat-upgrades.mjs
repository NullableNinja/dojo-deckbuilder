/**
 * Seat upgrades: what Gold Stars buy, delivered to a table as data (docs/design/gold-stars-fighter-track.md). The table
 * option `seatUpgrades` lists, per seat, the Personnel Track perks that seat's fighters carry and the Market cards it
 * refined:
 *
 *   [{ seat: 0,
 *      track: [{ character: "<catalog ID>", effects: [{ kind: "maxHp", amount: 2 }, ...] }],
 *      refinements: [{ catalogId: "<catalog ID>", stat: "Attack Power", amount: 1 }] }]
 *
 * Every perk and refinement is checked against the upgrade rules (content/fighter-upgrades.json, passed in as
 * data.upgrades): a perk no level of `fighterTrack` prints, a refinement whose stat or amount no option allows, or
 * more refinements than `cardRefinement.maxPerMatch` are refused, never guessed. Which cards may be refined is checked
 * once the table's cards are known (seatUpgradeCardProblems). A track names its fighter by catalog ID as data, exactly
 * as `customCards` names its cards: nothing here knows a card or a fighter by ID or name.
 *
 * A table without the option deals exactly as before, and the option is recorded in the setup with the rest of the
 * table, so saves and replays rebuild the same match.
 */

const MAX_SEATS = 8;
const MAX_FIGHTERS = 64;
const MAX_TRACK_EFFECTS = 16;
const CATALOG_ID = /^[A-Za-z0-9:_-]{1,64}$/;

/** A key that is the same for the same plain JSON value, whatever order its fields were written in. */
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonical(value[key])}`).join(",")}}`;
  return JSON.stringify(value);
}

const refinementOptions = (rules) => rules?.cardRefinement?.options ?? [];
const maxRefinements = (rules) => Number(rules?.cardRefinement?.maxPerMatch ?? 0);

/** The effect as one of `effects` prints it, or null when none does. */
function knownEffect(effects, effect) {
  const key = canonical(effect);
  const match = effects.find((candidate) => canonical(candidate) === key);
  return match ? structuredClone(match) : null;
}

/**
 * Each track level, as the perks it may give, each with the stat it is picked for: its effect, or any one of its
 * choices, or one of its `retired` doses (what an earlier release dealt there, so a match in progress or a replay
 * recorded under it rebuilds exactly). A level gives one perk at most.
 */
const trackSlots = (rules) => (rules?.fighterTrack?.levels ?? []).map((level) => [
  ...(level.effect ? [{ effect: level.effect, stat: null }] : []),
  ...(level.choices ?? []).map((choice) => ({ effect: choice.effect, stat: choice.stat ?? null })),
  ...(level.retired ?? []).map((entry) => ({ effect: entry.effect, stat: entry.stat ?? null })),
]).filter((slot) => slot.length);

/** The entry of a slot that prints this effect, or null. */
const slotEntry = (slot, effect) => slot.find((entry) => knownEffect([entry.effect], effect)) ?? null;

function normaliseTrack(rules, requested) {
  if (requested === undefined) return [];
  if (!Array.isArray(requested) || requested.length > MAX_FIGHTERS) throw new Error(`Table option seatUpgrades track must be an array of up to ${MAX_FIGHTERS}`);
  const characters = new Set();
  const slots = trackSlots(rules);
  return requested.map((entry) => {
    const character = String(entry?.character ?? "");
    if (!CATALOG_ID.test(character)) throw new Error("Table option seatUpgrades track must name its fighter's catalog ID");
    if (characters.has(character)) throw new Error(`Table option seatUpgrades files two tracks for ${character}`);
    characters.add(character);
    if (!Array.isArray(entry?.effects) || entry.effects.length > MAX_TRACK_EFFECTS) throw new Error(`Table option seatUpgrades track effects must be an array of up to ${MAX_TRACK_EFFECTS}`);
    // Every perk takes a level of its own, so a track carries no more of a perk than the levels that print it (two
    // Conditionings, one Specialty pick): a repeated or extra perk would bypass the measured size limits.
    // With `fighterTrack.distinctChoiceStats`, two levels with choices never play picks of the same stat (GS-29).
    const used = new Set();
    const picked = new Set();
    const distinct = rules?.fighterTrack?.distinctChoiceStats === true;
    const open = (candidate) => candidate && !(distinct && candidate.stat !== null && picked.has(candidate.stat));
    const effects = entry.effects.map((requestedEffect) => {
      const index = slots.findIndex((slot, at) => !used.has(at) && open(slotEntry(slot, requestedEffect)));
      if (index < 0) throw new Error(`Table option seatUpgrades track effect is not one the upgrade rules offer, one too many, or a second pick of one stat: ${canonical(requestedEffect)}`);
      used.add(index);
      const match = slotEntry(slots[index], requestedEffect);
      if (match.stat !== null) picked.add(match.stat);
      return structuredClone(match.effect);
    });
    return { character, effects };
  }).filter((entry) => entry.effects.length);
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
    return { seat, track: normaliseTrack(rules, entry.track), refinements: normaliseRefinements(rules, entry.refinements) };
  }).filter((entry) => entry.track.length || entry.refinements.length);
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

/** What one seat carries: the Personnel Track perks of the fighter it plays, and its refinements by catalog ID. */
export function seatUpgradesFor(upgrades, seat, character) {
  const entry = (upgrades ?? []).find((candidate) => candidate.seat === seat);
  if (!entry) return { perks: [], refinements: new Map() };
  const perks = entry.track.find((candidate) => candidate.character === character?.catalogId)?.effects ?? [];
  return { perks, refinements: new Map(entry.refinements.map((refinement) => [refinement.catalogId, refinement])) };
}

/** The catalog IDs a seat's refinements place once in the opening Market row (cardRefinement.openingRow). */
export function refinedOpeningRow(upgrades, rules) {
  if (!rules?.cardRefinement?.openingRow) return [];
  return (upgrades ?? []).flatMap((entry) => entry.refinements.map((refinement) => refinement.catalogId));
}

/** Max HP every perk a fighter carries adds together (its `maxHp` perks). */
export const perksMaxHp = (perks) => perks.reduce((sum, effect) => sum + (effect?.kind === "maxHp" ? Number(effect.amount) || 0 : 0), 0);

/** Speed an `openingSpeed` perk adds in `round` (it lasts its first `rounds` rounds), all perks together. */
export const perksOpeningSpeed = (perks, round) => perks.reduce((sum, effect) => sum + (effect?.kind === "openingSpeed" && round <= Number(effect.rounds ?? 1) ? Number(effect.amount) || 0 : 0), 0);

/**
 * A perk ability's vocabulary: the moments it listens to, the conditions it checks and the actions it takes. The rules
 * file names them; an ability that names anything else does nothing rather than guess.
 */
/** The source id a perk's statuses carry, so the conditions below can find them. */
export const PERK_SOURCE = "perk";
const waiting = (player, action) => player.statuses.some((status) => status.sourceId === PERK_SOURCE && status.action === action);

const CONDITIONS = {
  always: () => true,
  hpAtOrBelowHalfMax: (player) => player.hp > 0 && player.hp <= player.maxHp / 2,
  hpAtOrBelowThirdMax: (player) => player.hp > 0 && player.hp <= player.maxHp / 3,
  // No perk bonus still waiting for the next Attack (or Defense), so a second use never stacks onto the first.
  nextAttackUnboosted: (player) => !waiting(player, "modifyAttackPower"),
  nextDefenseUnguarded: (player) => !waiting(player, "modifyGuard"),
  // The opponent is about to act and no Guard is waiting yet: a Guard that lands on the turn the fighter defends.
  opponentToActUnguarded: (player, table) => Boolean(table.isOpponentTurn?.(player)) && !waiting(player, "modifyGuard"),
  // The other seat is about to act (Read the Room reads their hand at the start of their turn).
  opponentToAct: (player, table) => Boolean(table.isOpponentTurn?.(player)),
};
/**
 * The actions an ability may take. `table` is what the game lends them: `boostNextAttack` and `guardNextDefense`
 * (player, amount), which add the same "next Attack +N" and "next Defense +N Guard" statuses the printed cards use, so
 * the bonus waits for that Attack or Defense however many turns it takes.
 */
const ACTIONS = {
  heal: (player, amount) => {
    const before = player.hp;
    player.hp = Math.min(player.maxHp, player.hp + amount);
    return player.hp - before;
  },
  // An Attack bonus for this turn only (the engine clears it at Hide): the first Attack played this turn takes it.
  thisTurnAttackPower: (player, amount) => {
    player.nextAttackPower += amount;
    return amount;
  },
  nextAttackPower: (player, amount, table) => {
    table.boostNextAttack(player, amount);
    return amount;
  },
  nextDefenseGuard: (player, amount, table) => {
    table.guardNextDefense(player, amount);
    return amount;
  },
  // A Guard bonus for this turn only (it expires at the turn's end): the first Defense played this turn takes it.
  thisTurnGuard: (player, amount, table) => {
    table.guardThisTurn(player, amount);
    return amount;
  },
  gainFocus: (player, amount) => {
    player.focus += amount;
    return amount;
  },
  // A Signature Move: the next Attack's bonus, announced when that Attack lands (the status's `announce`).
  signatureMove: (player, amount, table) => {
    table.signatureNextAttack(player, amount);
    return amount;
  },
  // The Signature Finisher: the same, and it cannot be blocked while the defender is at a third of their HP or less.
  signatureFinisher: (player, amount, table) => {
    table.signatureFinisherNextAttack(player, amount);
    return amount;
  },
  // Field Prep: up to `amount` cards of the hand go to the bottom of the deck, one at a time, each replaced by a draw.
  openingRedraw: (player, amount, table) => {
    table.offerRedraw(player, amount);
    return amount;
  },
  // Last Stand: the hit that would knock the fighter out leaves them at 1 HP instead.
  surviveAtOne: (player, amount, table) => {
    table.survive(player);
    return 1;
  },
  // Read the Room: the opponent's likeliest opening Attack is shown to the fighter's side (information only).
  readTheRoom: (player, amount, table) => {
    table.readTheRoom(player);
    return 0;
  },
};

/** What the game lends perk actions: statuses added with the perk's source, through the game's own `addStatus`. */
export function perkTable(addStatus, hooks = {}) {
  const status = (action, duration, extra = {}) => (target, amount) => addStatus(target, { action, amount, duration, sourceId: PERK_SOURCE, ...extra });
  return {
    ...hooks,
    boostNextAttack: status("modifyAttackPower", "nextAttack"),
    guardNextDefense: status("modifyGuard", "nextDefense"),
    guardThisTurn: status("modifyGuard", "nextDefense", { expires: "endOfTurn" }),
    signatureNextAttack: status("modifyAttackPower", "nextAttack", { announce: "signatureMove" }),
    signatureFinisherNextAttack: status("modifyAttackPower", "nextAttack", { announce: "signatureMove", mark: UNBLOCKABLE_BELOW_THIRD }),
  };
}

/** The strike mark a Signature Finisher carries: the defender's block counts for nothing at a third of their HP or less. */
export const UNBLOCKABLE_BELOW_THIRD = "unblockable-below-third";

/** The usage key a perk counts its uses under in the player's per-game record: the perk itself. */
const usageKey = (effect) => `perk:${canonical(effect)}`;

/**
 * Run a perk ability at a moment (`startOfTurn`, `startOfAnyTurn`, `promotion`, `afterDamage`: the fighter was hit and still stands, `wouldBeKnockedOut`: a hit is about to take their last HP). `usage` is the player's per-game
 * usage record (the same effectUsage.game the printed abilities count in). Returns what happened, for the game's event
 * log, or null.
 */
export function runPerkAbility(effect, moment, player, usage, table = {}) {
  if (effect?.kind !== "ability" || effect.trigger !== moment) return null;
  const condition = CONDITIONS[effect.condition];
  const action = ACTIONS[effect.action];
  if (!condition || !action) return null;
  const key = usageKey(effect);
  const limit = effect.limit?.per === "game" ? Number(effect.limit.count ?? 1) : Infinity;
  if ((usage[key] ?? 0) >= limit || !condition(player, table)) return null;
  usage[key] = (usage[key] ?? 0) + 1;
  return { action: effect.action, amount: action(player, Number(effect.amount) || 0, table) };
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
