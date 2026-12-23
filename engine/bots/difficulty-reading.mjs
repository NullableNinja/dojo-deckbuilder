// What the difficulty bots read from the table (engine/bots/difficulty.mjs): card facts from card data and effect
// programs (never a card ID or name), replay-safe randomness, combat estimates and targets, and whether this decision
// may peek at the opponent's hand.
import { attackPower, cost, focus, guard } from "./bots.mjs";
import { HEADLESS_RESOLVER_ACTIONS } from "../game-base.mjs";

// ---- Shared state and constants ------------------------------------------------------------

export const ZONES = ["High", "Mid", "Low"];
const EQUIPMENT_SUBTYPES = new Set(["Weapon", "Gear", "Defense Equipment"]);

// ---- Card facts (read from card data only) -----------------------------------------------

export const num = (value) => Number.parseInt(String(value ?? 0), 10) || 0;
const typeWords = (card) => [card?.cardType, card?.subtype, card?.category];
export const isJunk = (card) => typeWords(card).includes("Junk") || (card?.tags ?? []).includes("Junk");
export const isAttackCard = (card) => attackPower(card) > 0;
// Mirrors the engine: a Defense is a Technique or Starter printed as a Defense.
export const isDefenseCard = (card) => guard(card) > 0 && (card.subtype === "Defense" || card.details?.Type === "Defense");
export const isEquipment = (card) => EQUIPMENT_SUBTYPES.has(card?.subtype);
const isAnyZone = (card) => String(card?.zone ?? "").toLowerCase().includes("any");
const coversZone = (card, zone) => isAnyZone(card) || String(card?.zone ?? "").toLowerCase().split(",").map((entry) => entry.trim()).includes(String(zone ?? "").toLowerCase());
export const allEffects = (game, card) => (card ? game.effects.get(card.catalogId)?.effects ?? [] : []);
export const effectAction = (effect) => (effect.action === "custom" ? HEADLESS_RESOLVER_ACTIONS[effect.resolver] ?? effect.effect ?? "custom" : effect.action);
const unconditional = (effect) => !(effect.conditions ?? []).length;
export const sum = (values) => values.reduce((total, value) => total + value, 0);
export const maxBy = (items, score) => items.reduce((best, item) => (best === null || score(item) > score(best) ? item : best), null);
export const minBy = (items, score) => maxBy(items, (item) => -score(item));

export function printedAmount(game, card, { triggers, actions, targets = ["self", "source"] }) {
  return sum(allEffects(game, card)
    .filter((effect) => triggers.includes(effect.trigger) && actions.includes(effectAction(effect)) && targets.includes(effect.target ?? "self") && unconditional(effect))
    .map((effect) => num(effect.amount)));
}
export const printedAttackBonus = (game, card) => printedAmount(game, card, { triggers: ["passive", "onAttackDeclared"], actions: ["modifyAttackPower"] }) + programAmount(game, card, { triggers: ["passive", "onAttackDeclared"], actions: ["modifyAttackPower"] });
const printedPiercing = (game, card) => printedAmount(game, card, { triggers: ["passive", "onAttackDeclared"], actions: ["piercing"] });
export const printedGuardBonus = (game, card) => printedAmount(game, card, { triggers: ["onDefenseDeclared"], actions: ["modifyGuard", "modifyDefense", "preventDamage"] }) + programAmount(game, card, { triggers: ["onDefenseDeclared"], actions: ["modifyGuard"] });
export const selfDamageAtHide = (game, card) => printedAmount(game, card, { triggers: ["onHide"], actions: ["dealDamage"], targets: ["self"] });
// Cards that lock your own attacks or hide you from targeting are played once attacking is done.
export const locksOwnAttacks = (game, card) => allEffects(game, card).some((effect) => effect.trigger === "onPlay" && ["restrictAttack", "untargetable"].includes(effectAction(effect)));
const DEFENSE_CONTRIBUTIONS = new Set(["equipment.modifyDefenseContribution", "modifyDefenseContribution", "combat.modifyDefense", "modifyDefense"]);
const effectZones = (effect) => { const zones = (effect.conditions ?? []).find((condition) => condition.kind === "incomingZones")?.value; return Array.isArray(zones) && zones.length ? zones : ZONES; };
/** Permanent DEF an Equipment card grants while equipped, per zone it covers. */
const zoneDefenseEffects = (game, card) => allEffects(game, card).filter((effect) => effect.trigger === "passive" && DEFENSE_CONTRIBUTIONS.has(effectAction(effect)) && (effect.conditions ?? []).every((condition) => condition.kind === "incomingZones"));
/** Equipment DEF in a zone: structured passives (First Printing) and a Second Printing Armor's lasting DEF, unless
 * `armor` is false. */
const equipmentDefense = (game, player, zone, { armor = true } = {}) => sum(player.equipment.flatMap((card) => zoneDefenseEffects(game, card)).filter((effect) => effectZones(effect).includes(zone)).map((effect) => num(effect.amount)))
  + (armor ? sum(player.equipment.map((card) => lastingDefense(game, card, zone))) : 0);
/** Zone-points of permanent DEF, capped per zone: +1 everywhere beats +4 in one zone. */
export const permanentDefensePoints = (game, card) => sum(zoneDefenseEffects(game, card).map((effect) => Math.min(2, num(effect.amount)) * effectZones(effect).length))
  + sum(ZONES.map((zone) => Math.min(2, lastingDefense(game, card, zone))));
export const drawsCards = (game, card) => allEffects(game, card).some((effect) => effect.trigger === "onPlay" && effectAction(effect) === "draw") || programDraws(game, card);

// ---- Effect programs (Second Printing) ----------------------------------------------------
// A Second Printing card carries its rules as an effect program (engine/effects/effect-program.mjs) instead of structured
// effects, and its game hands it out plain (game.program). Programs are read generically: by trigger, action, target
// and amount.

/** What one unit of each action is worth to the card's owner, on the owner's side ("self"/"source"). */
const PROGRAM_ACTION_VALUE = /* @__PURE__ */ Object.freeze({ draw: 1.5, gainFocus: 1, heal: 0.7, applyStatus: 0.8, modifyAttackPower: 1, modifyGuard: 0.8, piercing: 0.8, grantFlow: 0.6, modifySpeed: 0.4, destroyJunk: 0.8, removeStatus: 0.4, loseHP: 1.5 });
/** Actions that hurt whoever they target: worth their value against an opponent, the opposite against yourself. */
const HARMFUL_ACTIONS = new Set(["loseHP"]);
/** Applying or removing a status helps the side that does it, whoever it lands on. */
const STATUS_ACTIONS = new Set(["applyStatus", "removeStatus"]);
/** How sure a trigger is to pay off: a Hit or a Block has to happen first. */
const TRIGGER_ODDS = /* @__PURE__ */ Object.freeze({ onHit: 0.7, onBlock: 0.6, afterResolve: 0.8, activate: 0.8, onHide: 0.8 });
/** A condition that may not hold, and the branch a player does not take. */
const CONDITIONAL_ODDS = 0.6;
const OPPONENTS = new Set(["opponent", "allOpponents"]);
export const programOf = (game, card) => (card && typeof game.program === "function" ? game.program(card) ?? [] : []);
export const optionsOf = (op) => (Array.isArray(op.options) ? op.options : Array.isArray(op.options?.options) ? op.options.options : []);

/** One operation's worth to its card's owner. Statuses a program applies help their side (its authors put the
 * harmful ones on opponents and Barrier or Rush Order on themselves); a `costs` list is paid, so it counts against. */
export function operationValue(op) {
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
export const lastingAttack = (game, card) => sum(lastingContributions(game, card).filter((lent) => /ATK/.test(lent.component ?? "")).map((lent) => num(lent.amount)));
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
export function cardWorth(game, card) {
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
export function handWorth(game, player, card) {
  const ownYell = game.activePlayer === player.id && ["Initiate", "Yell"].includes(game.phase);
  if (ownYell && isDefenseCard(card) && player.practiceUsed) return 0.5;
  return cardWorth(game, card);
}

export const ownedCards = (player) => [...player.deck, ...player.hand, ...player.discard, ...player.played];

// ---- Replay-safe randomness ---------------------------------------------------------------

/** The match record's event count: shuffle reports (docs/deck-shuffle.md) are presentation and never move a decision. */
const recordedEvents = (game) => typeof game.recordedEventCount === "function" ? game.recordedEventCount() : game.events?.length ?? 0;

/** A deterministic number in [0, 1) derived from the seeded RNG state without advancing it. */
export function chance(game, salt) {
  let hash = (num(game.rng?.state) ^ Math.imul(recordedEvents(game) + 1, 0x9e3779b1) ^ Math.imul(num(game.turns) + 1, 0x85ebca6b)) >>> 0;
  for (const character of String(salt)) hash = Math.imul(hash ^ character.charCodeAt(0), 0x01000193) >>> 0;
  hash ^= hash >>> 15; hash = Math.imul(hash, 0x2c1b3c6d); hash ^= hash >>> 12; hash = Math.imul(hash, 0x297a2d39); hash ^= hash >>> 15;
  return (hash >>> 0) / 2 ** 32;
}
/**
 * A seat's roll: `chance` keyed also on its policy's `rollKey`. A policy has none unless its spec asks for one, and
 * then rolls exactly as before; a measurement passes one to deal a judgement's rolls anew without changing the game.
 */
export const rollFor = (profile, game, salt) => chance(game, profile.rollKey ? `${profile.rollKey}:${salt}` : salt);
export const pickFor = (profile, game, items, salt) => items[Math.floor(rollFor(profile, game, salt) * items.length)];

// ---- Combat estimates --------------------------------------------------------------------

export function attackEstimate(game, attacker, card, modifier = 0, defender = game.opponentOf?.(attacker)) {
  // The same Tempo the strike would get (engine/tempo.mjs): held this round, sized by the Speed lead read at Honor.
  const tempo = defender && game.hasTempoAdvantage(attacker, defender) ? game.tempoAmount(attacker, defender, "attack") : 0;
  const equipped = sum((attacker.equipment ?? []).map((item) => lastingAttack(game, item)));
  return attackPower(card) + attacker.atk + tempo + attacker.nextAttackPower + game.statusValue(attacker, "modifyAttackPower") + printedAttackBonus(game, card) + equipped + modifier;
}

export function blockEstimate(game, defender, defenseCard, attacker, attackCard, zone, extraDefense = 0, { armor = true } = {}) {
  const piercing = game.statusValue(attacker, "piercing") + printedPiercing(game, attackCard);
  const printed = defenseCard ? guard(defenseCard) + printedGuardBonus(game, defenseCard) : 0;
  const guardCard = defender.guardCard && coversZone(defender.guardCard, zone) ? guard(defender.guardCard) : 0;
  return Math.max(0, defender.def + printed + guardCard + equipmentDefense(game, defender, zone, { armor }) + game.statusValue(defender, "modifyGuard") + game.statusValue(defender, "modifyDefense") + extraDefense - piercing);
}

// Whether the policy making the current decision may look at an opponent's hidden hand. Only Master
// peeks (owner decision 48); Student and Certified judge zones from public information only.
export let peekAtHand = true;

/** The best guard a defender's hand offers in a zone; 0 when the deciding policy plays blind. */
function bestGuardInZone(game, defender, zone) {
  if (!peekAtHand) return 0;
  const guards = defender.hand.filter((card) => isDefenseCard(card) && coversZone(card, zone)).map((card) => guard(card) + printedGuardBonus(game, card));
  return guards.length ? Math.max(...guards) : 0;
}

/** Everything standing between an attack and the defender in a zone: equipment and the best guard. */
export const zoneCover = (game, defender, zone) => equipmentDefense(game, defender, zone) + (defender.guardCard && coversZone(defender.guardCard, zone) ? guard(defender.guardCard) : 0) + bestGuardInZone(game, defender, zone);

const zonesFor = (card) => (isAnyZone(card) ? ZONES : [String(card?.zone ?? "").split(",")[0].trim()]);

/** The zone where the defender is most open; ties go to a zone the attacker's Belt Exam still needs. */
export function openZone(game, attacker, defender, zones) {
  const examZones = attacker.examProgress?.zones ?? [];
  return minBy(zones, (zone) => zoneCover(game, defender, zone) * 10 + (examZones.includes(zone) ? 1 : 0));
}

export function attackScore(game, attacker, defender, card) {
  const zone = openZone(game, attacker, defender, zonesFor(card));
  const coverage = peekAtHand ? defender.hand.filter((candidate) => isDefenseCard(candidate) && coversZone(candidate, zone)).length : 0;
  return attackPower(card) + printedAttackBonus(game, card) + printedPiercing(game, card) - coverage * 0.35 - zoneCover(game, defender, zone) * 0.25;
}

// ---- Targets in multiplayer --------------------------------------------------------------

// Opponents only: computers never choose a Friendly Fire target on purpose.
export const legalTargets = (game, player) => (typeof game.legalTargets === "function" ? game.legalTargets(player) : []).filter((target) => typeof game.isOpponent !== "function" || game.isOpponent(player, target));

/** Finish a fighter this attack can knock out, otherwise press the weakest, otherwise the leader. */
function chooseTarget(game, attacker, card, targets) {
  const reach = (target) => attackEstimate(game, attacker, card, 0, target) - target.def - zoneCover(game, target, openZone(game, attacker, target, zonesFor(card)));
  const knockout = minBy(targets.filter((target) => target.hp <= reach(target)), (target) => target.hp);
  if (knockout) return knockout;
  return minBy(targets, (target) => target.hp - Math.max(0, reach(target)) * 1.5 - target.beltIndex * 0.5);
}

/** Two-seat games keep the engine's own target; with more seats the policy names one. */
export function withTarget(game, action, profile) {
  if (game.players.length < 3 || !profile.choosesTargets || action.type !== "play-attack") return action;
  const attacker = game.players[action.playerId ?? game.activePlayer];
  const card = attacker.hand.find((candidate) => candidate.instanceId === action.cardId);
  const targets = legalTargets(game, attacker);
  const target = card && targets.length ? chooseTarget(game, attacker, card, targets) : null;
  return target ? { ...action, targetId: target.id } : action;
}


export function defenderFor(game, player) {
  if (game.players.length === 2) return game.players[1 - player.id];
  const targets = legalTargets(game, player);
  return targets.length ? minBy(targets, (target) => target.hp) : null;
}

/** Run `decide` with the peek setting of `profile` (the live `peekAtHand` above), restoring it after. */
export function withPeek(profile, decide) {
  const previous = peekAtHand;
  peekAtHand = Boolean(profile.peeksAtHand);
  try { return decide(); } finally { peekAtHand = previous; }
}
