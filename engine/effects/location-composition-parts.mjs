// The shared parts of the Location compositions (engine/effects/location-compositions.mjs): exact-shape matching, the
// printed frame an operation keeps, Location costs and how they are paid, the "first opportunity" limit, and the
// description a rewritten effect carries. Pure data in, data out: no card names or IDs, no game state.

/** True when `options` holds exactly these fields (besides `resolver`) with these values. */
export function exactly(options, expected) {
  const keys = Object.keys(options ?? {}).filter((key) => key !== "resolver");
  return keys.length === Object.keys(expected).length && keys.every((key) => JSON.stringify(options[key]) === JSON.stringify(expected[key]));
}

/** The printed trigger, conditions and limit an operation keeps when it is rewritten. */
export const frame = (op) => ({ ...(op.trigger ? { trigger: op.trigger } : {}), ...(op.conditions ? { conditions: op.conditions } : {}), ...(op.limit ? { limit: op.limit } : {}) });
export const isManualAction = (op) => (op.conditions ?? []).some((condition) => condition.kind === "locationEvent" && condition.value === "manualSceneAction");
export const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;
/** "Only while this Location is current": always true here, since only the current Location hears scene events and a
 * Scene Change waits for the enclosing action (and its choices) to finish. */
export const whileCurrent = (o) => (o.requireCurrentLocation !== undefined ? { requireCurrentLocation: true } : {});

/** Every Location card move shares these printed guarantees (no draw, no play, condition kept, never from Scrap). */
export const MOVE_GUARANTEES = { revealIfFromDiscard: true, countsAsDraw: false, countsAsPlay: false, preserveInstanceConditionReadiness: true, forbiddenFrom: ["Scrap", "Destroyed"] };

/** A Location's cost in a plain shape the interpreter pays, with its words for the choice label; null if unknown. */
export function locationCost(cost) {
  const amount = cost.amount ?? 1;
  if (cost.target === "chosenEquipment") return equipmentExhaustCost(cost);
  // "Spend the puddle": one of the scene's own counters, if it is still here.
  if (cost.action === "choice" && cost.target === "source" && cost.options?.resolver === "location.v3.spendSceneCounter" && typeof cost.options.key === "string" && Number.isInteger(cost.options.amount) && cost.options.amount > 0
    && exactly(cost.options, { key: cost.options.key, amount: cost.options.amount, requireAvailable: true }))
    return { op: { action: "choice", target: "source", options: { kind: "spendSceneCounter", key: cost.options.key, amount: cost.options.amount } }, words: `spend the ${cost.options.key}` };
  const type = cost.options?.filter?.type;
  const handMove = (action, verb) => {
    if (!(exactly(cost.options, { from: "hand", required: true }) || exactly(cost.options, { from: "hand", filter: { type }, required: true }))) return null;
    return { op: { action, target: "self", amount, options: { from: "hand", controllerChooses: true, excludeSource: true, ...(type ? { filter: { type } } : {}) } }, words: `${verb} ${type ? plural(amount, type) : plural(amount, "card")}` };
  };
  if (cost.target !== "self") return null;
  if (cost.action === "discard") return handMove("discard", "discard");
  if (cost.action === "bottomDeck") return handMove("bottomDeck", "bottom-deck");
  // "A player whose active fighter has at least 2 HP may lose 1 HP": a cost that never knocks its payer out.
  if (cost.action === "loseHP" && exactly(cost.options, { role: "cost", requireHPBefore: amount + 1, bypassProtection: true, noMomentum: true }))
    return { op: { action: "loseHP", target: "self", amount, options: { reason: "cost", bypassProtection: true, noMomentum: true } }, words: `lose ${amount} HP` };
  if (cost.action === "destroyJunk" && exactly(cost.options, { from: "hand", required: true, destination: "Destroyed" }))
    return { op: { action: "destroyJunk", target: "self", amount, options: { from: "hand" } }, words: `destroy ${amount} Junk` };
  // "Apply Wet Floor to your active fighter" as the price of the effect.
  if (cost.action === "applyStatus" && typeof cost.status === "string" && Number.isInteger(amount) && amount > 0 && Object.keys(cost.options ?? {}).every((key) => key === "contract"))
    return { op: { action: "applyStatus", target: "self", status: cost.status, amount }, words: `take ${amount} ${cost.status}` };
  // "Reveal 1 Kata from hand" (it stays in hand, is not played and makes no Focus).
  if (cost.action === "choice" && cost.options?.resolver === "location.v3.revealHandCards" && typeof cost.options.filter?.type === "string" && Number.isInteger(cost.options.count)
    && exactly(cost.options, { filter: { type: cost.options.filter.type }, count: cost.options.count, keepInHand: true, noPlayOrFocus: true }))
    return { op: { action: "choice", target: "self", options: { operation: "revealFromHand", type: cost.options.filter.type, amount: cost.options.count } }, words: `reveal ${plural(cost.options.count, cost.options.filter.type)}` };
  if (cost.action === "choice" && cost.options?.resolver === "location.v3.spendFocus" && Number.isInteger(cost.options.amount) && exactly(cost.options, { amount: cost.options.amount, requireExisting: true }))
    return { op: { action: "gainFocus", target: "self", amount: -cost.options.amount, options: { reason: "cost", requireExisting: true } }, words: `pay ${cost.options.amount} Focus` };
  if (cost.action === "choice" && cost.options?.resolver === "location.v3.moveCards") return moveCost(cost.options);
  // "Set aside 1 Attack from hand" until after this Hide's hand draw (it cannot be played or pay costs meanwhile); the
  // binding names the card the printed return brings back (returnReservedAfterHide).
  if (cost.action === "choice" && cost.options?.resolver === "location.v3.reserveHandAttack" && typeof cost.options.binding === "string" && exactly(cost.options, { one: true, binding: cost.options.binding }))
    return { op: { action: "choice", target: "self", options: { operation: "setHandCardAside", type: "Attack", release: "afterHideDraw" } }, words: "set aside 1 Attack until after your Hide draw", reserves: cost.options.binding };
  // "Take −2 first-strike Power": a change to the event's Attack, paid as it is declared.
  if (cost.action === "modifyAttackPower" && Number.isInteger(cost.amount) && cost.amount < 0 && exactly(cost.options, { scope: "eventAttackFirstStrike" }))
    return { op: { action: "modifyAttackPower", target: "self", amount: cost.amount, options: { scope: "eventAttackFirstStrike" } }, words: `take ${cost.amount} first-strike Power` };
  return null;
}

/** A card move printed as a payment: "move 1 Attack from your discard pile to your deck bottom", "discard 1 ready Weapon
 * equipped to your active fighter". */
function moveCost(o) {
  const type = o.filter?.type;
  if (typeof type === "string" && exactly(o, { from: "personalDiscard", to: "deckBottom", filter: { type }, min: 1, max: 1, ...MOVE_GUARANTEES }))
    return { op: { action: "choice", target: "self", options: { operation: "moveDiscardCard", type, to: "deckBottom" } }, words: `bottom-deck ${plural(1, type)} from your discard pile` };
  if (EQUIPMENT_TYPE[type] && exactly(o, { from: "activeEquipment", to: "personalDiscard", filter: { type, ready: true }, min: 1, max: 1, ...MOVE_GUARANTEES }))
    return { op: { action: "choice", target: "self", options: { operation: "discardChosenEquipmentAsCost", type: EQUIPMENT_TYPE[type], ready: true } }, words: `discard ${plural(1, `ready ${EQUIPMENT_TYPE[type]}`)}` };
  return null;
}

/** "Exhaust 1 ready Gear equipped to your active fighter": one ready item of that type, chosen by its controller; using it
 * wears it like any qualifying use. */
const EXHAUSTIBLE = new Set(["Weapon", "Gear", "Armor"]);
/** The equipment types a Location prints, by their card-type names ("Defense Equipment" is the engine's Armor). */
export const EQUIPMENT_TYPE = { Weapon: "Weapon", Gear: "Gear", Armor: "Armor", "Defense Equipment": "Armor" };
function equipmentExhaustCost(cost) {
  const printed = cost.options?.select?.filter?.type;
  const type = EQUIPMENT_TYPE[printed];
  // "1 ready two-Hand Weapon": a Weapon occupying exactly that many Hands.
  const hands = type === "Weapon" ? cost.options?.select?.filter?.hands : undefined;
  const filter = { type: printed, ...(hands !== undefined ? { hands } : {}) };
  const shape = { select: { owner: "self", attachedTo: "activeFighter", ready: true, filter }, required: true, qualifyingItemUse: true, naturalWear: "oncePerItemInstanceAndEnclosingActionAfterResolution" };
  if (cost.action !== "exhaustSource" || (cost.amount ?? 1) !== 1 || !EXHAUSTIBLE.has(type) || (hands !== undefined && hands !== 2) || !exactly(cost.options, shape)) return null;
  return { op: { action: "choice", target: "self", options: { operation: "exhaustChosenEquipmentAsCost", owner: "self", equipped: true, ready: true, unbroken: true, naturalWear: true, type, ...(hands ? { hands } : {}) } }, words: `exhaust ${plural(1, hands ? `two-Hand ${type}` : type)}` };
}

/** "Legally Equip 1 Gear from hand", printed as the required target of a payment (the card is chosen before paying). */
const isLegalEquipTarget = (target) => typeof target?.type === "string" && exactly(target, { from: "hand", type: target.type, distinctFromCosts: true, legalEquip: true });

/** Conditions an option needs before it is offered: what the printed text requires to exist before paying. */
function preflightConditions(options, then) {
  const conditions = [];
  // "Return 1 Attack from your discard pile": an Attack must be there before the cost is paid.
  const target = options.requiredTarget;
  // "Discard 1 other card to Equip 1 Gear": a Gear that can be equipped now, and other cards to pay with.
  if (isLegalEquipTarget(target)) conditions.push({ kind: "handHasLegalEquip", value: target.type, otherCards: options.costs.reduce((total, cost) => total + (cost.amount ?? 1), 0) });
  else if (target) {
    if (!exactly(target, { from: "personalDiscard", type: target.type, revealBeforePayment: true }) || typeof target.type !== "string") return null;
    conditions.push({ kind: "discardHasType", value: target.type });
  }
  // "Move that exact card": the event's card must still be in the discard pile.
  if ([].concat(then ?? []).some((child) => child.options?.resolver === "location.v3.moveCards" && child.options.requiredAtPreflight === true)) conditions.push({ kind: "eventCardInDiscard" });
  return conditions;
}

// The windows a payment is offered in, each the moment its scene event is heard: between actions in the player's own Yell
// (the scene action), after a purchase and its refill, after a played Defense Blocks (the block event comes after
// the Defense's own Block effects; the Reversal window opens only once its choice is answered), after a Learned
// Combo's whole payoff (the comboComplete event waits for it), and after a used Consumable returns to the Supply.
// After a Hit, the attacker's payment is asked once the strike is over (a Hit opens no Reversal window).
// Before a Consumable use is committed (consumableUseCommit), the use waits for the answer.
const PAY_WINDOWS = new Set(["betweenActionsInOwnYell", "afterPurchaseAndRefillBeforeExit", "afterDefenseBlockEffectsBeforeNormalReversalChoice", "afterFullComboPayoff", "afterActualReturnToSupply", "afterHitBeforeNormalReversal", "beforeConsumableCommit"]);

/** "Return that exact Attack after this Hide's normal hand draw": what setting it aside (a reserve cost of the same
 * payment, by its binding) already does; any other return keeps blocking. */
const isReturnOfReserved = (effect, bindings) => effect?.options?.resolver === "location.v3.returnReservedAfterHide" && bindings.includes(effect.options.binding)
  && exactly(effect.options, { binding: effect.options.binding, returnIsDraw: false, survivesSceneExit: true }) && !effect.then && !effect.conditions;

/**
 * "A player may pay X to Y": a labelled option whose costs are paid together before its effects. A manual scene action
 * is already the player's decision, so it is the only option; anywhere else "Not now" is offered too. A first
 * opportunity ("after each player's first purchase here each turn") is spent by that first event, paid or not.
 */
export function payCosts(op, o) {
  const allowed = { optional: true, costs: o.costs, preflightAllCostsAndRequiredTargets: true, atomicPayment: true, reserveLimitAtCommit: true,
    ...(o.window !== undefined ? { window: o.window } : {}), ...whileCurrent(o),
    ...(o.requiredTarget !== undefined ? { requiredTarget: o.requiredTarget } : {}), ...(o.firstOpportunity !== undefined ? { firstOpportunity: o.firstOpportunity } : {}) };
  if (!exactly(o, allowed) || !Array.isArray(o.costs) || !o.costs.length || (o.window !== undefined && !PAY_WINDOWS.has(o.window))) return null;
  const costs = o.costs.map(locationCost);
  const conditions = preflightConditions(o, op.then);
  if (costs.some((cost) => !cost) || !conditions) return null;
  const equip = isLegalEquipTarget(o.requiredTarget) ? equipAfterPayment(o.requiredTarget, costs, op.then) : null;
  if (o.requiredTarget && isLegalEquipTarget(o.requiredTarget) && !equip) return null;
  const reserved = costs.map((cost) => cost.reserves).filter(Boolean);
  const effects = equip ? [equip] : [].concat(op.then ?? []).filter((effect) => !isReturnOfReserved(effect, reserved));
  const benefit = describe(effects);
  const label = `${costs.map((cost) => cost.words).join(" and ")}${benefit ? `: ${benefit}` : ""}`;
  // The equipped card is chosen before the payment, so the payment is part of the equip (it never takes that card).
  const paid = { label: label[0].toUpperCase() + label.slice(1), ...(conditions.length ? { conditions } : {}), costs: equip ? [] : costs.map((cost) => cost.op), effects };
  const options = isManualAction(op) ? [paid] : [paid, { label: "Not now", effects: [] }];
  // A first opportunity is spent by its event, whatever is chosen.
  return withOpportunity(op, { action: "choice", target: "self", options });
}

/** "Discard 1 other hand card to legally Equip 1 Gear from hand": the Gear is chosen first, then the other cards are
 * discarded, then it is equipped as a normal hand equip (slots, Hands, replacement, printed Focus). Only discards from
 * hand can pay for it; null for anything else. */
function equipAfterPayment(target, costs, then) {
  const follow = [].concat(then ?? []);
  const shape = { type: target.type, count: 1, requireSelectedBeforeCosts: true, excludeDiscardedCostInstance: true, respectSlotsHandsPrerequisitesAndReplacement: true, preserveConditionReadinessAndUsage: true, printedFocus: "normalOwnTurnHandEquip" };
  if (follow.length !== 1 || follow[0].options?.resolver !== "location.v3.equipFromHand" || !exactly(follow[0].options, shape)) return null;
  if (!costs.every((cost) => cost.op.action === "discard" && !cost.op.options.filter)) return null;
  const discard = costs.reduce((total, cost) => total + cost.op.amount, 0);
  return { action: "choice", target: "self", options: { operation: "equipFromHand", type: EQUIPMENT_TYPE[target.type] ?? target.type, discard } };
}

/** The printed conditions a first opportunity's filter stands for (each must be printed on the operation too). */
const OWN_YELL = [{ kind: "ownTurn", value: true }, { kind: "phase", value: "Yell" }];
/** Scene events that name the card type they are about ("your first Kata here": a Kata event is about a Kata). */
const EVENTS_OF_TYPE = { beforeKataEffect: "Kata", kataResolved: "Kata" };
const OPPORTUNITY_FILTERS = {
  phase: (value) => value === "ownYell" ? OWN_YELL : null,
  ownYell: (value) => value === true ? OWN_YELL : null,
  // "Each player's first Attack (Kata) here": the event's card type, printed as a condition or named by the event itself.
  cardType: (value, op) => (op.conditions ?? []).some((condition) => condition.kind === "locationEvent" && EVENTS_OF_TYPE[condition.value] === value) ? [] : [{ kind: "cardType", value }],
  ownTurn: (value) => value === true ? [{ kind: "ownTurn", value: true }] : null,
  attackZone: (value) => [{ kind: "attackZone", value }],
  attackTag: (value) => [{ kind: "attackTag", value }],
  zoneEqualsPlayerBinding: (value) => typeof value === "string" ? [{ kind: "attackZoneEqualsBinding", value }] : null,
  hasFlowAtPlay: (value) => value === true ? [{ kind: "attackHasFlowAtPlay", value: true }] : null,
  actualDrawEarlierThisYell: (value) => value === true ? [{ kind: "actualDrawEarlierThisYell", value: true }] : null,
  targetHasStatusAtDeclaration: (value) => [{ kind: "targetHasStatusAtDeclaration", value }],
  targetZoneHasNoEquippedArmor: (value) => value === true ? [{ kind: "targetZoneHasEquippedArmor", value: false }] : null,
  paidExhaustCost: (value) => value === true ? [{ kind: "exhaustWasPaidCost", value: true }] : null,
  equippedType: (value) => [{ kind: "equippedType", value }],
  completedPurchaseType: (value) => [{ kind: "purchaseType", value }],
};
/** Conditions that name the event itself: they always decide whether an opportunity is spent. */
const EVENT_IDENTITY = new Set(["locationEvent", "actorIsPlayer"]);
export const sameCondition = (left, right) => left.kind === right.kind && left.value === right.value && (left.operator ?? "==") === (right.operator ?? "==") && left.target === right.target;

/**
 * The operation `inner` (no trigger, conditions or limit of its own) framed by the printed operation: its trigger,
 * conditions and limit, or, for "each player's first X here each turn", a conditional whose limit the first event
 * matching the opportunity's filter spends, with the other printed requirements checked after that. Null when the
 * opportunity is in a shape not known here.
 */
export function withOpportunity(op, inner) {
  const opportunity = op.options?.firstOpportunity;
  if (!opportunity) return { ...frame(op), ...inner };
  const shape = { scope: opportunity.scope, filter: opportunity.filter, sharedBy: "player+catalogId", consume: "firstMatchingActualEventWhileCurrentBeforeAdditionalEligibilityChecks", survivesTagAndSceneReturn: true };
  if (op.limit || !["turn", "round"].includes(opportunity.scope) || !opportunity.filter || typeof opportunity.filter !== "object" || !exactly(opportunity, shape)) return null;
  const filters = Object.entries(opportunity.filter).map(([field, value]) => OPPORTUNITY_FILTERS[field]?.(value, op) ?? null);
  if (filters.some((conditions) => !conditions)) return null;
  const printed = op.conditions ?? [];
  const filterConditions = filters.flat();
  if (!filterConditions.every((condition) => printed.some((entry) => sameCondition(entry, condition)))) return null;
  const spends = printed.filter((entry) => EVENT_IDENTITY.has(entry.kind) || filterConditions.some((condition) => sameCondition(entry, condition)));
  const eligible = printed.filter((entry) => !spends.includes(entry));
  const effect = eligible.length ? { action: "conditional", conditions: eligible, then: [inner] } : inner;
  return { ...(op.trigger ? { trigger: op.trigger } : {}), action: "conditional", conditions: spends, limit: { scope: opportunity.scope, count: 1, sharedBy: "player+catalogId" }, then: [effect] };
}

/** Short words for a Location's follow-up effects, for its choice label. */
export function describe(effects) {
  return effects.map((effect) => {
    const n = effect.amount === "all" ? "all" : effect.amount ?? 1;
    if (effect.action === "draw") return `draw ${n}`;
    if (effect.action === "discard") return `discard ${n}`;
    if (effect.action === "heal") return `recover ${n} HP`;
    if (effect.options?.resolver === "location.v3.afterBoundAction") { const after = describe([].concat(effect.then ?? [])); return after ? `${after} after that Consumable resolves` : null; }
    if (effect.action === "removeStatus") return `remove ${n} ${effect.status}`;
    if (effect.action === "applyStatus") return effect.target === "opponent" ? `give the target ${n} ${effect.status}` : `gain ${n} ${effect.status}`;
    if (effect.action === "modifySpeed") return `+${n} Speed while this scene lasts`;
    if (effect.options?.resolver === "location.v3.moveCards") return effect.options.to === "hand" ? `take back ${plural(1, effect.options.filter?.type ?? "card")}` : effect.options.exactInstance ? "put that card on top of your deck" : "top-deck your discard pile's top card";
    if (effect.options?.resolver === "location.v3.chooseSinkCleanse") return `clean off ${effect.options.statuses.join(" or ")}`;
    if (effect.options?.operation === "equipFromHand") return `equip ${plural(1, effect.options.type)}`;
    if (effect.options?.resolver === "location.v3.ignoreMatchingArmorForStrike") return "ignore all matching Armor DEF on that strike";
    if (effect.options?.resolver === "location.v3.readyEquipment") return `ready ${plural(1, effect.options.filter?.type ? EQUIPMENT_TYPE[effect.options.filter.type] ?? effect.options.filter.type : "item")}`;
    if (effect.action === "gainFocus") return `gain ${n} Focus`;
    if (effect.options?.resolver === "location.v3.registerNextAttack") { const power = [].concat(effect.then ?? [])[0]?.amount ?? 0; return `next Attack ${power >= 0 ? "+" : ""}${power} Power`; }
    return null;
  }).filter(Boolean).join(", ");
}
