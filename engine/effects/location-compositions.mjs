/**
 * Second Printing Locations (redesign/combat-v3/location-overrides.mjs) print their effects as `location.v3.*`
 * resolvers. Each composition here rewrites one resolver, printed in exactly its published shape, into plain operations
 * the interpreter runs (engine/effects/effect-program.mjs). A resolver in any other shape is left as it is and keeps blocking
 * its card. Pure data in, data out: no card names or IDs, no game state.
 *
 * The scene vocabulary the plain operations use:
 *   choice { kind: "sceneCount", key, amount, threshold, amountFrom? }  count an event for this scene entry; at the
 *                                                                        threshold the scene changes (once per entry)
 *   choice { kind: "sceneChange" }                                     the scene changes after the enclosing action
 *   choice { kind: "forEachPlayer" } + then                            `then` runs once for each player, as that player
 *   choice { operation: "moveCards", from, to }                        one card moves between a player's own piles
 *   choice { kind: "markEventAttack", key } + then                     mark the event's Attack; `then` changes that Attack
 *   choice { kind: "attackSequence", key, match, mark } + then         record the event Attack's zone; on the matching
 *                                                                      sequence, mark the Attack and run `then`
 *   choice { kind: "sceneState", key, value }                          a value this scene entry keeps (a marked zone)
 *   choice { kind: "advanceSceneCycle", key, cycle }                   move that value to the next one in its cycle
 *   choice { kind: "claimZoneMarker", key } + then                     take the event zone's marker, if it is still there
 *   choice { kind: "sceneSpeed", amount }                              Speed for the player's fighter while this scene lasts
 *   choice { operation: "revealFromHand", type, amount }               reveal cards of a type from hand (they stay there)
 *   choice { operation: "readyChosenEquipment", type?, optional }      ready one of the player's exhausted equipped items
 *   choice { operation: "returnEquipmentToHand", type }                return one equipped item of a type to hand (or none)
 *   choice { operation: "equipFromHand", type }                        equip one card of a type from hand, as a hand equip
 *   choice { operation: "replaceMarketCard" }                          discard one face-up Market card and refill its slot
 *   choice { kind: "purchaseDiscount", amount, floor, filter?, bind? } this Market purchase costs less (purchasePrice)
 *   choice { operation: "moveDiscardCard", type, to }                  (a payment) one card of a type from discard to deck
 *   choice { operation: "discardChosenEquipmentAsCost", type, ready }  (a payment) discard one equipped item of a type
 *   choice { operation: "nextAttackRider", power, binding }            the next Attack this Yell takes it, named `binding`
 *   choice { kind: "afterEnclosingAction" } + then                     `then` waits until the enclosing action is over
 *   choice { kind: "keepHighestArmor", coverage }                      only the highest-DEF matching Armor counts
 *   choice { kind: "sceneAttackZones", zones } + then                  zones the event Attack may be declared in
 *   choice { kind: "replaceEventPrintedFocus" }                        the event Attack makes no printed Focus
 *   choice { kind: "asEventTarget" } + then                            the struck fighter's controller answers `then`
 *   choice { kind: "tempoPowerChange", amount }                        Tempo gives the event strike `amount` more
 *   choice { kind: "skipEventKata" }                                   the event Kata's effect does not happen
 *   choice { kind: "markHandBet" } / { kind: "settleHandBet" } + then  a revealed hand Attack as a bet; settling it
 *   choice { kind: "sceneDefenseMark", guard }                         the fighter's next played Defense gains Guard
 *
 * "Each player's first X here each turn" (firstOpportunity) is a limit the first matching event spends, written as a
 * conditional: the event and the opportunity's filter decide whether it is spent; the printed extra requirements
 * decide, after that, whether the effect happens.
 */
import { describe, EQUIPMENT_TYPE, exactly, frame, isManualAction, locationCost, MOVE_GUARANTEES, payCosts, plural, sameCondition, whileCurrent, withOpportunity } from "./location-composition-parts.mjs";

/** "Move ..." in the shapes the Locations print. A move may be printed with the scene's own options (a first
 * opportunity, its window, "only while current"); the move itself is then framed by withOpportunity. */
const MOVE_WINDOWS = new Set(["afterFullComboPayoff"]);
function moveCards(op, printed) {
  const { firstOpportunity, window, requireCurrentLocation, ...o } = printed;
  if ((window !== undefined && !MOVE_WINDOWS.has(window)) || (requireCurrentLocation !== undefined && requireCurrentLocation !== true)) return null;
  const inner = moveOperation(op, o);
  return inner && withOpportunity({ ...op, options: { firstOpportunity } }, inner);
}
function moveOperation(op, o) {
  const move = (from, to) => ({ action: "choice", target: "self", options: { operation: "moveCards", from, to } });
  // "Move the top card of their discard pile to their deck top, if any."
  if (exactly(o, { from: "personalDiscardTop", to: "deckTop", filter: {}, min: 0, max: 1, ...MOVE_GUARANTEES, search: false })) return move("discardTop", "deckTop");
  // "Return 1 Attack from their discard pile to hand."
  const type = o.filter?.type;
  // "May return 1 Attack from their discard pile to hand" (min 0): the player may take none.
  for (const min of [1, 0]) if (typeof type === "string" && exactly(o, { from: "personalDiscard", to: "hand", filter: { type }, min, max: 1, ...MOVE_GUARANTEES }))
    return { action: "choice", target: "self", options: { operation: "returnDiscardToHand", cardType: type, amount: 1, ...(min === 0 ? { optional: true } : {}) } };
  // "Move that exact (purchased) card from their discard pile to their deck top."
  if (exactly(o, { from: "personalDiscard", to: "deckTop", filter: {}, min: 1, max: 1, ...MOVE_GUARANTEES, exactInstance: "eventPurchasedCard", requiredAtPreflight: true })) return move("eventCard", "deckTop");
  // "May return 1 Armor equipped to their active fighter to hand": its leave-play instructions resolve as it leaves.
  if (EQUIPMENT_TYPE[type] && exactly(o, { from: "activeEquipment", to: "hand", filter: { type }, min: 0, max: 1, ...MOVE_GUARANTEES, resolveLeavePlayInstructions: true }))
    return { action: "choice", target: "self", options: { operation: "returnEquipmentToHand", type: EQUIPMENT_TYPE[type] } };
  return null;
}

/** "Ready 1 exhausted (Gear) equipped to their active fighter": its condition and its use limits stay as they are. */
function readyEquipment(op, o) {
  const type = o.filter?.type;
  if ((type !== undefined && !EQUIPMENT_TYPE[type]) || !exactly(o, { owner: "self", attachedTo: "activeFighter", requireExhausted: true, count: 1, optional: true, filter: type ? { type } : {}, preserveConditionAndUsageLimits: true })) return null;
  return { ...frame(op), action: "choice", target: "self", options: { operation: "readyChosenEquipment", owner: "self", equipped: true, exhausted: true, preserveCondition: true, preserveUseLimits: true, optional: true, ...(type ? { type: EQUIPMENT_TYPE[type] } : {}) } };
}

/**
 * "This Market purchase costs N less Focus, minimum M" (heard as the price is worked out: purchasePrice). Spent by the
 * completed paid purchase it applies to; "bindDiscountToPurchase" names it, so the purchase event can tell which
 * purchases this Location discounted.
 */
function modifyPurchaseCost(op, o) {
  const type = o.filter?.type;
  const shape = { amount: o.amount, minimumFinalValue: o.minimumFinalValue, marketOnly: true, ...(o.filter ? { filter: { type } } : {}), consumeOn: "completedPaidPurchase",
    ...(o.bindDiscountToPurchase !== undefined ? { bindDiscountToPurchase: o.bindDiscountToPurchase } : {}), ...(o.ownTurnOnly !== undefined ? { ownTurnOnly: true } : {}),
    ...(o.firstOpportunity !== undefined ? { firstOpportunity: o.firstOpportunity } : {}), window: "purchasePreflight", ...whileCurrent(o) };
  const ownTurnPrinted = (op.conditions ?? []).some((condition) => sameCondition(condition, { kind: "ownTurn", value: true }));
  if (!Number.isInteger(o.amount) || o.amount >= 0 || !Number.isInteger(o.minimumFinalValue) || o.minimumFinalValue < 0 || (o.filter && typeof type !== "string")
    || (o.ownTurnOnly && !ownTurnPrinted) || (o.bindDiscountToPurchase !== undefined && typeof o.bindDiscountToPurchase !== "string") || !exactly(o, shape)) return null;
  return withOpportunity(op, { action: "choice", target: "self", options: { kind: "purchaseDiscount", amount: -o.amount, floor: o.minimumFinalValue, ...(type ? { type } : {}), ...(o.bindDiscountToPurchase ? { bind: o.bindDiscountToPurchase } : {}) } });
}

/** "Their next Attack this Yell gets +3 Attack Power on its first strike" (it stays with the player if the Location
 * leaves): a rider the next Attack takes as it is declared, named so the scene can tell which Attack used it. */
function registerNextAttack(op, o) {
  const [bonus, ...rest] = [].concat(op.then ?? []);
  if (typeof o.key !== "string" || rest.length || !exactly(o, { key: o.key, expires: "thisYellEnd", survivesSceneExit: true, consume: "nextOwnAttackDeclaration" })) return null;
  if (bonus?.action !== "modifyAttackPower" || (bonus.target ?? "self") !== "self" || !Number.isInteger(bonus.amount) || bonus.then || bonus.conditions || !exactly(bonus.options, { scope: "eventAttackFirstStrike" })) return null;
  return { ...frame(op), action: "choice", target: "self", options: { operation: "nextAttackRider", power: bonus.amount, binding: o.key } };
}

/** "May discard 1 face-up Market card and immediately refill its slot" (not a purchase). */
function replaceMarketCard(op, o) {
  if (!exactly(o, { optional: true, count: 1, from: "currentFaceUpMarket", destination: "marketDiscard", refill: "immediateNormalSharedDeck", notPurchase: true })) return null;
  return { ...frame(op), action: "choice", target: "self", options: { operation: "replaceMarketCard" } };
}

/** "After the Nth such event here, Scene Change": a count shared by every player for this scene entry. */
// "After any player's third Attack card here in one Yell": a count of each player's own, for their current turn.
const PER_PLAYER_TURN = { scope: "player+currentYell+sceneEntry", sharedAcrossPlayers: false };
function countSceneEvents(op, o) {
  const amountFrom = o.amountFrom === "actuallyDestroyedOwnedJunkCount" ? "eventJunkCount" : undefined;
  const dedupe = amountFrom ? "destroyedInstanceEvent" : "eventId";
  const perPlayerTurn = o.scope === PER_PLAYER_TURN.scope;
  const expected = { key: o.key, amount: 1, ...(perPlayerTurn ? PER_PLAYER_TURN : { scope: "sceneEntry", sharedAcrossPlayers: true }), threshold: o.threshold, deduplicateBy: dedupe, requestSceneChangeAtThreshold: true,
    ...(amountFrom ? { amountFrom: o.amountFrom } : {}), ...whileCurrent(o) };
  if (typeof o.key !== "string" || !Number.isInteger(o.threshold) || o.threshold < 1 || !exactly(o, expected)) return null;
  return { ...frame(op), action: "choice", target: "source", options: { kind: "sceneCount", key: o.key, amount: 1, threshold: o.threshold, ...(amountFrom ? { amountFrom } : {}), ...(perPlayerTurn ? { perPlayerTurn: true } : {}) } };
}

const ZONE_NAMES = ["High", "Mid", "Low"];
const isZoneList = (value) => Array.isArray(value) && value.length > 0 && value.every((zone) => ZONE_NAMES.includes(zone));
const followUps = (op) => (op.then ? { then: [].concat(op.then) } : {});

/** "Mark that Attack" (read later by eventAttackMarked); `then` changes the marked Attack. */
function markEventAttack(op, o) {
  if (typeof o.key !== "string" || !exactly(o, { key: o.key, ...(o.firstOpportunity ? { firstOpportunity: o.firstOpportunity } : {}), ...whileCurrent(o) })) return null;
  return withOpportunity(op, { action: "choice", target: "self", options: { kind: "markEventAttack", key: o.key }, ...followUps(op) });
}

/** "A player's Nth Attack card here against the same fighter this Yell, if the first N used these zones in order": the
 * declared zones of a player's first Attack cards against one fighter this Yell and scene entry; the one that completes
 * the printed sequence is marked and gets `then`. */
function recordAttackSequence(op, o) {
  const expected = { key: o.key, scope: "player+targetFighter+currentYell+sceneEntry", record: "actualAttackCardDeclaredZone", match: o.match, firstThreeOnly: true, markMatchingAttack: o.markMatchingAttack, ignoreInterveningNonAttacks: true, ...whileCurrent(o) };
  if (typeof o.key !== "string" || typeof o.markMatchingAttack !== "string" || !isZoneList(o.match) || o.match.length !== 3 || !exactly(o, expected)) return null;
  return { ...frame(op), action: "choice", target: "self", options: { kind: "attackSequence", key: o.key, match: [...o.match], mark: o.markMatchingAttack }, ...followUps(op) };
}

/** "Mark Mid" / "place one High, one Mid and one Low marker here": a value this scene entry keeps. */
function setSceneState(op, o) {
  const value = o.value;
  // A zone, a list of zones, or a count of the scene's own counters ("place 1 shared puddle counter here").
  const counters = Number.isInteger(value) && value >= 0;
  if (typeof o.key !== "string" || !(ZONE_NAMES.includes(value) || isZoneList(value) || counters) || !exactly(o, { key: o.key, value, ...whileCurrent(o) })) return null;
  return { ...frame(op), action: "choice", target: "source", options: { kind: "sceneState", key: o.key, value } };
}

/** "Advance the mark High → Mid → Low → High". */
function advanceSceneCycle(op, o) {
  if (typeof o.key !== "string" || !isZoneList(o.cycle) || !exactly(o, { key: o.key, cycle: o.cycle, advances: 1, ...whileCurrent(o) })) return null;
  return { ...frame(op), action: "choice", target: "source", options: { kind: "advanceSceneCycle", key: o.key, cycle: [...o.cycle] } };
}

/** "At each legal Attack declaration, remove its zone's marker if present for +1 ...; after the last is removed, Scene
 * Change": the marker of the declared zone, taken as the Attack is declared (before Reactions). */
function claimZoneMarker(op, o) {
  const expected = { key: o.key, zoneFrom: "eventAttack.declaredZone", atomic: true, ifLastRemoved: "queueSceneChangeAfterEnclosingAction", window: "declarationBeforeReactions", ...whileCurrent(o) };
  if (typeof o.key !== "string" || !exactly(o, expected)) return null;
  return { ...frame(op), action: "choice", target: "source", options: { kind: "claimZoneMarker", key: o.key }, ...followUps(op) };
}

/**
 * A Location's own plain effect ("+1 Attack Power", "gains Flow", "remove 1 Barrier") printed with the scene's options:
 * "only while this Location is current" (always so: only the current Location hears its events) and a first
 * opportunity. Rewritten as the plain operation, framed by withOpportunity. Null when it is not such an effect.
 */
const SCENE_EFFECT_OPTIONS = {
  modifyAttackPower: (options) => exactly(options, { scope: "eventAttackFirstStrike" }) ? options : null,
  // "Ignores up to 2 matching Armor DEF for its first strike": Piercing (it only ever ignores the Armor DEF of the
  // strike's zone) held for the event's Attack, heard at its declaration (before Reactions) with or without that window.
  piercing: (options) => exactly(options, { component: "matchingArmorDEFOnly", scope: "eventAttackFirstStrike" })
    || exactly(options, { component: "matchingArmorDEFOnly", scope: "eventAttackFirstStrike", window: "declarationBeforeReactions" }) ? { scope: "eventAttackFirstStrike" } : null,
  grantFlow: (options) => exactly(options, { scope: "eventAttack", obeyExistingFirstFlowDrawPerTurn: true }) ? options : null,
  removeStatus: (options) => options,
  // "Gain 1 (extra) Focus" on the player's own turn, heard after the action that caused it.
  gainFocus: (options) => exactly(options, { kind: "explicitBonus", ownTurnOnly: true }) || exactly(options, { kind: "explicitBonus", ownTurnOnly: true, window: "afterCostPayingAction" }) ? { kind: "explicitBonus", ownTurnOnly: true } : null,
  // "Your Defense gets +2 Guard" for that strike, as the Defense is played (after its costs, before its own effects).
  // Printed with or without its window: a Location hears a played Defense only then.
  modifyGuard: (options) => exactly(options, { component: "eventPlayedDefense", scope: "eventStrike", window: "afterCostsBeforeDefenseEffects" }) || exactly(options, { component: "eventPlayedDefense", scope: "eventStrike" }) ? { component: "playedDefenseOnly" } : null,
};
function sceneEffect(op) {
  if (!(op.conditions ?? []).some((condition) => condition.kind === "locationEvent") || Array.isArray(op.options) || op.options?.resolver) return null;
  const { firstOpportunity, requireCurrentLocation, ...rest } = op.options ?? {};
  if ((firstOpportunity === undefined && requireCurrentLocation === undefined) || (requireCurrentLocation !== undefined && requireCurrentLocation !== true)) return null;
  const options = SCENE_EFFECT_OPTIONS[op.action]?.(rest);
  if (!options) return null;
  const { trigger: _trigger, conditions: _conditions, limit: _limit, options: _printed, ...effect } = op;
  return withOpportunity(op, { ...effect, ...(Object.keys(options).length ? { options } : {}) });
}

/** "Their then-active fighter has +1 Speed while this Location is current" (kept by the fighter's player). */
function sceneSpeed(op) {
  const expected = { bindTarget: "ownActiveFighterAtReveal", duration: "thisSceneEntry", appliesWhileBenched: true, preserveLockedInitiative: true };
  if (op.action !== "modifySpeed" || (op.target ?? "self") !== "self" || !Number.isInteger(op.amount) || !exactly(op.options, expected)) return null;
  return { ...frame(op), action: "choice", target: "self", options: { kind: "sceneSpeed", amount: op.amount } };
}

/** "Gain N bonus Focus" that only the player's own turn can give: a plain gain, on their own turn. */
function ownTurnBonusFocus(op) {
  if (op.action !== "gainFocus" || (op.target ?? "self") !== "self" || !Number.isInteger(op.amount) || op.amount < 1 || !exactly(op.options, { kind: "explicitBonus", ownTurnOnly: true })) return null;
  return { ...frame(op), action: "conditional", conditions: [...(op.conditions ?? []), { kind: "ownTurn", value: true }], then: [{ action: "gainFocus", target: "self", amount: op.amount }] };
}

/** "Inspect your deck's top card and leave it or bottom-deck it" (not a draw): keep it on top, or it goes to the bottom. */
function leaveOrBottomTopCard(op) {
  if (op.action !== "inspect" || op.amount !== 1 || (op.target ?? "self") !== "self" || !exactly(op.options, { from: "ownDeckTop", reshuffle: false, countsAsDraw: false, optional: true, choose: "leaveOnTopOrBottom" })) return null;
  return { ...frame(op), action: "inspect", target: "self", amount: 1, options: { countsAsDraw: false, remainder: { destination: "splitTopBottom" } } };
}

/** "Inspect up to 2 deck cards, return up to 1 to the top and bottom the rest" (not a draw, no reshuffle). */
function keepUpToOneOnTop(op) {
  if (op.action !== "inspect" || !Number.isInteger(op.amount) || op.amount < 1 || (op.target ?? "self") !== "self"
    || !exactly(op.options, { from: "ownDeckTop", reshuffle: false, countsAsDraw: false, chooseTop: { min: 0, max: 1 }, remainder: "deckBottom" })) return null;
  return { ...frame(op), action: "inspect", target: "self", amount: op.amount, options: { upTo: true, countsAsDraw: false, chooseTop: { min: 0, max: 1 }, remainder: "deckBottom" } };
}

/** Printed Location patterns with no resolver name: (op) => plain operation, or null. */
export const LOCATION_PATTERNS = [sceneEffect, sceneSpeed, ownTurnBonusFocus, leaveOrBottomTopCard, keepUpToOneOnTop];

/**
 * "Each player's first Defense played here each round may go to their deck top instead of its normal post-combat
 * discard": the event's Defense is offered back to its owner's deck top once the enclosing Attack is over (a Defense
 * that has moved, or stays in play by its own effect, is not). `onActualReplacement` happens only on an actual top-deck.
 */
function replaceDefenseDiscard(op, o) {
  const shape = { exactInstance: "eventDefenseCard", replacementDestination: "ownerDeckTop", optionalAtDiscard: true, onlyNormalPostCombatDiscard: true, cancelIfSourceMovesOrStaysOngoing: true,
    expires: "enclosingAttackEnd", onActualReplacement: o.onActualReplacement, ...(o.firstOpportunity !== undefined ? { firstOpportunity: o.firstOpportunity } : {}), ...whileCurrent(o) };
  if (!Array.isArray(o.onActualReplacement) || op.then || !exactly(o, shape)) return null;
  return withOpportunity(op, { action: "choice", target: "self", options: { kind: "replaceDefenseDiscard" }, then: o.onActualReplacement });
}

/**
 * "A player may discard 1 Attack from hand as part of a Market purchase to reduce its price by 2, minimum 1": a price
 * the purchase offers with its payment (the card discarded together with the Focus paid). Spent by the completed
 * purchase that used it; a declined or failed one spends nothing.
 */
function costedPurchaseDiscount(op, o) {
  const shape = { costs: o.costs, amount: o.amount, minimumFinalValue: o.minimumFinalValue, marketOnly: true, optional: true, preflightFinalPriceAndAllCostsTogether: true, atomicPurchase: true,
    consumeOn: "completedPaidPurchase", bindDiscountToPurchase: o.bindDiscountToPurchase, window: "purchasePreflight", ...whileCurrent(o) };
  const [cost, ...more] = Array.isArray(o.costs) ? o.costs : [];
  const paid = cost && locationCost(cost)?.op;
  if (more.length || paid?.action !== "discard" || typeof paid.options.filter?.type !== "string" || !Number.isInteger(o.amount) || o.amount >= 0
    || !Number.isInteger(o.minimumFinalValue) || o.minimumFinalValue < 0 || typeof o.bindDiscountToPurchase !== "string" || !exactly(o, shape)) return null;
  return { ...frame(op), action: "choice", target: "self", options: { kind: "costedPurchaseDiscount", amount: -o.amount, floor: o.minimumFinalValue, bind: o.bindDiscountToPurchase, discard: { type: paid.options.filter.type, amount: paid.amount } } };
}

/**
 * "Each player secretly chooses High, Mid or Low; reveal all choices together": each player in turn (as forEachPlayer)
 * chooses a zone the scene keeps for them under `bindPerPlayer` until it ends; the choices are shown together once the
 * last is made.
 */
function simultaneousZoneChoices(op, o) {
  const shape = { playersOnly: true, zones: o.zones, bindPerPlayer: o.bindPerPlayer, revealTogether: true, expires: "sceneExit", ...whileCurrent(o) };
  if (!isZoneList(o.zones) || o.zones.length < 2 || typeof o.bindPerPlayer !== "string" || op.target !== "source" || op.then || !exactly(o, shape)) return null;
  const key = o.bindPerPlayer;
  return { ...frame(op), action: "choice", target: "source", options: { kind: "forEachPlayer" }, then: [{ action: "choice", target: "self", options: { kind: "playerSceneZone", key, zones: [...o.zones] } }] };
}

/** "After actual Hits have occurred in all three zones here": the event strike's zone collected for this scene entry;
 * once every required value is in, the scene changes. */
function collectSceneValues(op, o) {
  if (typeof o.key !== "string" || !isZoneList(o.required) || op.then || !exactly(o, { key: o.key, valueFrom: "eventStrike.zone", required: o.required, onComplete: "requestSceneChange", ...whileCurrent(o) })) return null;
  return { ...frame(op), action: "choice", target: "source", options: { kind: "collectSceneZone", key: o.key, required: [...o.required] } };
}

/** "You may draw 1 card, then discard 1 card" (each player's first such event here each round). */
function optionalCycle(op, o) {
  const shape = { draw: o.draw, discard: o.discard, ...(o.firstOpportunity !== undefined ? { firstOpportunity: o.firstOpportunity } : {}), ...whileCurrent(o) };
  if (!Number.isInteger(o.draw) || o.draw < 1 || !Number.isInteger(o.discard) || o.discard < 1 || op.then || !exactly(o, shape)) return null;
  const cycle = { label: `Draw ${o.draw}, then discard ${o.discard}`, effects: [{ action: "draw", target: "self", amount: o.draw }, { action: "discard", target: "self", amount: o.discard, options: { from: "hand", controllerChooses: true } }] };
  return withOpportunity(op, { action: "choice", target: "self", options: [cycle, { label: "Not now", effects: [] }] });
}

// ---------- Card unlocks wave 6: the last Locations ----------

/** "After your first Attack here each own turn, if its first strike was Blocked and its surviving target has at least N
 * permanent items equipped, that target loses 1 HP directly" (never a Boss: the printed conditions say so). */
function taxOverequippedTarget(op, o) {
  const shape = { firstStrikeOnly: true, minimumEquippedItems: o.minimumEquippedItems, requireTargetSurvives: true, firstOpportunity: o.firstOpportunity, ...whileCurrent(o) };
  if (!isCount(o.minimumEquippedItems) || !Array.isArray(op.then) || !op.then.length || !exactly(o, shape)) return null;
  const overequipped = [{ kind: "targetPermanentEquipmentCount", operator: ">=", value: o.minimumEquippedItems }, { kind: "eventTargetStillConscious", value: true }];
  return withOpportunity(op, { action: "conditional", conditions: overequipped, then: [].concat(op.then) });
}
const isCount = (value) => Number.isInteger(value) && value > 0;

/** "Each player may reveal and mark 1 Attack in hand as a bet" (On Reveal, each player in turn): one Attack instance,
 * revealed, that this scene entry remembers for its player. */
function markHandBet(op, o) {
  if (op.then || !exactly(o, { optional: true, onePhysicalInstance: true })) return null;
  return { ...frame(op), action: "choice", target: "self", options: { kind: "markHandBet", type: "Attack" } };
}

/** "When that exact card is played here, draw 2 after it resolves if its first strike dealt at least 3 HP; otherwise lose
 * 1 HP directly. Each bet pays once": the bet is settled (cleared) before either result resolves. */
function settleHandBet(op, o) {
  const shape = { thresholdActualFirstStrikeLoss: o.thresholdActualFirstStrikeLoss, onSuccess: o.onSuccess, onFailure: o.onFailure, consumeBeforeResolution: true, ...whileCurrent(o) };
  if (!isCount(o.thresholdActualFirstStrikeLoss) || !Array.isArray(o.onSuccess) || !Array.isArray(o.onFailure) || !exactly(o, shape)) return null;
  const result = { action: "conditional", conditions: [{ kind: "firstStrikeHPLoss", operator: ">=", value: o.thresholdActualFirstStrikeLoss }], then: o.onSuccess, else: o.onFailure };
  return { ...frame(op), action: "choice", target: "self", options: { kind: "settleHandBet" }, then: [result, ...[].concat(op.then ?? [])] };
}

/** "After your first Kata here fully resolves, mark your active fighter: its next played Defense gains +N Guard, then
 * clears the mark" (a new mark replaces an old one; it ends at your next Initiate or when this scene leaves). */
function nextPlayedDefenseGuard(op, o) {
  const shape = { guard: o.guard, bindCurrentFighter: true, expires: "nextInitiateOrSceneExit", stacking: "replace", firstOpportunity: o.firstOpportunity, ...whileCurrent(o) };
  if (!isCount(o.guard) || op.then || !exactly(o, shape)) return null;
  return withOpportunity(op, { action: "choice", target: "self", options: { kind: "sceneDefenseMark", guard: o.guard } });
}

/** "When you play your first Kata here during your Yell, you may skip its effect to gain N bonus Focus" (its play, costs
 * and printed Focus stay as they are); `then` follows a skip. */
function skipKataForFocus(op, o) {
  const shape = { bonusFocus: o.bonusFocus, payMandatoryCosts: true, preservePrintedFocus: true, firstOpportunity: o.firstOpportunity, ...whileCurrent(o) };
  if (!isCount(o.bonusFocus) || !exactly(o, shape)) return null;
  const skip = { label: `Skip this Kata's effect: gain ${o.bonusFocus} Focus`, effects: [{ action: "choice", target: "self", options: { kind: "skipEventKata" } }, { action: "gainFocus", target: "self", amount: o.bonusFocus }, ...[].concat(op.then ?? [])] };
  // Resolving the Kata as printed comes first (what a computer player takes).
  return withOpportunity(op, { action: "choice", target: "self", options: [{ label: "Resolve it", effects: [] }, skip] });
}

/** "Each player's first Attack here during their Yell may generate 0 printed Focus to gain Flow; choose before its
 * printed Focus gain": asked as the Attack is declared (before Reactions); the follow-up is the Flow. */
function replacePrintedFocusForFlow(op, o) {
  const shape = { optional: true, card: "eventAttackCard", replacePrintedFocusGain: 0, keepExplicitBonusFocus: true, zeroDoesNotConsumeDenied: true, firstOpportunity: o.firstOpportunity, window: "beforePrintedFocusGain", ...whileCurrent(o) };
  if (!Array.isArray(op.then) || !op.then.length || !exactly(o, shape)) return null;
  const replace = { label: "No printed Focus from this Attack: it gains Flow", effects: [{ action: "choice", target: "self", options: { kind: "replaceEventPrintedFocus" } }, ...op.then] };
  // Keeping the printed Focus comes first (what a computer player takes).
  return withOpportunity(op, { action: "choice", target: "self", options: [{ label: "Keep its printed Focus", effects: [] }, replace] });
}

/** "Tempo gives +2 Attack Power instead of +1 to its first strike" (a normal legal Tempo spend on the marked Attack):
 * the Attack is marked, and the spend gives the difference. */
function replaceTempoAttackBonus(op, o) {
  const shape = { from: o.from, to: o.to, scope: "eventAttackFirstStrike", requireNormalLegalTempoSpend: true, markAttack: o.markAttack, ...whileCurrent(o) };
  if (!Number.isInteger(o.from) || !Number.isInteger(o.to) || o.to <= o.from || typeof o.markAttack !== "string" || op.then || !exactly(o, shape)) return null;
  return { ...frame(op), action: "choice", target: "self", options: { kind: "markEventAttack", key: o.markAttack }, then: [{ action: "choice", target: "self", options: { kind: "tempoPowerChange", amount: o.to - o.from } }] };
}

/** "Do these, in the order listed": the printed follow-ups under the printed trigger and conditions. */
function resolveListed(op, o) {
  if (!Array.isArray(op.then) || !op.then.length || !exactly(o, { order: "listed", ...whileCurrent(o) })) return null;
  return { ...frame(op), action: "conditional", then: [].concat(op.then) };
}

/** "May use High, Mid or Low (respecting all restrictions)": the event's Attack may be declared in any of these zones,
 * offered with its zone choice; then the printed follow-up (a bonus when its zone differs from the one before). */
function chooseAttackZone(op, o) {
  const shape = { optional: true, zones: o.zones, scope: "eventAttack", respectStapledAndAllProhibitions: true, compareWith: "mostRecentOtherAttackAgainstSameFighterThisYell",
    snapshotPreviousBeforeRecordingCurrent: true, firstOpportunity: o.firstOpportunity, window: "legalZoneSelectionBeforeDeclarationCommit", ...whileCurrent(o) };
  if (!isZoneList(o.zones) || !exactly(o, shape)) return null;
  return withOpportunity(op, { action: "choice", target: "self", options: { kind: "sceneAttackZones", zones: [...o.zones] }, ...followUps(op) });
}

/** "Only the highest-DEF matching Armor card contributes Armor DEF to its first strike" (the event's Attack, marked;
 * the matching Armor the struck fighter wears is counted under the printed name for the exit). */
function keepHighestArmor(op, o) {
  const shape = { scope: "eventAttackFirstStrike", keep: "highestCurrentDEF", evaluation: "strikeComparisonAfterIndividualArmorIgnores", tieChoice: "defenderIfPlayer", preserveOtherArmorAbilities: true,
    applyTotalArmorTransformsThenPiercing: true, snapshotEquippedCoverageCount: o.snapshotEquippedCoverageCount, markAttack: o.markAttack, firstOpportunity: o.firstOpportunity, ...whileCurrent(o) };
  if (typeof o.snapshotEquippedCoverageCount !== "string" || typeof o.markAttack !== "string" || op.then || !exactly(o, shape)) return null;
  return withOpportunity(op, { action: "choice", target: "self", options: { kind: "markEventAttack", key: o.markAttack }, then: [{ action: "choice", target: "self", options: { kind: "keepHighestArmor", coverage: o.snapshotEquippedCoverageCount } }] });
}

/** "Reveal 1 High-only Defense and 1 Low-only Defense from hand" (a manual scene action; they stay in hand): the reveal is
 * the action's price, its follow-up the benefit. */
function revealZoneDefenses(op, o) {
  if (!isManualAction(op) || !Array.isArray(op.then) || !exactly(o, { from: "hand", distinctInstances: true, keepInHand: true, window: "betweenActionsInOwnYell", ...whileCurrent(o) })) return null;
  const reveal = { action: "choice", target: "self", options: { operation: "revealFromHand", type: "Defense", amount: 2, onlyZones: ["High", "Low"] } };
  const benefit = describe(op.then);
  return { ...frame(op), action: "choice", target: "self", options: [{ label: `Reveal a High-only and a Low-only Defense${benefit ? `: ${benefit}` : ""}`, costs: [reveal], effects: [].concat(op.then) }] };
}

/** "The struck fighter's controller may discard 1 hand card; otherwise they return 1 Gear equipped to that fighter to
 * hand, if any" (never asked of a Boss): their choice; an actual return runs the printed follow-up. */
function offerDefenderPayment(op, o) {
  const [cost, ...more] = Array.isArray(o.costs) ? o.costs : [];
  const [decline, ...rest] = Array.isArray(o.onDecline) ? o.onDecline : [];
  const shape = { costs: o.costs, optional: true, bossBranch: "noEffect", onDecline: o.onDecline, ...whileCurrent(o) };
  if (more.length || rest.length || op.then || !exactly(o, shape)) return null;
  if (cost?.action !== "discard" || cost.target !== "opponent" || !isCount(cost.amount) || !exactly(cost.options, { from: "defenderControllerHand", required: true })) return null;
  const type = decline?.options?.filter?.type;
  const gear = { from: "eventDefenderEquipment", to: "ownerHand", filter: { type }, min: 0, max: 1, ...MOVE_GUARANTEES, chooseBy: "defenderController", attachedTo: "exactStruckFighter", resolveLeavePlayInstructions: true };
  if (decline?.action !== "choice" || decline.target !== "opponent" || decline.options?.resolver !== "location.v3.moveCards" || !EQUIPMENT_TYPE[type] || !exactly(decline.options, gear)) return null;
  const discard = { label: `Discard ${plural(cost.amount, "card")}`, costs: [{ action: "discard", target: "self", amount: cost.amount, options: { from: "hand", controllerChooses: true } }], effects: [] };
  const returned = { label: `Return 1 equipped ${EQUIPMENT_TYPE[type]} to hand instead`, effects: [{ action: "choice", target: "self", options: { operation: "returnEquipmentToHand", type: EQUIPMENT_TYPE[type], mandatory: true }, ...followUps(decline) }] };
  return { ...frame(op), action: "choice", target: "self", options: { kind: "asEventTarget" }, then: [{ action: "choice", target: "self", options: [discard, returned] }] };
}

/** "Once per turn after a learned Combo's Attack resolves here, if ..., they may draw 2 cards then discard 1": offered
 * once the Attack and the Combo's whole payoff are over. */
function optionalEffectsAfterCombo(op, o) {
  if (!Array.isArray(op.then) || !op.then.length || !exactly(o, { optional: true, window: "afterAttackAndComboResolution", ...whileCurrent(o) })) return null;
  const effects = [].concat(op.then);
  const offer = { action: "choice", target: "self", options: [{ label: (describe(effects) || "Do it").replace(/^./, (letter) => letter.toUpperCase()), effects }, { label: "Not now", effects: [] }] };
  return { ...frame(op), action: "choice", target: "self", options: { kind: "afterEnclosingAction" }, then: [offer] };
}

export const LOCATION_COMPOSITIONS = {
  "location.v3.taxOverequippedBlockedTarget": taxOverequippedTarget,
  "location.v3.markRevealedHandAttackBet": markHandBet,
  "location.v3.settleExactCardBet": settleHandBet,
  "location.v3.prepareNextPlayedDefenseGuard": nextPlayedDefenseGuard,
  "location.v3.offerSkipKataForBonusFocus": skipKataForFocus,
  "location.v3.replacePrintedFocusForFlow": replacePrintedFocusForFlow,
  "location.v3.replaceTempoAttackBonus": replaceTempoAttackBonus,
  "location.v3.resolveEffects": resolveListed,
  "location.v3.chooseAttackZone": chooseAttackZone,
  "location.v3.limitMatchingArmorContributors": keepHighestArmor,
  "location.v3.revealDistinctHighAndLowDefenses": revealZoneDefenses,
  "location.v3.offerDefenderPayment": offerDefenderPayment,
  "location.v3.optionalEffects": optionalEffectsAfterCombo,
  "location.v3.payCosts": payCosts,
  "location.v3.moveCards": moveCards,
  "location.v3.countSceneEvents": countSceneEvents,
  "location.v3.readyEquipment": readyEquipment,
  "location.v3.modifyPurchaseCost": modifyPurchaseCost,
  "location.v3.replaceMarketCard": replaceMarketCard,
  "location.v3.registerNextAttack": registerNextAttack,
  "location.v3.markEventAttack": markEventAttack,
  "location.v3.recordAttackSequence": recordAttackSequence,
  "location.v3.setSceneState": setSceneState,
  "location.v3.advanceSceneCycle": advanceSceneCycle,
  "location.v3.claimZoneMarker": claimZoneMarker,
  "location.v3.replaceDefenseDiscard": replaceDefenseDiscard,
  "location.v3.costedPurchaseDiscount": costedPurchaseDiscount,
  "location.v3.simultaneousZoneChoices": simultaneousZoneChoices,
  "location.v3.collectSceneValues": collectSceneValues,
  "location.v3.optionalCycle": optionalCycle,
  // "After that Consumable resolves, ...": `then` waits for the event's Consumable use to resolve (once; a cancelled use
  // gives nothing), and happens even if the scene has changed by then.
  "location.v3.afterBoundAction": (op, o) => exactly(o, { actionBinding: "eventConsumableUse", once: true, requireResolved: true, survivesSceneExit: true, expiry: "boundActionEnd" }) && Array.isArray(op.then) && op.then.length > 0
    && { ...frame(op), action: "choice", target: "self", options: { kind: "afterEventConsumable" }, then: [].concat(op.then) },
  // "Count it toward the exit if this scene entry is still current" (counted even when the recovery healed nothing).
  "location.v3.countIfSourceEntryCurrent": (op, o) => typeof o.key === "string" && Number.isInteger(o.threshold) && o.threshold > 0 && exactly(o, { key: o.key, threshold: o.threshold, countEvenIfAlreadyAtMaxHP: true }) && op.target === "source" && !op.then
    && { ...frame(op), action: "choice", target: "source", options: { kind: "sceneCount", key: o.key, amount: 1, threshold: o.threshold } },
  // "Ignore all matching Armor DEF for that strike" (its first strike; how much it ignored is kept for the exit check):
  // every Armor of the struck fighter covering the strike's zone gives that strike nothing.
  "location.v3.ignoreMatchingArmorForStrike": (op, o) => exactly(o, { firstStrikeOnly: true, bindIgnoredAmount: true }) && !op.then && (op.target ?? "self") === "self"
    && { ...frame(op), action: "choice", target: "self", options: { kind: "ignoreStrikeArmor" } },
  // "Each player, in turn order": the follow-up runs once per conscious active player (never a Boss), as that player.
  "location.v3.forEachPlayer": (op, o) => exactly(o, { order: "refereeClockwise", rebindSelf: "currentPlayerAndTheirActiveFighter", consciousActiveOnly: true, excludeBoss: true, playerDecision: false, ...whileCurrent(o) })
    && op.target === "source" && { ...frame(op), action: "choice", target: "source", options: { kind: "forEachPlayer" }, then: [].concat(op.then ?? []) },
  // "Scene Change" printed as an effect: it happens once the enclosing action (a whole Attack included) is over.
  "location.v3.requestSceneChange": (op, o) => typeof o.reason === "string" && exactly(o, { reason: o.reason, mergeWithPendingKO: true, timing: "afterEnclosingActionAndNestedEffects", ...whileCurrent(o) })
    && { ...frame(op), action: "choice", target: "source", options: { kind: "sceneChange" } },
  // "Remove Wet Floor or all Ink Blot from yourself; draw 1 card only if a token was actually removed." Only a status the
  // fighter has is offered (owner ruling, decision 226); the draw follows the removal.
  "location.v3.chooseSinkCleanse": (op, o) => Array.isArray(o.statuses) && o.statuses.length > 1 && exactly(o, { statuses: o.statuses, removeAll: true, drawOnlyOnActualRemoval: 1 })
    && { ...frame(op), action: "choice", target: "self", options: o.statuses.map((status) => ({ label: `Remove ${status}`, conditions: [{ kind: "hasStatus", target: "self", status }], effects: [{ action: "removeStatus", target: "self", status, amount: "all", then: [{ action: "draw", target: "self", amount: o.drawOnlyOnActualRemoval }] }] })) },
};
