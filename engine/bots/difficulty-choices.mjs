// How the difficulty bots answer the engine's pending choices (engine/bots/difficulty.mjs): Defenses and Reactions,
// zones, card movements, effect-program branches and Combo drafts.
import { focus, guard } from "./bots.mjs";
import { allEffects, attackEstimate, blockEstimate, cardWorth, defenderFor, effectAction, handWorth, isAttackCard, isJunk, maxBy, minBy, num, openZone, operationValue, optionsOf, pickFor, programOf, rollFor, sum, zoneCover, ZONES } from "./difficulty-reading.mjs";
import { bestBySimulation, sameSide } from "./difficulty-lookahead.mjs";

// ---- Choices -----------------------------------------------------------------------------

export const optionIds = (pending) => pending.options.map((option) => option.id);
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
  if (rollFor(profile, game, `skip-defense:${pending.cardId}`) < profile.skipDefenseChance) return "pass";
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
  if ((!reactions.length && !activations.length) || rollFor(profile, game, `reaction:${pending.cardId ?? pending.window}`) >= profile.reactionChance) return "pass";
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
  if (!profile.readsOpponent) return pickFor(profile, game, zones, `zone:${pending.cardId}`);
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
  // Ordering the bottom of the deck, deepest first: the bots keep the order the cards were seen in, as every bot did
  // before the choice was asked (choosing by worth would be a change to how bots play, measured on its own).
  if (request?.deepestFirst) return cards[0].id;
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
  // Field Prep (the Personnel Track): the same rule as cycling a card, one card at a time, "done" for a hand worth keeping.
  "field-prep": (game, pending) => { const card = cycleChoice(game, pending); return card === "skip" ? "done" : card; },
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

export function chooseChoiceFor(game, pending, profile) {
  if (profile.randomUpkeep && STUDENT_RANDOM_KINDS.has(pending.kind)) return { optionId: pickFor(profile, game, optionIds(pending), `choice:${pending.kind}`) };
  if ((pending.kind === "combo-draft" || pending.kind === "combo-forget") && profile.learnCombo === "always") return { optionId: comboDraftChoice(game, pending) };
  // A choice that names a recommended option (the coach's call between Boss Blitz stages) is answered with it.
  if (pending.recommended && pending.options?.some((option) => option.id === pending.recommended)) return { optionId: pending.recommended };
  const handler = CHOICE_HANDLERS[pending.kind];
  return { optionId: handler ? handler(game, pending, profile) : null };
}
