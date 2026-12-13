/**
 * Difficulty policies for the headless engine: Student, Certified and Master.
 *
 * A policy is `{ chooseAction(game, legalActions), chooseChoice(game, pendingChoice) }`. It only ever picks one of the
 * actions or choice options the engine offers, and it never mutates the game. Card knowledge comes from card data (stats,
 * tags, subtypes, zones, structured effects and, for a Second Printing card, its effect program), never from an ID or name.
 *
 * - Student learns the mat: it attacks in a shuffled order, sometimes forgets to defend,
 *   defends with its biggest card, buys whatever looks expensive and rarely uses Reactions.
 * - Certified is solid: it plays its support cards before attacking (holding those the engine says pay off only after
 *   this turn's Attacks), orders attacks and picks zones around the defender's open guard, blocks efficiently, uses
 *   Reactions when they matter and buys for a balanced deck.
 * - Master plans: it looks ahead on a copy of the table to choose attack order, targets and
 *   zones, which Defense and Reaction to spend, and buys the best set of cards for its deck.
 *
 * Every chosen option is first tried on a private copy of the table, and one that would break
 * the table's invariants is swapped for a safe alternative.
 *
 * Randomness is deterministic and replay-safe: it is derived from the seeded engine RNG state
 * without advancing it, so a game recorded as setup + decisions replays move for move.
 */
import { aimedAtPart } from "./aim-at-parts.mjs";
import { attackPower, cardScore, cost, focus, guard } from "./bots.mjs";
import { HEADLESS_RESOLVER_ACTIONS } from "../game-base.mjs";
import { cloneGame } from "../game-clone.mjs";

import { DIFFICULTIES } from "./difficulty-levels.mjs";

export { DIFFICULTIES };

const PROFILES = {
  student: {
    level: "student", skipDefenseChance: 0.28, reactionChance: 0.5, shuffledAttacks: true, readsOpponent: false, peeksAtHand: false,
    defenseStyle: "biggest", market: "sticker-price", activatesEquipment: false, choosesTargets: false, lookahead: false, randomUpkeep: true,
  },
  certified: {
    level: "certified", skipDefenseChance: 0, reactionChance: 1, shuffledAttacks: false, readsOpponent: true, peeksAtHand: false,
    defenseStyle: "efficient", market: "balanced", activatesEquipment: true, choosesTargets: true, lookahead: false,
  },
  master: {
    level: "master", skipDefenseChance: 0, reactionChance: 1, shuffledAttacks: false, readsOpponent: true, peeksAtHand: true,
    defenseStyle: "efficient", market: "planned", activatesEquipment: true, choosesTargets: true, lookahead: true,
  },
};

const ZONES = ["High", "Mid", "Low"];
const EQUIPMENT_SUBTYPES = new Set(["Weapon", "Gear", "Defense Equipment"]);
const WIN_SCORE = 1e6;

// ---- Card facts (read from card data only) -----------------------------------------------

const num = (value) => Number.parseInt(String(value ?? 0), 10) || 0;
const typeWords = (card) => [card?.cardType, card?.subtype, card?.category];
const isJunk = (card) => typeWords(card).includes("Junk") || (card?.tags ?? []).includes("Junk");
const isAttackCard = (card) => attackPower(card) > 0;
// Mirrors the engine: a Defense is a Technique or Starter printed as a Defense.
const isDefenseCard = (card) => guard(card) > 0 && (card.subtype === "Defense" || card.details?.Type === "Defense");
const isEquipment = (card) => EQUIPMENT_SUBTYPES.has(card?.subtype);
const isAnyZone = (card) => String(card?.zone ?? "").toLowerCase().includes("any");
const coversZone = (card, zone) => isAnyZone(card) || String(card?.zone ?? "").toLowerCase().split(",").map((entry) => entry.trim()).includes(String(zone ?? "").toLowerCase());
const allEffects = (game, card) => (card ? game.effects.get(card.catalogId)?.effects ?? [] : []);
const effectAction = (effect) => (effect.action === "custom" ? HEADLESS_RESOLVER_ACTIONS[effect.resolver] ?? effect.effect ?? "custom" : effect.action);
const unconditional = (effect) => !(effect.conditions ?? []).length;
const sum = (values) => values.reduce((total, value) => total + value, 0);
const maxBy = (items, score) => items.reduce((best, item) => (best === null || score(item) > score(best) ? item : best), null);
const minBy = (items, score) => maxBy(items, (item) => -score(item));

function printedAmount(game, card, { triggers, actions, targets = ["self", "source"] }) {
  return sum(allEffects(game, card)
    .filter((effect) => triggers.includes(effect.trigger) && actions.includes(effectAction(effect)) && targets.includes(effect.target ?? "self") && unconditional(effect))
    .map((effect) => num(effect.amount)));
}
const printedAttackBonus = (game, card) => printedAmount(game, card, { triggers: ["passive", "onAttackDeclared"], actions: ["modifyAttackPower"] }) + programAmount(game, card, { triggers: ["passive", "onAttackDeclared"], actions: ["modifyAttackPower"] });
const printedPiercing = (game, card) => printedAmount(game, card, { triggers: ["passive", "onAttackDeclared"], actions: ["piercing"] });
const printedGuardBonus = (game, card) => printedAmount(game, card, { triggers: ["onDefenseDeclared"], actions: ["modifyGuard", "modifyDefense", "preventDamage"] }) + programAmount(game, card, { triggers: ["onDefenseDeclared"], actions: ["modifyGuard"] });
const selfDamageAtHide = (game, card) => printedAmount(game, card, { triggers: ["onHide"], actions: ["dealDamage"], targets: ["self"] });
// Cards that lock your own attacks or hide you from targeting are played once attacking is done.
const locksOwnAttacks = (game, card) => allEffects(game, card).some((effect) => effect.trigger === "onPlay" && ["restrictAttack", "untargetable"].includes(effectAction(effect)));
const DEFENSE_CONTRIBUTIONS = new Set(["equipment.modifyDefenseContribution", "modifyDefenseContribution", "combat.modifyDefense", "modifyDefense"]);
const effectZones = (effect) => { const zones = (effect.conditions ?? []).find((condition) => condition.kind === "incomingZones")?.value; return Array.isArray(zones) && zones.length ? zones : ZONES; };
/** Permanent DEF an Equipment card grants while equipped, per zone it covers. */
const zoneDefenseEffects = (game, card) => allEffects(game, card).filter((effect) => effect.trigger === "passive" && DEFENSE_CONTRIBUTIONS.has(effectAction(effect)) && (effect.conditions ?? []).every((condition) => condition.kind === "incomingZones"));
/** Equipment DEF in a zone: structured passives (First Printing) and a Second Printing Armor's lasting DEF, unless
 * `armor` is false. */
const equipmentDefense = (game, player, zone, { armor = true } = {}) => sum(player.equipment.flatMap((card) => zoneDefenseEffects(game, card)).filter((effect) => effectZones(effect).includes(zone)).map((effect) => num(effect.amount)))
  + (armor ? sum(player.equipment.map((card) => lastingDefense(game, card, zone))) : 0);
/** Zone-points of permanent DEF, capped per zone: +1 everywhere beats +4 in one zone. */
const permanentDefensePoints = (game, card) => sum(zoneDefenseEffects(game, card).map((effect) => Math.min(2, num(effect.amount)) * effectZones(effect).length))
  + sum(ZONES.map((zone) => Math.min(2, lastingDefense(game, card, zone))));
const drawsCards = (game, card) => allEffects(game, card).some((effect) => effect.trigger === "onPlay" && effectAction(effect) === "draw") || programDraws(game, card);

// ---- Effect programs (Second Printing) ----------------------------------------------------
// A Second Printing card carries its rules as an effect program (engine/effects/effect-program.mjs) instead of structured
// effects, and its game hands it out plain (game.program). Programs are read generically: by trigger, action, target
// and amount.

/** What one unit of each action is worth to the card's owner, on the owner's side ("self"/"source"). */
const PROGRAM_ACTION_VALUE = Object.freeze({ draw: 1.5, gainFocus: 1, heal: 0.7, applyStatus: 0.8, modifyAttackPower: 1, modifyGuard: 0.8, piercing: 0.8, grantFlow: 0.6, modifySpeed: 0.4, destroyJunk: 0.8, removeStatus: 0.4, loseHP: 1.5 });
/** Actions that hurt whoever they target: worth their value against an opponent, the opposite against yourself. */
const HARMFUL_ACTIONS = new Set(["loseHP"]);
/** Applying or removing a status helps the side that does it, whoever it lands on. */
const STATUS_ACTIONS = new Set(["applyStatus", "removeStatus"]);
/** How sure a trigger is to pay off: a Hit or a Block has to happen first. */
const TRIGGER_ODDS = Object.freeze({ onHit: 0.7, onBlock: 0.6, afterResolve: 0.8, activate: 0.8, onHide: 0.8 });
/** A condition that may not hold, and the branch a player does not take. */
const CONDITIONAL_ODDS = 0.6;
const OPPONENTS = new Set(["opponent", "allOpponents"]);
const programOf = (game, card) => (card && typeof game.program === "function" ? game.program(card) ?? [] : []);
const optionsOf = (op) => (Array.isArray(op.options) ? op.options : Array.isArray(op.options?.options) ? op.options.options : []);

/** One operation's worth to its card's owner. Statuses a program applies help their side (its authors put the
 * harmful ones on opponents and Barrier or Rush Order on themselves); a `costs` list is paid, so it counts against. */
function operationValue(op) {
  if (!op || typeof op !== "object") return 0;
  const costs = sum((op.costs ?? []).map(operationValue));
  if (op.action === "choice") return Math.max(0, ...optionsOf(op).map((option) => sum((option.effects ?? []).map(operationValue)) - sum((option.costs ?? []).map(operationValue)))) - costs;
  if (op.action === "conditional") return ((op.conditions ?? []).length ? CONDITIONAL_ODDS : 1) * sum((op.then ?? []).map(operationValue)) + CONDITIONAL_ODDS * 0.5 * sum((op.else ?? []).map(operationValue)) - costs;
  const unit = PROGRAM_ACTION_VALUE[op.action];
  if (!unit) return -costs;
  const amount = Math.max(1, num(op.amount ?? op.stacks ?? 1));
  const againstOpponent = OPPONENTS.has(op.target);
  // A harmful action is good against an opponent; a status helps its side either way; any other gift to an opponent hurts.
  const sign = HARMFUL_ACTIONS.has(op.action) ? (againstOpponent ? 1 : -1) : STATUS_ACTIONS.has(op.action) || !againstOpponent ? 1 : -1;
  return sign * unit * amount * ((op.conditions ?? []).length ? CONDITIONAL_ODDS : 1) - costs;
}

const programWorthCache = new WeakMap();
/** What a card's program adds to owning it (0 without one), weighted by how likely each trigger is to pay off. */
function programWorth(game, card) {
  const program = programOf(game, card);
  if (!program.length) return 0;
  if (!programWorthCache.has(program)) programWorthCache.set(program, sum(program.map((op) => (TRIGGER_ODDS[op.trigger] ?? 1) * operationValue(op))) + lastingAttack(game, card) * 1.5);
  return programWorthCache.get(program);
}

/** What an Equipment card lends while equipped (a passive contribution scoped "whileEquipped"): its component (the
 * Weapon's ATK, the Armor's DEF), amount and zones. */
const lastingContributions = (game, card) => programOf(game, card).filter((op) => op.trigger === "passive" && op.options && !Array.isArray(op.options) && op.options.scope === "whileEquipped").map((op) => op.options);
/** Lasting ATK an equipped card adds to every Attack. */
const lastingAttack = (game, card) => sum(lastingContributions(game, card).filter((lent) => /ATK/.test(lent.component ?? "")).map((lent) => num(lent.amount)));
/** Lasting DEF an equipped card adds against a strike in this zone (every zone when it names none). */
const lastingDefense = (game, card, zone) => sum(lastingContributions(game, card).filter((lent) => /DEF/.test(lent.component ?? "") && (!lent.zones?.length || lent.zones.includes(zone))).map((lent) => num(lent.amount)));

/** A printed amount the program grants without a condition or a choice, at these triggers (self or source). */
function programAmount(game, card, { triggers, actions }) {
  return sum(programOf(game, card)
    .filter((op) => triggers.includes(op.trigger) && actions.includes(op.action) && !OPPONENTS.has(op.target) && !(op.conditions ?? []).length && !(op.costs ?? []).length)
    .map((op) => num(op.amount)));
}
/** Every operation a program can reach: branches, options and their costs. */
const operationsWithin = (op) => !op || typeof op !== "object" ? [] : [op, ...[op.then, op.else, op.costs, ...optionsOf(op).flatMap((option) => [option.effects, option.costs])].flatMap((ops) => (ops ?? []).flatMap(operationsWithin))];
const programDraws = (game, card) => programOf(game, card).some((op) => op.trigger === "onPlay" && operationsWithin(op).some((step) => step.action === "draw" && !OPPONENTS.has(step.target)));

/** How much a card is worth to own, independent of the moment. */
function cardWorth(game, card) {
  if (!card) return 0;
  if (isJunk(card)) return -3;
  let worth = focus(card) + cost(card) * 0.6 + allEffects(game, card).length * 0.6 + programWorth(game, card);
  if (isAttackCard(card)) worth += attackPower(card) * 1.5 + (isAnyZone(card) ? 1 : 0);
  else if (isDefenseCard(card)) worth += guard(card) * 1.2 + (isAnyZone(card) ? 1 : 0);
  else if (isEquipment(card)) worth += 3;
  else if (card.subtype === "Kata") worth += 1;
  return worth;
}

/** How much a card in hand is worth right now; spare Defenses on your own turn are nearly spent. */
function handWorth(game, player, card) {
  const ownYell = game.activePlayer === player.id && ["Initiate", "Yell"].includes(game.phase);
  if (ownYell && isDefenseCard(card) && player.practiceUsed) return 0.5;
  return cardWorth(game, card);
}

const ownedCards = (player) => [...player.deck, ...player.hand, ...player.discard, ...player.played];

// ---- Replay-safe randomness ---------------------------------------------------------------

/** The match record's event count: shuffle reports (docs/deck-shuffle.md) are presentation and never move a decision. */
const recordedEvents = (game) => typeof game.recordedEventCount === "function" ? game.recordedEventCount() : game.events?.length ?? 0;

/** A deterministic number in [0, 1) derived from the seeded RNG state without advancing it. */
function chance(game, salt) {
  let hash = (num(game.rng?.state) ^ Math.imul(recordedEvents(game) + 1, 0x9e3779b1) ^ Math.imul(num(game.turns) + 1, 0x85ebca6b)) >>> 0;
  for (const character of String(salt)) hash = Math.imul(hash ^ character.charCodeAt(0), 0x01000193) >>> 0;
  hash ^= hash >>> 15; hash = Math.imul(hash, 0x2c1b3c6d); hash ^= hash >>> 12; hash = Math.imul(hash, 0x297a2d39); hash ^= hash >>> 15;
  return (hash >>> 0) / 2 ** 32;
}
const pickAtRandom = (game, items, salt) => items[Math.floor(chance(game, salt) * items.length)];

// ---- Combat estimates --------------------------------------------------------------------

function attackEstimate(game, attacker, card, modifier = 0, defender = game.opponentOf?.(attacker)) {
  // The same Tempo the strike would get (engine/tempo.mjs): held this round, sized by the Speed lead read at Honor.
  const tempo = defender && game.hasTempoAdvantage(attacker, defender) ? game.tempoAmount(attacker, defender, "attack") : 0;
  const equipped = sum((attacker.equipment ?? []).map((item) => lastingAttack(game, item)));
  return attackPower(card) + attacker.atk + tempo + attacker.nextAttackPower + game.statusValue(attacker, "modifyAttackPower") + printedAttackBonus(game, card) + equipped + modifier;
}

function blockEstimate(game, defender, defenseCard, attacker, attackCard, zone, extraDefense = 0, { armor = true } = {}) {
  const piercing = game.statusValue(attacker, "piercing") + printedPiercing(game, attackCard);
  const printed = defenseCard ? guard(defenseCard) + printedGuardBonus(game, defenseCard) : 0;
  const guardCard = defender.guardCard && coversZone(defender.guardCard, zone) ? guard(defender.guardCard) : 0;
  return Math.max(0, defender.def + printed + guardCard + equipmentDefense(game, defender, zone, { armor }) + game.statusValue(defender, "modifyGuard") + game.statusValue(defender, "modifyDefense") + extraDefense - piercing);
}

// Whether the policy making the current decision may look at an opponent's hidden hand. Only Master
// peeks (owner decision 48); Student and Certified judge zones from public information only.
let peekAtHand = true;

/** The best guard a defender's hand offers in a zone; 0 when the deciding policy plays blind. */
function bestGuardInZone(game, defender, zone) {
  if (!peekAtHand) return 0;
  const guards = defender.hand.filter((card) => isDefenseCard(card) && coversZone(card, zone)).map((card) => guard(card) + printedGuardBonus(game, card));
  return guards.length ? Math.max(...guards) : 0;
}

/** Everything standing between an attack and the defender in a zone: equipment and the best guard. */
const zoneCover = (game, defender, zone) => equipmentDefense(game, defender, zone) + (defender.guardCard && coversZone(defender.guardCard, zone) ? guard(defender.guardCard) : 0) + bestGuardInZone(game, defender, zone);

const zonesFor = (card) => (isAnyZone(card) ? ZONES : [String(card?.zone ?? "").split(",")[0].trim()]);

/** The zone where the defender is most open; ties go to a zone the attacker's Belt Exam still needs. */
function openZone(game, attacker, defender, zones) {
  const examZones = attacker.examProgress?.zones ?? [];
  return minBy(zones, (zone) => zoneCover(game, defender, zone) * 10 + (examZones.includes(zone) ? 1 : 0));
}

function attackScore(game, attacker, defender, card) {
  const zone = openZone(game, attacker, defender, zonesFor(card));
  const coverage = peekAtHand ? defender.hand.filter((candidate) => isDefenseCard(candidate) && coversZone(candidate, zone)).length : 0;
  return attackPower(card) + printedAttackBonus(game, card) + printedPiercing(game, card) - coverage * 0.35 - zoneCover(game, defender, zone) * 0.25;
}

// ---- Targets in multiplayer --------------------------------------------------------------

// Opponents only: computers never choose a Friendly Fire target on purpose.
const legalTargets = (game, player) => (typeof game.legalTargets === "function" ? game.legalTargets(player) : []).filter((target) => typeof game.isOpponent !== "function" || game.isOpponent(player, target));

/** Finish a fighter this attack can knock out, otherwise press the weakest, otherwise the leader. */
function chooseTarget(game, attacker, card, targets) {
  const reach = (target) => attackEstimate(game, attacker, card, 0, target) - target.def - zoneCover(game, target, openZone(game, attacker, target, zonesFor(card)));
  const knockout = minBy(targets.filter((target) => target.hp <= reach(target)), (target) => target.hp);
  if (knockout) return knockout;
  return minBy(targets, (target) => target.hp - Math.max(0, reach(target)) * 1.5 - target.beltIndex * 0.5);
}

/** Two-seat games keep the engine's own target; with more seats the policy names one. */
function withTarget(game, action, profile) {
  if (game.players.length < 3 || !profile.choosesTargets || action.type !== "play-attack") return action;
  const attacker = game.players[action.playerId ?? game.activePlayer];
  const card = attacker.hand.find((candidate) => candidate.instanceId === action.cardId);
  const targets = legalTargets(game, attacker);
  const target = card && targets.length ? chooseTarget(game, attacker, card, targets) : null;
  return target ? { ...action, targetId: target.id } : action;
}

// ---- Market ------------------------------------------------------------------------------

function deckProfile(player) {
  const owned = ownedCards(player);
  return { attacks: owned.filter(isAttackCard).length, defenses: owned.filter(isDefenseCard).length, equipment: owned.filter(isEquipment).length, junk: owned.filter(isJunk).length, size: owned.length };
}

/** Certified mirrors the mat's market score: price, Focus, and filling thin card families. */
function balancedMarketScore(game, player, card) {
  const deck = deckProfile(player);
  const base = cost(card) * 2 + focus(card);
  if (isDefenseCard(card) && deck.defenses < 5) return base + 5;
  if (isAttackCard(card) && deck.attacks < 5) return base + 4;
  if (card.subtype === "Kata" && player.learnedCombos.length) return base + 3;
  if (isEquipment(card)) return base + 2;
  return base;
}

/** Master weighs what a card does for this deck: power, coverage, permanence and family balance. */
function plannedMarketScore(game, player, card) {
  const deck = deckProfile(player);
  let score = cardWorth(game, card) + cost(card) * 0.8;
  if (isAttackCard(card)) score += deck.attacks < 7 ? 3 : 0;
  if (isDefenseCard(card)) score += deck.defenses < 5 ? 3 : deck.defenses > 8 ? -2 : 0;
  if (isEquipment(card)) score += (deck.equipment < 4 ? 3 : 1) + permanentDefensePoints(game, card) * 3;
  if (card.subtype === "Kata" && player.learnedCombos.length) score += 1.5;
  return score;
}

/** Printed Speed a card grants its owner (structured effects only). */
const printedSpeed = (game, card) => printedAmount(game, card, { triggers: ["passive", "onPlay", "onEquip"], actions: ["modifySpeed"] });

/** What a weighted Market (an Auto style, content/auto-styles.json) reads off a card: printed data only. */
export const MARKET_FEATURES = Object.freeze({
  attack: (game, card) => attackPower(card) + printedAttackBonus(game, card) + lastingAttack(game, card),
  guard: (game, card) => guard(card) + printedGuardBonus(game, card) + permanentDefensePoints(game, card),
  focus: (game, card) => focus(card),
  speed: (game, card) => printedSpeed(game, card),
  cost: (game, card) => cost(card),
  kata: (game, card) => (card.subtype === "Kata" ? 1 : 0),
  equipment: (game, card) => (isEquipment(card) ? 1 : 0),
});

/** Master's planned score tilted by a style's weights: one generic score instead of a weight triple per style. */
function weightedMarketScore(game, player, card, weights = {}) {
  return plannedMarketScore(game, player, card) + sum(Object.entries(weights).map(([feature, weight]) => weight * MARKET_FEATURES[feature](game, card)));
}

const MARKET_SCORES = {
  "sticker-price": (game, player, card) => cost(card) + focus(card) * 0.5,
  balanced: balancedMarketScore,
  planned: plannedMarketScore,
  weighted: (game, player, card, profile) => weightedMarketScore(game, player, card, profile.marketWeights),
  // Game plans (coachedPolicy): buy for the plan's job, from printed stats only.
  power: (game, player, card) => cardScore(card, "aggression"),
  guard: (game, player, card) => cardScore(card, "fortress"),
};
/** Added to every card's score when spending all Focus: one more card always beats a better single card. */
const EVERY_CARD_COUNTS = 100;
/** Markets that buy the best set of cards the Focus allows, rather than the single best card. */
const PLANNED_MARKETS = new Set(["planned", "weighted"]);

function purchaseCandidates(game, player, legal) {
  return legal.filter((action) => action.type === "purchase")
    .map((action) => ({ action, card: game.market.find((card) => card.instanceId === action.cardId) }))
    .filter((entry) => entry.card)
    .map((entry) => ({ ...entry, price: game.purchaseCost(player, entry.card) }));
}

/** The best set of affordable cards within this Focus (the market row is small). */
function bestPurchasePlan(candidates, focusAvailable, score) {
  let best = { value: 0, picks: [] };
  const search = (index, budget, value, picks) => {
    if (value > best.value) best = { value, picks: [...picks] };
    for (let next = index; next < candidates.length; next += 1) {
      const candidate = candidates[next];
      if (candidate.price > budget || score(candidate) <= 0) continue;
      picks.push(candidate);
      search(next + 1, budget - candidate.price, value + score(candidate), picks);
      picks.pop();
    }
  };
  search(0, focusAvailable, 0, []);
  return best.picks;
}

function choosePurchase(game, player, legal, profile) {
  const budget = player.focus;
  const candidates = purchaseCandidates(game, player, legal);
  if (!candidates.length) return null;
  const score = (entry) => MARKET_SCORES[profile.market](game, player, entry.card, profile);
  // "Spend it all": the set that buys the most cards (the best such set first), whatever each adds.
  if (profile.spendFocus === "all") return maxBy(bestPurchasePlan(candidates, budget, (entry) => score(entry) + EVERY_CARD_COUNTS), score)?.action ?? null;
  if (PLANNED_MARKETS.has(profile.market)) return maxBy(bestPurchasePlan(candidates, budget, score), score)?.action ?? null;
  if (profile.market === "sticker-price") return maxBy(candidates, (entry) => score(entry) + chance(game, `buy:${entry.card.instanceId}`) * 3).action;
  return maxBy(candidates, score).action;
}

// ---- Look-ahead (Master) -----------------------------------------------------------------

/** Play a copy forward with Certified judgement for every seat until `done` says stop. */
function playOut(sim, done, maxSteps = 80) {
  const judge = SIMULATION_POLICY;
  for (let step = 0; step < maxSteps && sim.winner === null; step += 1) {
    if (sim.pendingChoice) {
      const choice = judge.chooseChoice(sim, sim.pendingChoice);
      if (!sim.resolveChoice(choice) && !sim.resolveChoice(sim.defaultChoice())) return;
      continue;
    }
    if (sim.phase === "Honor" || done(sim)) return;
    const legal = sim.getLegalActions();
    if (!legal.length || !sim.applyAction(judge.chooseAction(sim, legal))) return;
  }
}

const sameSide = (game, player, other) => Boolean(other) && (other.id === player.id || other.team === player.team);

/**
 * How the look-ahead weighs a table (a style's `evaluation` habit multiplies each term). The defaults are the level's
 * own numbers: HP, 0.45 per XP and 0.25 per Focus, with Speed and Momentum not counted.
 */
const DEFAULT_EVALUATION = Object.freeze({ ownHp: 1, foeHp: 1, xp: 1, focus: 1, speed: 0, momentum: 0 });
const evaluationOf = (profile) => (profile.evaluation ? { ...DEFAULT_EVALUATION, ...profile.evaluation } : DEFAULT_EVALUATION);

function fighterValue(sim, player, weights, hpWeight) {
  if (player.eliminated) return -20;
  const speed = weights.speed ? weights.speed * (num(player.speed) + num(player.tempSpeed)) : 0;
  // Momentum is counted in Hits' worth (a Hit or a Block fills perHit), so a weight of 1 values a Hit like 1 HP.
  const momentum = weights.momentum && typeof sim.momentum === "function" ? weights.momentum * sim.momentum(player) / (sim.comboRules?.momentum?.perHit || 25) : 0;
  return player.hp * hpWeight + (player.hp <= 0 ? -20 : 0) + player.xp * 0.45 * weights.xp + player.focus * 0.25 * weights.focus + speed + momentum;
}

/** Table value from one seat's point of view: its fighter against the average opponent. */
function evaluate(sim, seat, weights = DEFAULT_EVALUATION) {
  const me = sim.players[seat];
  if (sim.winner !== null) return sameSide(sim, me, sim.players[sim.winner]) ? WIN_SCORE : -WIN_SCORE;
  const foes = sim.players.filter((player) => player.id !== me.id && !sameSide(sim, me, player));
  return fighterValue(sim, me, weights, weights.ownHp) - sum(foes.map((foe) => fighterValue(sim, foe, weights, weights.foeHp))) / Math.max(1, foes.length);
}

/** Shuffle `cards` in place, in an order seeded from the table (`salt`) that never advances the game's RNG. */
function blindShuffle(game, cards, salt) {
  let state = Math.floor(chance(game, salt) * 2 ** 32) >>> 0;
  for (let index = cards.length - 1; index > 0; index -= 1) {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    const other = state % (index + 1);
    [cards[index], cards[other]] = [cards[other], cards[index]];
  }
  return cards;
}

/**
 * A copy of the table as a player who does not peek can know it: each opponent's hidden hand is dealt again from the
 * cards it could be (its hand and deck together), and the player's own deck is in an order it cannot know either, both
 * seeded from the table without advancing the game's RNG. Every option is weighed on the same deal, so the look-ahead
 * plays the odds instead of reading a hand or the next draw.
 */
function blindCopy(game, seat) {
  const sim = cloneGame(game);
  const me = sim.players[seat];
  if (!me) return sim;
  blindShuffle(game, me.deck ?? [], `blind-deck:${seat}`);
  for (const foe of sim.players) {
    if (foe.id === seat || sameSide(sim, me, foe) || !foe.hand?.length || !foe.deck?.length) continue;
    const unseen = blindShuffle(game, [...foe.hand, ...foe.deck], `blind:${foe.id}`);
    foe.hand.splice(0, foe.hand.length, ...unseen.slice(0, foe.hand.length));
    foe.deck.splice(0, foe.deck.length, ...unseen.slice(foe.hand.length));
  }
  return sim;
}

/** Try each option on its own copy, finish the current Yell, and score the result for `seat`. */
function bestBySimulation(game, seat, candidates, apply, profile) {
  const turnOwner = game.activePlayer;
  let best = null;
  for (const candidate of candidates) {
    let value;
    try {
      // Only a policy that peeks (Master, decision 48) looks ahead with the opponent's real hand.
      const sim = peekAtHand ? cloneGame(game) : blindCopy(game, seat);
      if (!apply(sim, candidate)) continue;
      playOut(sim, (state) => state.activePlayer !== turnOwner || state.phase !== "Yell");
      value = evaluate(sim, seat, evaluationOf(profile));
    } catch {
      continue;
    }
    if (!best || value > best.value) best = { candidate, value };
  }
  return best?.candidate ?? null;
}

// ---- Actions -----------------------------------------------------------------------------

const passOrHide = (legal) => legal.find((action) => action.type === "pass" || action.type === "hide") ?? legal[0];
const cardFor = (player, action) => player.hand.find((card) => card.instanceId === action.cardId);

function initiateAction(game, player, legal, profile) {
  const tag = typeof game.chooseTagAction === "function" ? game.chooseTagAction(player, legal) : null;
  if (tag) return tag;
  const equips = legal.filter((action) => action.type === "play-card").map((action) => ({ action, card: cardFor(player, action) })).filter((entry) => entry.card);
  if (equips.length) return profile.shuffledAttacks ? pickAtRandom(game, equips, "equip").action : maxBy(equips, (entry) => cardWorth(game, entry.card)).action;
  const activation = profile.activatesEquipment && legal.find((action) => action.type === "activate-equipment");
  return activation || passOrHide(legal);
}

/** Cards played once attacking is done: lockouts, and plays the engine says pay off only after more Attacks this turn. */
const waitsForAttacks = (game, player, card) => locksOwnAttacks(game, card)
  || (typeof game.cardWantsAttacksFirst === "function" && game.cardWantsAttacksFirst(player, card));

/** Support cards are played before attacks so their bonuses land; cards that wait for attacks are played after. */
function supportCardAction(game, player, legal, { afterAttacks }) {
  const options = legal.filter((action) => action.type === "play-card").map((action) => ({ action, card: cardFor(player, action) }))
    .filter(({ card }) => card && waitsForAttacks(game, player, card) === afterAttacks && player.hp > selfDamageAtHide(game, card) + 3);
  if (!options.length) return null;
  return maxBy(options, ({ card }) => (drawsCards(game, card) ? 10 : 0) + (card.subtype === "Kata" ? 2 : 0) + focus(card)).action;
}

/**
 * Turning a Defense into Focus in Yell. `practice`: "eager" (the default) any Defense, the one richest in Focus;
 * "spare" only a Defense beyond the best one in hand; "never" keeps them all.
 */
function practiceAction(game, player, legal, profile) {
  if (profile.practice === "never") return null;
  let options = legal.filter((action) => action.type === "practice").map((action) => ({ action, card: cardFor(player, action) })).filter((entry) => entry.card);
  if (profile.practice === "spare") {
    const best = maxBy(player.hand.filter(isDefenseCard), (card) => guard(card));
    options = options.filter(({ card }) => card !== best);
  }
  return maxBy(options, ({ card }) => focus(card) * 10 - guard(card))?.action ?? null;
}

function attackAction(game, player, legal, profile) {
  const attacks = legal.filter((action) => action.type === "play-attack" && cardFor(player, action));
  if (!attacks.length) return null;
  if (profile.shuffledAttacks) return pickAtRandom(game, attacks, "attack");
  if (profile.lookahead) {
    const candidates = attackCandidates(game, player, attacks, profile);
    const planned = bestBySimulation(game, player.id, candidates, (sim, action) => sim.applyAction(action), profile);
    if (planned) return planned;
  }
  const defender = defenderFor(game, player);
  if (!defender || !profile.readsOpponent) return maxBy(attacks, (action) => attackPower(cardFor(player, action)));
  return maxBy(attacks, (action) => attackScore(game, player, defender, cardFor(player, action)));
}

/** Every attack, aimed at each plausible target when there are more than two seats. */
function attackCandidates(game, player, attacks, profile) {
  const targets = game.players.length >= 3 ? legalTargets(game, player) : [];
  if (targets.length < 2) return attacks.map((action) => withTarget(game, action, profile));
  const shortlist = [...targets].sort((left, right) => left.hp - right.hp).slice(0, 3);
  return attacks.flatMap((action) => shortlist.map((target) => ({ ...action, targetId: target.id })));
}

function defenderFor(game, player) {
  if (game.players.length === 2) return game.players[1 - player.id];
  const targets = legalTargets(game, player);
  return targets.length ? minBy(targets, (target) => target.hp) : null;
}

/** A slotted Learned Combo (Second Printing): used whenever the engine offers it (it is offered only when it can finish). */
const comboAction = (legal) => legal.find((action) => action.type === "activate-combo") ?? null;

/** A standing Combo offer (a Second Printing Breakthrough): learned at once, forgetting the Combo known longest. */
const comboOfferAction = (legal) => legal.find((action) => action.type === "answer-combo-offer" && !action.decline) ?? null;

/** The current Location's action (Second Printing): taken while the fighter is healthy, since some cost HP. */
const sceneAction = (player, legal) => player.hp * 2 > player.maxHp ? legal.find((action) => action.type === "use-location") ?? null : null;

function yellAction(game, player, legal, profile) {
  // Cashing a Bad Habit (when the engine offers it) turns a dead card into Focus.
  return legal.find((action) => action.type === "bad-habit-focus")
    ?? sceneAction(player, legal)
    ?? comboAction(legal)
    ?? supportCardAction(game, player, legal, { afterAttacks: false })
    ?? practiceAction(game, player, legal, profile)
    ?? attackAction(game, player, legal, profile)
    ?? supportCardAction(game, player, legal, { afterAttacks: true })
    ?? passOrHide(legal);
}

function ascendAction(game, player, legal, profile) {
  const promote = legal.find((action) => action.type === "promote");
  if (promote) return promote;
  // Ascend-timed Consumables (purchase discounts, a Market reveal) are used before buying.
  const ascendCard = legal.find((action) => action.type === "play-card");
  if (ascendCard) return ascendCard;
  const recover = legal.find((action) => action.type === "recover-training-stripe");
  if (recover) return recover;
  // A Learned Combo of the Ascend window (Second Printing): `useCombos: "always"` cashes it before buying.
  const ascendCombo = profile.useCombos === "always" ? comboAction(legal) : null;
  if (ascendCombo) return ascendCombo;
  return choosePurchase(game, player, legal, profile) ?? passOrHide(legal);
}

function chooseActionFor(game, legal, profile) {
  if (legal.length === 1 && legal[0].type !== "resolve-choice") return legal[0];
  if (legal[0]?.type === "resolve-choice") return { type: "resolve-choice", playerId: legal[0].playerId, choice: chooseChoiceFor(game, game.getPendingChoice(), profile) };
  const player = game.players[game.activePlayer];
  const offer = comboOfferAction(legal);
  if (offer) return offer;
  if (game.phase === "Initiate") return initiateAction(game, player, legal, profile);
  if (game.phase === "Yell") return withTarget(game, yellAction(game, player, legal, profile), profile);
  if (game.phase === "Ascend") return ascendAction(game, player, legal, profile);
  return passOrHide(legal);
}

// ---- Choices -----------------------------------------------------------------------------

const optionIds = (pending) => pending.options.map((option) => option.id);
const cardsAmong = (cards, pending) => { const ids = new Set(optionIds(pending)); return cards.filter((card) => ids.has(card.instanceId)); };

function defenseChoice(game, pending, profile) {
  const defender = game.players[pending.playerId];
  const attacker = game.players[pending.attackerId];
  const attackCard = game.cardByInstance(pending.attackerId, pending.cardId);
  const defenses = cardsAmong(defender.hand, pending);
  if (!defenses.length || !attacker || !attackCard) return "pass";
  // A Learned Combo that commits this Defense (Second Printing): used whenever offered, like every Combo.
  const combo = pending.options.find((option) => String(option.id).startsWith("combo:"));
  if (combo && (!profile.lookahead || profile.useCombos === "always")) return combo.id;
  if (chance(game, `skip-defense:${pending.cardId}`) < profile.skipDefenseChance) return "pass";
  // `defendFrom`: below this expected damage the card is kept; at or above it a Defense is always played. The damage is
  // read before a Second Printing Armor soaks it: a style that defends from a threshold blocks everything it can.
  const mustDefend = profile.defendFrom !== undefined;
  if (mustDefend && expectedDamage(game, pending, defender, attacker, attackCard) < profile.defendFrom) return "pass";
  if (profile.defenseStyle === "biggest") return maxBy(defenses, (card) => guard(card)).instanceId;
  if (profile.lookahead) {
    const options = mustDefend ? optionIds(pending).filter((id) => id !== "pass") : optionIds(pending);
    const planned = bestBySimulation(game, defender.id, options, (sim, optionId) => sim.resolveChoice({ optionId }), profile);
    if (planned) return planned;
  }
  return efficientDefense(game, pending, defender, attacker, attackCard, defenses);
}

/** The damage an Attack would deal if the defender played no card (before a Second Printing Armor's DEF): the bot's own
 * estimate, from the table only. */
function expectedDamage(game, pending, defender, attacker, attackCard) {
  const attack = attackEstimate(game, attacker, attackCard, pending.reactionAttackModifier ?? 0, defender);
  const prevention = game.statusValue(defender, "preventDamage") + (pending.reactionPrevention ?? 0);
  return attack - blockEstimate(game, defender, null, attacker, attackCard, pending.zone, pending.reactionDefense ?? 0, { armor: false }) - prevention;
}

/** The mat's rule: the smallest Defense that fully blocks, otherwise the biggest one. */
function efficientDefense(game, pending, defender, attacker, attackCard, defenses) {
  const attack = attackEstimate(game, attacker, attackCard, pending.reactionAttackModifier ?? 0, defender);
  const prevention = game.statusValue(defender, "preventDamage") + (pending.reactionPrevention ?? 0);
  const ranked = defenses.map((card) => ({ card, block: blockEstimate(game, defender, card, attacker, attackCard, pending.zone, pending.reactionDefense ?? 0) + prevention }))
    .sort((left, right) => left.block - right.block || cardWorth(game, left.card) - cardWorth(game, right.card));
  return (ranked.find((entry) => entry.block >= attack) ?? ranked.at(-1)).card.instanceId;
}

/** How much a Reaction or Consumable softens an incoming Attack, from its printed effects. */
function reactionValue(game, defender, card) {
  let value = card.subtype === "Reaction Item" ? 0.5 : 0;
  for (const effect of allEffects(game, card).filter((candidate) => ["onAttackDeclared", "onPlay"].includes(candidate.trigger))) {
    const meanings = new Set([effectAction(effect), String(effect.effect ?? "").split(".").pop()]);
    const amount = num(effect.amount);
    if (["preventDamage", "reactionDefense", "modifyDefense", "modifyDefenseContribution"].some((meaning) => meanings.has(meaning))) value += Math.max(0, amount);
    else if (meanings.has("modifyAttackPower") && effect.target === "opponent") value += Math.max(0, -amount);
    else if (meanings.has("untargetable")) value += 10;
    else if (meanings.has("heal") && defender.hp <= defender.maxHp / 2) value += amount * 0.5;
  }
  return value;
}

/** What an Attack would still deal after the defender's best Block, before any Reaction. */
function reactionThreat(game, pending, defender, attacker, attackCard) {
  const bestBlock = Math.max(blockEstimate(game, defender, null, attacker, attackCard, pending.zone), ...cardsAmong(defender.hand, { options: pending.defenseOptions ?? [] }).map((card) => blockEstimate(game, defender, card, attacker, attackCard, pending.zone)));
  return attackEstimate(game, attacker, attackCard, pending.reactionAttackModifier ?? 0, defender) - bestBlock - game.statusValue(defender, "preventDamage") - (pending.reactionPrevention ?? 0) - (pending.reactionDefense ?? 0);
}

/** A style's Reaction rule: keep it under the threshold, otherwise use the best one (by look-ahead when planning). */
function thresholdReaction(game, pending, profile, { defender, attacker, attackCard, reactions, activations }) {
  if (reactionThreat(game, pending, defender, attacker, attackCard) < profile.reactionFrom) return "pass";
  if (profile.lookahead) {
    const planned = bestBySimulation(game, defender.id, optionIds(pending).filter((id) => id !== "pass"), (sim, optionId) => sim.resolveChoice({ optionId }), profile);
    if (planned) return planned;
  }
  const best = maxBy(reactions.filter((card) => reactionValue(game, defender, card) > 0), (card) => reactionValue(game, defender, card));
  return best?.instanceId ?? activations[0] ?? "pass";
}

function reactionChoice(game, pending, profile) {
  const defender = game.players[pending.playerId];
  const reactions = cardsAmong(defender.hand, pending);
  const activations = optionIds(pending).filter((id) => id.startsWith("activate:"));
  if ((!reactions.length && !activations.length) || chance(game, `reaction:${pending.cardId ?? pending.window}`) >= profile.reactionChance) return "pass";
  // An after-Block Reaction ("after you Block an Attack") only adds to the Block.
  if (pending.window === "after-block") return maxBy(reactions, (card) => cardWorth(game, card))?.instanceId ?? "pass";
  const attacker = game.players[pending.attackerId];
  const attackCard = game.cardByInstance(pending.attackerId, pending.cardId);
  if (!attacker || !attackCard) return "pass";
  // `reactionFrom`: below this threat the Reaction is kept; at or above it one is always used.
  if (profile.reactionFrom !== undefined) return thresholdReaction(game, pending, profile, { defender, attacker, attackCard, reactions, activations });
  if (profile.lookahead) {
    const planned = bestBySimulation(game, defender.id, optionIds(pending), (sim, optionId) => sim.resolveChoice({ optionId }), profile);
    if (planned) return planned;
  }
  const threat = reactionThreat(game, pending, defender, attacker, attackCard);
  const lastChance = !attacker.hand.some((card) => card.instanceId !== pending.cardId && isAttackCard(card));
  if (threat <= 0 && !lastChance) return "pass";
  const best = maxBy(reactions.filter((card) => reactionValue(game, defender, card) > 0), (card) => reactionValue(game, defender, card));
  return best?.instanceId ?? activations[0] ?? "pass";
}

function attackZoneChoice(game, pending, profile) {
  const zones = optionIds(pending);
  if (!profile.readsOpponent) return pickAtRandom(game, zones, `zone:${pending.cardId}`);
  if (profile.lookahead) {
    const planned = bestBySimulation(game, pending.playerId, zones, (sim, optionId) => sim.resolveChoice({ optionId }), profile);
    if (planned) return planned;
  }
  const attacker = game.players[pending.playerId];
  const defender = game.players[pending.targetId] ?? defenderFor(game, attacker);
  return defender ? openZone(game, attacker, defender, zones) : zones[0];
}

/** Take the opponent's best card; give up your own least useful one (Junk first when destroying). */
function cardMovementChoice(game, pending) {
  const chooser = game.players[pending.playerId];
  const owner = game.players[pending.targetPlayerId] ?? chooser;
  const cards = cardsAmong(pending.sourceZones?.flatMap((zone) => owner[zone] ?? []) ?? owner.hand, pending);
  if (!cards.length) return optionIds(pending)[0];
  if (!sameSide(game, chooser, owner)) return maxBy(cards, (card) => cardWorth(game, card)).instanceId;
  return minBy(cards, (card) => handWorth(game, owner, card)).instanceId;
}

function zoneChoice(game, pending) {
  const player = game.players[pending.playerId];
  const cards = cardsAmong((pending.sourceZones ?? []).flatMap((zone) => player[zone] ?? []), pending);
  return cards.length ? maxBy(cards, (card) => cardWorth(game, card)).instanceId : optionIds(pending)[0];
}

function hitChoice(game, pending) {
  const ids = optionIds(pending);
  const player = game.players[pending.playerId];
  const target = game.players[pending.targetPlayerId];
  const attacksLeft = player.hand.some(isAttackCard);
  if (ids.includes("cycle") && player.hand.some((card) => isJunk(card) || handWorth(game, player, card) < 1)) return "cycle";
  if (ids.includes("tempo-loss") && target?.tempo && !game.turnOrder.slice(0, game.turnOrderPosition + 1).includes(target.id)) return "tempo-loss";
  if (ids.includes("defense-guard-penalty") && attacksLeft) return "defense-guard-penalty";
  if (ids.includes("gain-focus")) return "gain-focus";
  return ids[0];
}

function deckLookChoice(game, pending) {
  const player = game.players[pending.playerId];
  const cards = cardsAmong(player.deck, pending);
  const best = maxBy(cards, (card) => handWorth(game, player, card));
  if (!best) return optionIds(pending)[0];
  const focusForSkipping = num(pending.focusIfNoMatch);
  return focusForSkipping && handWorth(game, player, best) < focusForSkipping * 1.5 ? "skip" : best.instanceId;
}

function cycleChoice(game, pending) {
  const player = game.players[pending.playerId];
  const worst = minBy(cardsAmong(player.hand, pending), (card) => handWorth(game, player, card));
  return worst && (isJunk(worst) || handWorth(game, player, worst) < 2.5) ? worst.instanceId : "skip";
}

function equipmentToggleChoice(game, pending) {
  const player = game.players[pending.playerId];
  const cards = cardsAmong(player.equipment, pending);
  const exhausted = cards.find((card) => game.equipmentIsExhausted(player, card));
  return (exhausted ?? maxBy(cards, (card) => cardWorth(game, card)))?.instanceId ?? optionIds(pending)[0];
}

/** Zone picks: aim your own attacks at open guard; steer the opponent's into your best guard. */
function structuredChoice(game, pending) {
  const ids = optionIds(pending);
  const player = game.players[pending.playerId];
  const stillAttacking = game.activePlayer === player.id && ["Initiate", "Yell"].includes(game.phase) && player.hand.some(isAttackCard);
  if (ids.includes("nextAttackPower:+1")) return stillAttacking || !ids.includes("nextDefenseGuard:+1") ? "nextAttackPower:+1" : "nextDefenseGuard:+1";
  if (ids.includes("attack") && ids.includes("defense")) return stillAttacking ? "attack" : "defense";
  if (ids.includes("counter")) return "counter";
  if (ids.includes("accept")) return "accept";
  // "Discard 1 card or choose another legal target": switch targets when possible, else give up the least useful card.
  const retarget = ids.find((id) => id.startsWith("retarget:"));
  if (retarget) return retarget;
  const discards = cardsAmong(player.hand, { options: ids.filter((id) => id.startsWith("discard:")).map((id) => ({ id: id.slice("discard:".length) })) });
  if (discards.length) return `discard:${minBy(discards, (card) => handWorth(game, player, card)).instanceId}`;
  if (ZONES.every((zone) => ids.includes(zone))) {
    if (pending.targetPlayerId !== undefined && pending.targetPlayerId !== null && pending.targetPlayerId !== player.id) return maxBy(ZONES, (zone) => zoneCover(game, player, zone));
    const foe = defenderFor(game, player);
    return foe ? openZone(game, player, foe, ZONES) : ids[0];
  }
  return ids.find((id) => id !== "skip") ?? ids[0];
}

// ---- Program choices (Second Printing) ------------------------------------------------------

/** Program steps that give up the cards they pick (to the discard, the deck, aside or destroyed): pick the least worth. */
const GIVING_UP = new Set(["discard", "bottomDeck", "destroyJunk", "exhaustSource"]);
const givesUpCards = (op) => GIVING_UP.has(op?.action) || ["deckBottom", "deckTop", "sourceEscrow", "discard"].includes(op?.options?.to);
/** The branches a labelled program choice offers, each valued from its own operations (effects less costs). */
function branchValues(op) {
  if (op?.action === "choice") return optionsOf(op).map((option) => sum((option.effects ?? []).map(operationValue)) - sum((option.costs ?? []).map(operationValue)));
  if (op?.options?.operation === "chooseMode") return op.options.modes.map((mode) => sum((mode.effects ?? []).map(operationValue)));
  return null;
}
/** The offered option ("option:<index>" or "<index>") whose branch is worth the most; null when the step has no branches. */
function bestBranch(pending, op, idOf) {
  const values = branchValues(op);
  if (!values) return null;
  return maxBy(pending.options.filter((option) => Number.isFinite(values[idOf(option)])), (option) => values[idOf(option)] - idOf(option) * 1e-6)?.id ?? null;
}

/** A choice a program asks after a play or a strike: a branch by its worth, or cards by what the step does with them. */
function programChoice(game, pending) {
  const step = pending.continuation?.queue?.[0]?.op;
  const request = pending.continuation?.request;
  if (request?.kind === "option") return bestBranch(pending, step, (option) => Number(String(option.id).replace("option:", "")));
  const player = game.players[pending.playerId];
  const cards = pending.options.filter((option) => option.id !== "done").map((option) => ({ id: option.id, card: game.choiceCard?.(player, option.id) })).filter((entry) => entry.card);
  if (!cards.length) return null;
  const mine = (entry) => typeof game.ownZoneOf !== "function" || Boolean(game.ownZoneOf(player, entry.id));
  const worth = (entry) => (mine(entry) ? handWorth(game, player, entry.card) : -cardWorth(game, entry.card));
  if (!givesUpCards(step)) return maxBy(cards, worth).id;
  const least = minBy(cards, worth);
  const optional = pending.options.some((option) => option.id === "done");
  return optional && !isJunk(least.card) && worth(least) >= 1 ? "done" : least.id;
}

/** A labelled choice on a card as it is played or declared (Wild Swing's Focus or Power, Cover Up's Guard or draw). */
function precommitChoice(game, pending) {
  const player = game.players[pending.playerId];
  const card = player.hand.find((entry) => entry.instanceId === pending.cardId) ?? game.choiceCard?.(player, pending.cardId);
  const step = programOf(game, card).find((op) => ["onPlay", "onAttackDeclared", "onDefenseDeclared"].includes(op.trigger) && op.action === "choice" && optionsOf(op).length);
  return bestBranch(pending, step, (option) => Number(option.id));
}

const CHOICE_HANDLERS = {
  defense: defenseChoice,
  reaction: reactionChoice,
  "attack-zone": attackZoneChoice,
  "card-movement": cardMovementChoice,
  "zone-choice": zoneChoice,
  "hit-choice": hitChoice,
  "incoming-attack-choice": () => "accept",
  "equipment-toggle": equipmentToggleChoice,
  "discard-or-destroy": () => "destroy",
  "deck-look": deckLookChoice,
  "cycle-discard-draw": cycleChoice,
  structured: structuredChoice,
  "sp-program": programChoice,
  "sp-precommit": precommitChoice,
};
// Student plays the combat windows (with its own slips) but leaves card upkeep to chance.
const STUDENT_RANDOM_KINDS = new Set(["card-movement", "zone-choice", "hit-choice", "incoming-attack-choice", "equipment-toggle", "discard-or-destroy", "deck-look", "cycle-discard-draw", "structured"]);

/**
 * How usable a Learned Combo is for a player (Second Printing), higher is better: first how well the player's own cards
 * meet what it needs (the engine's `comboDeckFit`: the Attack it plays, the cards it selects or spends, read from
 * printed data), then whether its window opens every turn (its own Yell), then how little Momentum it costs. Combos are
 * rare now (a Belt draft, a quiet Breakthrough), so a hunter learns the ones its deck can actually set up.
 */
function comboUsability(game, player, combo) {
  if (!combo) return -Infinity;
  const fit = typeof game.comboDeckFit === "function" ? game.comboDeckFit(player, combo) : 1;
  const everyTurn = (combo.comboWindow?.kind ?? "ownYell") === "ownYell" ? 1 : 0;
  return fit * 10 + everyTurn - num(combo.stats?.Momentum) / 1000;
}

/**
 * A plan that hunts Combos (`learnCombo: "always"`) keeps the Combos it can use most often: from a draft or a
 * Breakthrough it learns the most usable one (and keeps what it knows when no offer beats its least usable known
 * Combo); asked which to forget, it forgets the least usable. A same-sheet option names both (`<offer>|forget:<known>`).
 */
function comboDraftChoice(game, pending) {
  const player = game.players[pending.playerId];
  const usability = (instanceId) => comboUsability(game, player, game.comboCard?.(instanceId));
  const ids = optionIds(pending);
  const offers = ids.filter((id) => id !== "keep");
  if (pending.kind === "combo-forget") return minBy(offers, usability) ?? ids[0];
  const gain = (id) => { const [offer, old] = id.split("|forget:"); return usability(offer) - (old ? usability(old) : 0); };
  const best = maxBy(offers, gain);
  const known = typeof game.knownCombos === "function" ? game.knownCombos(player) : [];
  const full = ids.includes("keep") && known.length >= (game.comboRules?.known?.max ?? Infinity);
  if (best && full && usability(best.split("|forget:")[0]) <= Math.min(...known.map((card) => comboUsability(game, player, card)))) return "keep";
  return best ?? ids[0];
}

function chooseChoiceFor(game, pending, profile) {
  if (profile.randomUpkeep && STUDENT_RANDOM_KINDS.has(pending.kind)) return { optionId: pickAtRandom(game, optionIds(pending), `choice:${pending.kind}`) };
  if ((pending.kind === "combo-draft" || pending.kind === "combo-forget") && profile.learnCombo === "always") return { optionId: comboDraftChoice(game, pending) };
  const handler = CHOICE_HANDLERS[pending.kind];
  return { optionId: handler ? handler(game, pending, profile) : null };
}

// ---- Legality guard ----------------------------------------------------------------------

const sameAction = (left, right) => left.type === right.type && left.cardId === right.cardId && left.fighterIndex === right.fighterIndex;

/** Only actions the engine offered leave the policy (a target is added only if it is legal). */
function legalActionOrDefault(game, legal, action) {
  if (!action) return game.defaultAction(legal);
  const offered = legal.find((candidate) => sameAction(candidate, action));
  if (!offered) return game.defaultAction(legal);
  if (offered.type === "resolve-choice") return isOfferedChoice(game.pendingChoice, action.choice) ? action : { ...offered, choice: game.defaultChoice() };
  if (action.targetId === undefined) return offered;
  const attacker = game.players[game.activePlayer];
  return legalTargets(game, attacker).some((target) => target.id === action.targetId) ? { ...offered, targetId: action.targetId } : offered;
}

const isOfferedChoice = (pending, choice) => Boolean(pending) && pending.options.some((option) => option.id === choice?.optionId);

/**
 * Card-playing options (a Reaction, a Defense, a card to pick) are tried on a private copy
 * first; one that would leave the table in a broken state is swapped for the safest
 * alternative ("pass"/"skip" first). This keeps the policies from tripping engine gaps.
 */
function safeChoice(game, pending, choice) {
  const leavesTableIntact = (optionId) => {
    try {
      const sim = cloneGame(game);
      return sim.resolveChoice({ optionId }) && !sim.checkInvariants().length;
    } catch {
      return false;
    }
  };
  if (leavesTableIntact(choice.optionId)) return choice;
  const fallbacks = [...optionIds(pending)].sort((left, right) => Number(!["pass", "skip"].includes(left)) - Number(!["pass", "skip"].includes(right)));
  const safe = fallbacks.find((optionId) => optionId !== choice.optionId && leavesTableIntact(optionId));
  return safe ? { optionId: safe } : choice;
}

function guarded(choose, fallback) {
  try { return choose(); } catch { return fallback(); }
}

function withPeek(profile, decide) {
  const previous = peekAtHand;
  peekAtHand = Boolean(profile.peeksAtHand);
  try { return decide(); } finally { peekAtHand = previous; }
}

function buildPolicy(profile, { verifyChoices }) {
  return Object.freeze({
    level: profile.level,
    chooseAction(game, legalActions) {
      return withPeek(profile, () => guarded(() => aimedAtPart(profile, legalActions, legalActionOrDefault(game, legalActions, chooseActionFor(game, legalActions, profile))), () => game.defaultAction(legalActions)));
    },
    chooseChoice(game, pendingChoice = game.getPendingChoice()) {
      return withPeek(profile, () => {
        const pending = pendingChoice ?? game.pendingChoice;
        const choice = guarded(() => chooseChoiceFor(game, pending, profile), () => null);
        if (!isOfferedChoice(pending, choice)) return game.defaultChoice();
        return verifyChoices && pending.options.length > 1 ? guarded(() => safeChoice(game, pending, choice), () => choice) : choice;
      });
    },
  });
}

/** A policy for one difficulty level: `{ chooseAction(game, legalActions), chooseChoice(game, pendingChoice) }`. */
export function difficultyPolicy(level) {
  const profile = PROFILES[level];
  if (!profile) throw new Error(`Unknown difficulty ${level}. Choose one of: ${DIFFICULTIES.join(", ")}`);
  return buildPolicy(profile, { verifyChoices: true });
}

/**
 * A game plan on top of a difficulty: the same judgement with a few habits changed, so a coach can tell an agent on
 * auto how to fight ("forget the guard", "cover up") without new bot code. Plans are data (for example the Quarterly
 * Review's coaching calls in content/quarterly-review.json); only these habits can change:
 *   skipDefenseChance 0–1 (keep cards for attacking), reactionChance 0–1, defenseStyle "efficient" | "biggest",
 *   market "balanced" | "planned" | "sticker-price" | "power" | "guard", aimAtParts true | false.
 */
const isNumberIn = (value, low, high) => typeof value === "number" && Number.isFinite(value) && value >= low && value <= high;
const isIntegerIn = (value, low, high) => Number.isInteger(value) && value >= low && value <= high;
const isWeights = (value, keys, low, high) => Boolean(value) && typeof value === "object" && !Array.isArray(value)
  && Object.entries(value).every(([key, weight]) => keys.includes(key) && isNumberIn(weight, low, high));

const GAME_PLAN_HABITS = Object.freeze({
  skipDefenseChance: (value) => isNumberIn(value, 0, 1),
  reactionChance: (value) => isNumberIn(value, 0, 1),
  defenseStyle: (value) => value === "efficient" || value === "biggest",
  market: (value) => Object.hasOwn(MARKET_SCORES, value),
  // Auto styles (content/auto-styles.json, docs/auto-battle-plan.md §3.3). Every default is the level's own judgement.
  /** Weights −5..5 on printed features (MARKET_FEATURES), for `market: "weighted"`. */
  marketWeights: (value) => isWeights(value, Object.keys(MARKET_FEATURES), -5, 5),
  /** The smallest expected damage worth a Defense card (0 blocks everything). */
  defendFrom: (value) => isIntegerIn(value, 0, 6),
  /** The smallest threat worth a Reaction or an Equipment activation. */
  reactionFrom: (value) => isIntegerIn(value, 0, 6),
  practice: (value) => ["eager", "spare", "never"].includes(value),
  spendFocus: (value) => ["all", "planned", "save-for-combo"].includes(value),
  learnCombo: (value) => ["always", "leftover", "never"].includes(value),
  /** "always" uses every Combo the engine offers, even where the look-ahead would weigh it. */
  useCombos: (value) => ["always", "judged"].includes(value),
  /** Multipliers 0–3 on the look-ahead's table value (DEFAULT_EVALUATION). */
  evaluation: (value) => isWeights(value, Object.keys(DEFAULT_EVALUATION), 0, 3),
  aimAtParts: (value) => typeof value === "boolean", // engine/bots/aim-at-parts.mjs
});

/** Every reason a game plan's habits cannot be used (empty when they can). */
export function validateGamePlan(habits) {
  if (!habits || typeof habits !== "object") return ["game plan: habits must be an object"];
  return Object.entries(habits).flatMap(([key, value]) => !Object.hasOwn(GAME_PLAN_HABITS, key) ? [`game plan: unknown habit "${key}"`] : GAME_PLAN_HABITS[key](value) ? [] : [`game plan: ${key} cannot be ${JSON.stringify(value)}`]);
}

/**
 * A difficulty policy following a game plan's habits. `peeksAtHand: false` plays the level blind to the opponent's
 * hidden hand (an Auto style sees only what its player sees).
 */
export function coachedPolicy(level, habits = {}, { peeksAtHand } = {}) {
  const profile = PROFILES[level];
  if (!profile) throw new Error(`Unknown difficulty ${level}. Choose one of: ${DIFFICULTIES.join(", ")}`);
  const errors = validateGamePlan(habits);
  if (errors.length) throw new Error(errors.join("; "));
  return buildPolicy({ ...profile, ...habits, ...(peeksAtHand === undefined ? {} : { peeksAtHand: Boolean(peeksAtHand) }) }, { verifyChoices: true });
}

// Look-ahead copies are played forward with Certified judgement (never recursive look-ahead,
// and without re-verifying every choice on a further copy).
const SIMULATION_POLICY = buildPolicy(PROFILES.certified, { verifyChoices: false });
