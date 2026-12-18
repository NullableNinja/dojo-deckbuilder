// Named compositions: published resolver shapes rewritten into the interpreter's plain operations.
import { LOCATION_COMPOSITIONS, LOCATION_PATTERNS } from "./location-compositions.mjs";
import { COMBO_COMPOSITIONS } from "../combos/combo-compositions.mjs";

/**
 * Named compositions: many Second Printing resolvers are an exact combination of pieces the interpreter already runs
 * ("you may discard 1 Junk to draw 1", "remove Stapled or Wet Floor for +2 Guard"). Each one here rewrites a resolver
 * printed in exactly its published shape into those plain operations, so the cards run on the same rules as every
 * other card. A resolver in any other shape is left as it is, and keeps blocking its card.
 *
 * Pure data in, data out: no card names or IDs, no game state.
 */

/** The incoming-strike windows a Reaction Item may print (the zone it answers, or any strike). */
const REACTION_WINDOWS = ["incomingStrike", "incomingLowStrikeReaction", "incomingMidStrikeReaction", "incomingHighStrikeReaction", "incomingHighOrMidStrikeReaction", "incomingWeaponEnhancedStrike"];
const STATUS_LIST = ["Ink Blot", "Scorch", "Laminate", "Stapled", "Denied", "Paper Cut", "Wet Floor", "Crumpled"];

/** True when `options` holds exactly these fields (besides `resolver`) with these values. */
function exactly(options, expected) {
  const keys = Object.keys(options ?? {}).filter((key) => key !== "resolver");
  return keys.length === Object.keys(expected).length && keys.every((key) => JSON.stringify(options[key]) === JSON.stringify(expected[key]));
}

const draw = (amount) => ({ action: "draw", target: "self", amount });
const guardThisStrike = (amount) => ({ action: "modifyGuard", target: "source", amount, options: { duration: "currentStrike" } });
const discardFromHand = (amount, cardType) => ({ action: "discard", target: "self", amount, options: { from: "hand", controllerChooses: true, excludeSource: true, ...(cardType ? { cardType } : {}) } });
const bottomFromHand = (amount) => ({ action: "bottomDeck", target: "self", amount, options: { from: "hand", controllerChooses: true, excludeSource: true } });
const reveal = (amount, type) => ({ action: "inspect", target: "self", amount, options: { resolver: "revealAndReserveHandCard", filter: { type }, release: "combatEnd" } });
const decline = (label = "Decline") => ({ label, effects: [] });
const choose = (op, options) => ({ trigger: op.trigger, action: "choice", target: "self", ...(op.limit ? { limit: op.limit } : {}), ...(op.conditions ? { conditions: op.conditions } : {}), options });

/** Resolver name -> (op, options) => plain operation, or null when the printed shape is not the one known here. */
const COMPOSITIONS = {
  // "You may then discard 1 Junk from hand to draw 1 card."
  optionalDiscardJunkToDraw: (op, o) => exactly(o, { discard: 1, draw: 1, from: "hand" })
    && { trigger: op.trigger, action: "discard", target: "self", amount: 1, options: { from: "hand", filter: { type: "Junk" }, excludeSource: true, optional: true }, then: [draw(1)] },
  // "You may discard 1 card to remove all stacks of one negative status from yourself."
  discardToCleanseOneStatus: (op, o) => exactly(o, { discard: 1, statuses: STATUS_LIST, allStacks: true })
    && choose(op, [...o.statuses.map((status) => ({ label: `Discard 1: clear ${status}`, conditions: [{ kind: "hasStatus", target: "self", status }], costs: [discardFromHand(1)], effects: [{ action: "removeStatus", target: "self", status, amount: "all" }] })), decline("Keep it")]),
  // "You may remove Stapled or Wet Floor from your fighter for +2 Guard on this strike."
  removeStapledOrWetFloorForGuard: (op, o) => exactly(o, { statuses: ["Stapled", "Wet Floor"], removeActualToken: true, guard: 2 })
    && choose(op, [...o.statuses.map((status) => ({ label: `Shed ${status}: +${o.guard} Guard`, conditions: [{ kind: "hasStatus", target: "self", status }], costs: [{ action: "removeStatus", target: "self", status, amount: "all" }], effects: [guardThisStrike(o.guard)] })), decline()]),
  // "If this Blocks, you may bottom 1 card from hand to gain Rush Order."
  optionalBottomCardForStatus: (op, o) => exactly(o, { from: "hand", status: "Rush Order", amount: 1, target: "self" })
    && { trigger: op.trigger, action: "bottomDeck", target: "self", amount: 1, options: { from: "hand", controllerChooses: true, excludeSource: true, optional: true }, then: [{ action: "applyStatus", target: "self", status: o.status, amount: o.amount }] },
  // "If this Blocks, apply Stapled to the attacker, recording this strike's zone."
  applyStapledAtResolvedZone: (op, o) => exactly(o, { status: "Stapled", amount: 1, target: "opponent", recordZone: "currentStrikeZone", normalDiscardEscape: true })
    && { trigger: op.trigger, action: "applyStatus", target: "opponent", status: "Stapled", amount: 1, options: { recordedZone: "eventStrikeZone" } },
  // "Choose one: +2 Guard for this strike; or gain 2 Barrier after this resolves."
  chooseGuardOrDelayedBarrier: (op, o) => exactly(o, { guardNow: 2, orBarrierAfterResolve: 2, barrierCap: 3, requiresBlock: false })
    && choose(op, [{ label: `+${o.guardNow} Guard now`, effects: [guardThisStrike(o.guardNow)] }, { label: `${o.orBarrierAfterResolve} Barrier after the strike`, effects: [{ action: "applyStatus", target: "self", status: "Barrier", amount: o.orBarrierAfterResolve, duration: "afterThisStrike" }] }]),
  // "You may discard 1 card. If you do, draw 2 cards, then put 1 card from your hand on the bottom of your deck."
  optionalDiscardDrawAndBottom: (op, o) => exactly(o, { discard: 1, draw: 2, bottom: 1, mandatoryCostBeforeBenefits: true })
    && choose(op, [{ label: "Discard 1: draw 2, bottom 1", costs: [discardFromHand(1)], effects: [draw(2), { ...bottomFromHand(1), options: { from: "hand", controllerChooses: true } }] }, decline()]),
  // "You may bottom 2 cards from hand to draw 2 cards and remove 1 Ink Blot from yourself."
  bottomTwoDrawTwoClearInk: (op, o) => exactly(o, { mandatoryCost: 2, draw: 2, removeStatus: "Ink Blot", removeAmount: 1 })
    && choose(op, [{ label: "Bottom 2: draw 2, clear 1 Ink Blot", costs: [bottomFromHand(2)], effects: [draw(2), { action: "removeStatus", target: "self", status: o.removeStatus, amount: o.removeAmount }] }, decline()]),
  // "You may discard 1 Attack to return 1 other Defense from your discard pile to your hand."
  discardAttackRetrieveOtherDefense: (op, o) => exactly(o, { from: "hand", retrieveFrom: "personalDiscard", notDraw: true })
    && choose(op, [{ label: "Discard an Attack: take back a Defense", conditions: [{ kind: "discardHasType", value: "Defense", otherThanSource: true }], costs: [discardFromHand(1, "Attack")], effects: [{ action: "choice", options: { operation: "returnDiscardToHand", cardType: "Defense", amount: 1, otherThanSource: true } }] }, decline()]),
  // "You may return 1 Attack with numeric printed Power 1 from your discard pile to your hand."
  retrievePrintedPowerOneAttack: (op, o) => exactly(o, { from: "personalDiscard", numericPrintedPower: 1, maximum: 1, notDraw: true })
    && { trigger: op.trigger, action: "choice", options: { operation: "returnDiscardToHand", cardType: "Attack", amount: 1, optional: true, printedPower: 1 } },
  // "Reveal your hand. If it contains no Defense cards, this gets +2 Guard."
  revealHandNoOtherDefense: (op, o) => exactly(o, { guard: 2, excludesSource: true, starterDefenseCounts: true })
    && { trigger: op.trigger, action: "conditional", conditions: [{ kind: "handLacksType", value: "Defense" }], then: [guardThisStrike(o.guard)] },
  // "Reveal 1 Consumable from your hand for +2 Guard. Keep it in hand" (reserved until the combat ends).
  revealConsumableForGuard: (op, o) => exactly(o, { guard: 2, lockFromPlayAndCostsDuringCombat: true })
    && choose(op, [{ label: `Reveal a Consumable: +${o.guard} Guard`, costs: [reveal(1, "Consumable")], effects: [guardThisStrike(o.guard)] }, decline()]),
  // "Reveal up to 2 other Defense cards from your hand for +1 Guard each."
  revealOtherDefensesForGuard: (op, o) => exactly(o, { max: 2, guardPerCard: 1, lockFromCostsDuringCombat: true })
    && choose(op, [{ label: "Reveal 2 Defenses: +2 Guard", costs: [reveal(2, "Defense")], effects: [guardThisStrike(2)] }, { label: "Reveal 1 Defense: +1 Guard", costs: [reveal(1, "Defense")], effects: [guardThisStrike(1)] }, decline()]),
  // "You cannot play another Attack this Yell."
  closeAttackWindow: (op, o) => exactly(o, { forbid: "AttackCardPlay", until: "thisYellEnd" })
    && { trigger: op.trigger, action: "choice", target: "self", ...(op.conditions ? { conditions: op.conditions } : {}), ...(op.limit ? { limit: op.limit } : {}), options: { kind: "restrictActions", actions: ["playAttack"], expires: "thisTurnEnd" } },
  // "Gain 1 bonus Focus if the target has any permanent Equipment; gain 2 instead if they have at least 3."
  equipmentCountFocus: (op, o) => exactly(o, { target: "opponent", countKinds: ["Weapon", "Armor", "Gear"], base: 1, threshold: 3, thresholdAmount: 2, cap: 2 }) && op.action === "gainFocus"
    && { trigger: op.trigger, action: "conditional", ...(op.limit ? { limit: op.limit } : {}),
      conditions: (op.conditions ?? []).map((condition) => condition.kind === "hasEquipment" && condition.amount !== undefined ? { kind: "equipmentCount", target: condition.target, operator: condition.operator ?? ">=", value: condition.amount } : condition),
      then: [{ action: "conditional", conditions: [{ kind: "equipmentCount", target: o.target, operator: ">=", value: o.threshold }], then: [{ action: "gainFocus", target: "self", amount: o.thresholdAmount }], else: [{ action: "gainFocus", target: "self", amount: o.base }] }] },
  // "If your hand is empty immediately after declaration, draw 2 after combat. If you draw this way, you cannot play
  // more Attacks this Yell." (Runs after the strike, so the draw is already after combat.)
  drawThenCloseAttackWindow: (op, o) => exactly(o, { draw: 2, forbid: "AttackCardPlay", until: "thisYellEnd", onlyIfDrewAtLeastOne: true }) && op.action === "inspect" && op.trigger === "afterResolve"
    && { trigger: op.trigger, action: "conditional", ...(op.limit ? { limit: op.limit } : {}), conditions: op.conditions ?? [], then: [draw(o.draw), { action: "choice", target: "self", options: { kind: "restrictActions", actions: ["playAttack"], expires: "thisTurnEnd" } }] },
  // "You may exhaust 1 ready equipped Weapon (or Gear) ...": a chosen ready item of yours, exhausted as the cost (a use).
  chooseOwnReadyEquipment: (op, o) => op.action === "exhaustSource" && op.target === "chosenEquipment" && ["Weapon", "Gear"].includes(o.filter?.type) && exactly(o, { filter: { type: o.filter.type }, qualifyingItemUse: true, dedupWearBy: "itemInstance+action" })
    && { action: "choice", target: "self", options: { operation: "exhaustChosenEquipmentAsCost", owner: "self", equipped: true, ready: true, unbroken: true, naturalWear: true, type: o.filter.type } },
  // "If this Blocks and the attacker has Rush Order, you may discard 1 card: remove their Rush Order and gain it yourself."
  transferRushOrderWithDiscard: (op, o) => exactly(o, { mandatoryExistingOpponentToken: true, discard: 1, target: "opponent", selfRefreshNeverQueuesExtraDraw: true })
    && choose(op, [{ label: "Discard 1: take their Rush Order", conditions: [{ kind: "hasStatus", target: "opponent", status: "Rush Order" }], costs: [discardFromHand(1)], effects: [{ action: "removeStatus", target: "opponent", status: "Rush Order", amount: "all" }, { action: "applyStatus", target: "self", status: "Rush Order", amount: 1 }] }, decline()]),
  // "Your next Market purchase this turn costs 1 less Focus, minimum 1."
  nextMarketPurchaseDiscount: (op, o) => exactly(o, { amount: 1, floor: 1, expires: "thisHide" })
    && { trigger: op.trigger, action: "choice", target: "self", options: { operation: "registerMarketDiscount", amount: o.amount, floor: o.floor } },
  // "Your next Market purchase before your next Hide costs 2 less if it is permanent Equipment, otherwise 1 less." (A second
  // copy does not stack.)
  nextMarketDiscount: (op, o) => exactly(o, { equipmentDiscount: 2, otherDiscount: 1, floor: 1, expires: "nextHide", sharedPlayerCatalog: true, notStacking: true })
    && { trigger: op.trigger, action: "choice", target: "self", options: { operation: "registerMarketDiscount", amount: o.otherDiscount, equipmentAmount: o.equipmentDiscount, floor: o.floor, notStacking: true } },
  // "Reveal the top card of your deck. If its Focus Cost is at least the Attack's printed Power, this gets +2 Guard. Put
  // the revealed card on the bottom of your deck."
  revealTopCostAgainstPrintedPower: (op, o) => exactly(o, { guard: 2, numericCostAndPowerOnly: true, unpricedFails: true, emptyDeckNoReshuffle: true, destination: "deckBottom" })
    && { trigger: op.trigger, action: "choice", target: "self", options: { kind: "revealTopCostForGuard", guard: o.guard } },
  // "Return 1 other Attack you played this Yell that was Blocked from your play area to hand."
  returnBlockedAttackThisYell: (op, o) => exactly(o, { from: "play", to: "hand", excludeCatalogIds: o.excludeCatalogIds, optional: true }) && Array.isArray(o.excludeCatalogIds)
    && { trigger: op.trigger, action: "choice", target: "self", ...(op.conditions ? { conditions: op.conditions } : {}), ...(op.limit ? { limit: op.limit } : {}), options: { operation: "returnBlockedAttack", excludeCatalogIds: o.excludeCatalogIds } },
  // "You may destroy that Defense (the one you played that Blocked this fighter since your last Hide) from your discard."
  destroyRecordedBlockingDefense: (op, o) => op.action === "inspect" && exactly(o, { from: "discard", sameOpponent: true, since: "lastOwnHide" })
    && { action: "choice", target: "self", options: { operation: "destroyRecordedBlockingDefense" } },
  // "You may discard 1 Attack for +3 Guard. After this resolves, you cannot make a Reversal for the rest of this round."
  // Two operations: the choice stays a top-level choice (asked as the Defense is chosen); the waiver always applies.
  discardAttackForGuardAndWaiveReversal: (op, o) => exactly(o, { guard: 3, expires: "thisRound", mandatoryWaiverEvenWithoutDiscard: true })
    && [choose(op, [{ label: `Discard an Attack: +${o.guard} Guard`, costs: [discardFromHand(1, "Attack")], effects: [guardThisStrike(o.guard)] }, decline()]),
      { trigger: op.trigger, action: "choice", target: "self", options: { kind: "restrictActions", actions: ["normalReversal"], expires: "thisRound" } }],
  // "If this Blocks, deal direct damage to the attacker equal to the Attack card's printed Power, to a maximum of 3."
  returnPrintedPowerAsDirectDamage: (op, o) => exactly(o, { numericPrintedPowerOnly: true, cap: 3, notMomentum: true })
    && { trigger: op.trigger, action: "choice", target: "self", options: { kind: "directDamageFromAttackPower", cap: o.cap } },
  // "If this strike deals exactly 1 or 2 damage to your fighter, deal the same amount of direct damage to the attacker."
  reflectActualSmallHpLoss: (op, o) => exactly(o, { actualStrikeLossValues: [1, 2], directDamageEqualsLoss: true, noMomentumFromDirect: true }) && op.trigger === "afterResolve"
    && { trigger: op.trigger, action: "choice", target: "self", options: { kind: "reflectStrikeLoss", values: o.actualStrikeLossValues } },
  // "If this strike would deal exactly 1 HP damage to you after all other prevention, prevent it."
  preventExactFinalDamage: (op, o) => exactly(o, { exact: 1, prevent: 1 }) && op.trigger === "onDefenseDeclared"
    && { trigger: op.trigger, action: "choice", target: "self", options: { kind: "preventExactStrikeDamage", exact: o.exact } },
  // "If this Blocks, you may set it aside to gain 1 Barrier. Return it to hand after your next Hide draw."
  setSourceAsideForBarrierAndDelayedReturn: (op, o) => exactly(o, { barrier: 1, return: "afterNextHideDraw", cannotPlayWhileReserved: true }) && op.trigger === "onBlock"
    && choose(op, [{ label: `Set it aside: +${o.barrier} Barrier`, effects: [{ action: "choice", target: "self", options: { operation: "setSourceAside", release: "afterHideDraw" } }, { action: "applyStatus", target: "self", status: "Barrier", amount: o.barrier }] }, decline("Keep it")]),
  // "If this Blocks, you may set aside 1 Kata from hand. Return it at your next Initiate. If you play that Kata during
  // that turn, gain 1 extra Focus."
  reserveKataForNextOwnTurnFocus: (op, o) => exactly(o, { from: "hand", return: "nextInitiate", bonusFocus: 1, onlyOnActualOwnTurnPlay: true, expires: "nextTurnHide" }) && op.trigger === "onBlock"
    && choose(op, [{ label: "Set aside a Kata until your Initiate", conditions: [{ kind: "handHasType", value: "Kata" }], effects: [{ action: "choice", target: "self", options: { operation: "setHandCardAside", type: "Kata", release: "nextInitiate", bonusFocus: o.bonusFocus } }] }, decline()]),
  // A Reaction Item's play: "Reaction to a (Low) strike targeting you. Destroy this: ..." The window becomes a condition
  // (when it may be played), the costs are paid first, then the effects.
  "v3.reactionTransaction": (op, o) => op.action === "choice" && REACTION_WINDOWS.includes(o.window) && Array.isArray(o.costs)
    && exactly(o, { window: o.window, sourceOrigin: "hand", costs: o.costs, atomicPayment: true, validateAllCostsAndEligibilityBeforePayment: true, printedFocusOwnTurn: 0, printedFocusOffTurn: 0, isDefenseCard: false, createsExtraPriority: false, bindActorsAtCommit: true })
    && { trigger: op.trigger, action: "conditional", conditions: [...(op.conditions ?? []), { kind: "incomingStrikeWindow", value: o.window }], then: [...o.costs, ...[].concat(op.then ?? [])] },
  // "If it is Blocked, ..." / "after that strike, ...": the effects wait for the strike the Reaction answered.
  "v3.deferBoundEvent": (op, o) => ["boundStrikeBlocked", "boundStrikeResolved"].includes(o.event) && exactly(o, { event: o.event, bindOriginalActorsAndAction: true, survivesSourceDisposal: true, noPayoffOnCancelledEvent: true })
    && { action: "choice", target: "self", options: { kind: "deferToStrike", event: o.event }, then: [].concat(op.then ?? []) },
  // "If you are conscious, gain Rush Order. If the strike Hit, also gain 1 Crumpled."
  "v3.gainRushAndConditionalSelfCrumpled": (op, o) => exactly(o, { requireConscious: true, onHitCrumpled: 1 })
    && { action: "conditional", conditions: [{ kind: "conscious", target: "self" }], then: [{ action: "applyStatus", target: "self", status: "Rush Order", amount: 1 }, { action: "conditional", conditions: [{ kind: "attackHit" }], then: [{ action: "applyStatus", target: "self", status: "Crumpled", amount: o.onHitCrumpled }] }] },
  // "If this Blocks, inspect up to 3 cards atop your deck. You may destroy 1 Junk among them; if you do, apply 1 Paper
  // Cut to the attacker. Return the rest in their original order."
  inspectDestroyJunkAndCut: (op, o) => exactly(o, { inspect: 3, reshuffle: false, destroyUpTo: 1, filter: "Junk", onActualDestroy: o.onActualDestroy, remainder: "originalDeckOrder" }) && o.onActualDestroy?.action === "applyStatus"
    && { trigger: op.trigger, action: "choice", target: "self", options: { kind: "inspectDestroyJunk", count: o.inspect }, then: [{ ...o.onActualDestroy }] },
  // "If you have 2 or fewer cards left in hand after playing this, it gets +2 Guard. After this resolves, put it on the
  // bottom of your deck."
  lastHandGuardAndBottomSource: (op, o) => exactly(o, { maximumRemainingHand: 2, guard: 2, afterResolve: "deckBottom" }) && op.trigger === "onDefenseDeclared"
    && [{ trigger: op.trigger, action: "conditional", conditions: [{ kind: "handCountExcludingSource", operator: "<=", value: o.maximumRemainingHand }], then: [guardThisStrike(o.guard)] },
      { trigger: op.trigger, action: "choice", target: "self", options: { kind: "deferToStrike", event: "boundStrikeResolved" }, then: [{ action: "choice", target: "self", options: { operation: "moveSourceTo", destination: "deckBottom" } }] }],
  // "You may give this -1 Guard. If you do, after this resolves look at the top 2 cards of your deck; put 1 into your
  // hand and the other on the bottom."
  reduceGuardForAfterResolveSelection: (op, o) => exactly(o, { guardCost: 1, inspect: 2, take: 1, remainder: "deckBottom", reshuffle: false, notDraw: true }) && op.trigger === "onDefenseDeclared"
    && choose(op, [{ label: `-${o.guardCost} Guard: after the strike, look at ${o.inspect} and take ${o.take}`, effects: [guardThisStrike(-o.guardCost), { action: "choice", target: "self", options: { kind: "deferToStrike", event: "boundStrikeResolved" }, then: [{ action: "inspect", target: "self", amount: o.inspect, options: { choose: { min: o.take, max: o.take, destination: "hand" }, remainder: "deckBottom" } }] }] }, decline()]),
  // "You may exhaust up to 2 ready permanent items for +1 Guard each." (Those items remain exhausted; a qualifying use.)
  exhaustItemsForGuard: (op, o) => exactly(o, { maximum: 2, guardPerItem: 1, qualityWear: true }) && op.trigger === "onDefenseDeclared"
    && choose(op, [2, 1].map((count) => ({ label: `Exhaust ${count} item${count > 1 ? "s" : ""}: +${count * o.guardPerItem} Guard`, conditions: [{ kind: "readyItemCount", operator: ">=", value: count }], costs: Array.from({ length: count }, () => ({ action: "choice", target: "self", options: { operation: "exhaustChosenEquipmentAsCost", owner: "self", equipped: true, ready: true, unbroken: true, naturalWear: true } })), effects: [guardThisStrike(count * o.guardPerItem)] })).concat([decline()])),
  // "You may return 1 equipped Weapon to your hand for +1 Guard per Hand it required, to a maximum of +2."
  returnEquippedWeaponForGuard: (op, o) => exactly(o, { guardPerHand: 1, cap: 2, preserveInstanceAndCondition: true, noReadyOrWearReset: true }) && op.trigger === "onDefenseDeclared"
    && choose(op, [{ label: "Take a Weapon back for Guard", conditions: [{ kind: "hasEquipment", target: "self", value: "Weapon" }], effects: [{ action: "choice", target: "self", options: { operation: "returnWeaponForGuard", guardPerHand: o.guardPerHand, cap: o.cap } }] }, decline()]),
  // "If this Blocks, put 1 other card from your discard pile on top of your deck. If its printed Focus Value is 0, draw 1."
  topdeckOtherDiscardThenDrawIfZeroFocus: (op, o) => exactly(o, { from: "personalDiscard", excludeSource: true, printedFocus: 0, notDrawUntilActualDraw: true })
    && { trigger: op.trigger, action: "choice", target: "self", options: { operation: "topdeckFromDiscard", drawIfPrintedFocus: o.printedFocus } },
  // "Once per turn across copies, you may then bottom 1 other Defense from hand to return this to hand."
  bottomOtherDefenseToReturnSource: (op, o) => exactly(o, { from: "hand", limit: o.limit }) && JSON.stringify(o.limit) === JSON.stringify(op.limit)
    && choose(op, [{ label: "Bottom a Defense: take this back", costs: [{ ...bottomFromHand(1), options: { from: "hand", controllerChooses: true, excludeSource: true, cardType: "Defense" } }], effects: [{ action: "choice", target: "self", options: { operation: "moveSourceTo", destination: "hand" } }] }, decline()]),
  // "Keep this in play after it resolves. At your next Initiate, choose: discard it; or destroy it to gain 2 Focus and draw 1."
  holdPermitUntilInitiate: (op, o) => exactly(o, { choices: ["discard", "destroyForFocusAndDraw"], focus: 2, draw: 1, notPrintedFocus: true }) && op.trigger === "afterResolve"
    && { trigger: op.trigger, action: "choice", target: "self", options: { operation: "setSourceAside", release: "nextInitiate", onReturn: [{ action: "choice", target: "self", options: [{ label: "Discard it", effects: [{ action: "choice", target: "source", options: { operation: "discardSource" } }] }, { label: `Destroy it: +${o.focus} Focus, draw ${o.draw}`, effects: [{ action: "destroySource", target: "source" }, { action: "gainFocus", target: "self", amount: o.focus }, draw(o.draw)] }] }] } },
  // "You may set aside 1 card from hand under this and keep this in play. At your next Initiate, return that card to hand,
  // draw 1 card, then discard this."
  reserveOneUntilInitiate: (op, o) => exactly(o, { optional: true, returnStoredCard: true, drawAtInitiate: 1, discardSource: true }) && op.trigger === "onDefenseDeclared"
    && choose(op, [{ label: "Tuck a card under it until your Initiate", conditions: [{ kind: "handHasType", value: null }], effects: [{ action: "choice", target: "self", options: { operation: "setHandCardAside", release: "nextInitiate" } }, { action: "choice", target: "self", options: { kind: "deferToStrike", event: "boundStrikeResolved" }, then: [{ action: "choice", target: "self", options: { operation: "setSourceAside", release: "nextInitiate", onReturn: [draw(o.drawAtInitiate), { action: "choice", target: "source", options: { operation: "discardSource" } }] } }] }] }, decline()]),
  // "You may spend your unused Tempo for +2 Guard instead of its normal benefit, even if you are not faster."
  spendUnusedTempoForGuard: (op, o) => exactly(o, { guard: 2, requiresFaster: false, consumesNormalTempo: true }) && op.trigger === "onDefenseDeclared"
    && choose(op, [{ label: `Spend your Tempo: +${o.guard} Guard`, conditions: [{ kind: "hasTempo", target: "self" }], effects: [{ action: "choice", target: "self", options: { kind: "spendTempoForGuard", guard: o.guard } }] }, decline()]),
  // "If this Blocks and your normal Reversal is available, you may spend that allowance without attacking to gain 2 Barrier."
  spendNormalReversalForBarrier: (op, o) => exactly(o, { amount: 2, cap: 3, noAttack: true }) && op.trigger === "onBlock"
    && choose(op, [{ label: `Spend your Reversal: +${o.amount} Barrier`, conditions: [{ kind: "normalReversalAvailable" }], effects: [{ action: "choice", target: "self", options: { operation: "spendReversal" } }, { action: "applyStatus", target: "self", status: "Barrier", amount: o.amount }] }, decline()]),
  // "If this Blocks, choose one: apply Denied to the attacker; or mark this zone. Your next Defense against the marked zone
  // before your next Initiate gets +2 Guard, then clears it."
  chooseDeniedOrGuardStamp: (op, o) => exactly(o, { denied: { target: "opponent", amount: 1 }, guardStamp: { zone: "currentStrikeZone", guard: 2, expires: "nextInitiate", nextDefenseOnly: true } }) && op.trigger === "onBlock"
    && choose(op, [{ label: "Deny the attacker", effects: [{ action: "applyStatus", target: "opponent", status: "Denied", amount: o.denied.amount }] }, { label: `Stamp this zone: +${o.guardStamp.guard} Guard on your next Defense there`, effects: [{ action: "choice", target: "self", options: { operation: "guardStamp", guard: o.guardStamp.guard } }] }]),
  // "Your next Attack play this Yell gets +1 first-strike Attack Power" (a rider the next Attack takes, whatever it is).
  nextActualAttackBonus: (op, o) => op.action === "modifyAttackPower" && op.duration === "nextAttackThisYell" && exactly(o, { firstStrikeOnly: true, excludeSource: true, consumeOnAnyNextAttack: true })
    && { trigger: op.trigger, action: "choice", target: "self", ...(op.limit ? { limit: op.limit } : {}), ...(op.conditions ? { conditions: op.conditions } : {}), options: { operation: "nextAttackRider", power: op.amount } },
  // "... to give your next Attack this Yell Flow."
  // (From a Learned Combo, "comboRoot": that Attack is the Combo's own, with no Focus or Momentum.)
  nextActualAttackFlow: (op, o) => op.action === "grantFlow" && op.duration === "nextAttackThisYell" && (exactly(o, { normalSharedFlowLimit: true, consumeOnAnyNextAttack: true, playerCatalogUnique: true }) || exactly(o, { normalSharedFlowLimit: true, consumeOnAnyNextAttack: true, playerCatalogUnique: true, comboRoot: true }))
    && { trigger: op.trigger, action: "choice", target: "self", options: { operation: "nextAttackRider", flow: true, ...(o.comboRoot ? { comboRoot: true } : {}) } },
  // "Your next Attack this Yell gets +1 first-strike Attack Power if it targets this fighter in a different zone;
  // otherwise the bonus is lost."
  nextAttackDifferentZoneSameTarget: (op, o) => op.action === "modifyAttackPower" && op.duration === "nextAttackThisYell" && exactly(o, { firstStrikeOnly: true, sourceZone: o.sourceZone, consumeOnAnyNextAttack: true }) && ["High", "Mid", "Low"].includes(o.sourceZone)
    && { trigger: op.trigger, action: "choice", target: "self", ...(op.limit ? { limit: op.limit } : {}), options: { operation: "nextAttackRider", power: op.amount, unlessZone: o.sourceZone } },
  // "Your next Attack this Yell may use any zone except this one."
  nextAttackZonePermission: (op, o) => op.action === "chooseZone" && op.duration === "nextAttackThisYell" && exactly(o, { excludeSourceDeclaredZone: true, consumeOnAnyNextAttack: true })
    && { trigger: op.trigger, action: "choice", target: "self", ...(op.limit ? { limit: op.limit } : {}), options: { operation: "nextAttackRider", anyZoneExceptThis: true } },
  // "+1 Attack Power per different zone used by your other Attack plays earlier this Yell, maximum +3."
  countPriorDistinctAttackZones: (op, o) => op.action === "modifyAttackPower" && op.target === "source" && exactly(o, { max: 3, excludeSource: true })
    && { trigger: op.trigger, action: "choice", target: "self", ...(op.conditions ? { conditions: op.conditions } : {}), ...(op.limit ? { limit: op.limit } : {}), options: { kind: "powerFromPriorZones", max: o.max } },
  // "Add its printed Attack Bonus, maximum +2, to this strike" (the Weapon paid for it, remembered by name).
  paidCardPrintedAttackBonus: (op, o) => op.action === "modifyAttackPower" && op.target === "source" && exactly(o, { binding: o.binding, minimum: 0, cap: 2 }) && typeof o.binding === "string"
    && { trigger: op.trigger, action: "choice", target: "self", options: { kind: "powerFromPaidWeapon", binding: o.binding, cap: o.cap } },
  // "Your next Attack this Yell gains Flow if it is a Low Kick. Any next Attack consumes this permission."
  "paperfu.nextAttackConditionalFlow": (op, o) => exactly(o, { handler: o.handler, requiredZone: o.requiredZone, requiredTag: o.requiredTag, expires: "yellEnd", consumeOnAnyAttack: true }) && ["High", "Mid", "Low"].includes(o.requiredZone) && typeof o.requiredTag === "string"
    && { trigger: op.trigger, action: "choice", target: "self", options: { operation: "nextAttackRider", flow: true, requiredZone: o.requiredZone, requiredTag: o.requiredTag } },
  // "Discard your entire remaining hand, at least 2 cards" (a cost).
  entireHand: (op, o) => op.action === "discard" && (op.target ?? "self") === "self" && exactly(o, { minimum: o.minimum }) && Number.isInteger(o.minimum)
    && { ...(op.trigger ? { trigger: op.trigger } : {}), action: "discard", target: "self", options: { from: "hand", excludeSource: true, entireHand: true, minimum: o.minimum } },
  // "Ignore up to 3 Character DEF for this strike. This strike can deal at most 2 damage before Barrier."
  characterDefenseOnly: (op, o) => op.action === "piercing" && op.target === "opponent" && op.duration === "thisStrike" && Number.isInteger(op.amount) && exactly(o, { damageCapBeforeBarrier: o.damageCapBeforeBarrier }) && Number.isInteger(o.damageCapBeforeBarrier)
    && [{ trigger: op.trigger, action: "choice", target: "self", ...(op.limit ? { limit: op.limit } : {}), options: { kind: "ignoreCharacterDefense", amount: op.amount } },
      { trigger: op.trigger, action: "choice", target: "self", ...(op.limit ? { limit: op.limit } : {}), options: { kind: "capStrikeDamage", cap: o.damageCapBeforeBarrier } }],
  // "You may bottom up to 2 Junk from hand for +1 Guard each" (what was paid is remembered under the printed name).
  bottomJunkForGuard: (op, o) => exactly(o, { maximum: 2, guardPerCard: 1, bind: o.bind }) && typeof o.bind === "string" && op.trigger === "onDefenseDeclared"
    && choose(op, [2, 1].map((count) => ({ label: `Bottom ${count} Junk: +${count * o.guardPerCard} Guard`, costs: [{ action: "bottomDeck", target: "self", amount: count, options: { from: "hand", controllerChooses: true, excludeSource: true, cardType: "Junk", rememberAs: o.bind } }], effects: [guardThisStrike(count * o.guardPerCard)] })).concat([decline()])),
  // "You may exhaust 1 ready permanent item for +2 Guard" (a qualifying use; the item is remembered under the printed name).
  exhaustOneItemForGuard: (op, o) => exactly(o, { guard: o.guard, qualityWear: true, bind: o.bind }) && Number.isInteger(o.guard) && typeof o.bind === "string" && op.trigger === "onDefenseDeclared"
    && choose(op, [{ label: `Exhaust an item: +${o.guard} Guard`, conditions: [{ kind: "readyItemCount", operator: ">=", value: 1 }], costs: [{ action: "choice", target: "self", options: { operation: "exhaustChosenEquipmentAsCost", owner: "self", equipped: true, ready: true, unbroken: true, naturalWear: true, rememberAs: o.bind } }], effects: [guardThisStrike(o.guard)] }, decline()]),
  // "Cap that strike's damage at 2 before Barrier" (the strike in whose Reaction Window this was used).
  "v3.capBoundStrikeDamage": (op, o) => exactly(o, { maximum: o.maximum, afterComparisonAndDamageModifiers: true, beforeBarrier: true, scope: "boundIncomingStrike" }) && Number.isInteger(o.maximum)
    && { ...(op.trigger ? { trigger: op.trigger } : {}), action: "choice", target: "self", options: { kind: "capStrikeDamage", cap: o.maximum } },
  // "Ignore up to 3 total Weapon ATK bonus for that strike. Its printed Power, Character ATK and other effects remain."
  "v3.ignoreContributingWeaponAttackBonus": (op, o) => exactly(o, { maximumTotal: o.maximumTotal, preserveAllOtherComponents: true, preserveCommittedWeaponUse: true }) && Number.isInteger(o.maximumTotal)
    && { ...(op.trigger ? { trigger: op.trigger } : {}), action: "choice", target: "self", options: { kind: "ignoreWeaponAtk", total: o.maximumTotal } },
  // "Against a strike with a Weapon ATK bonus, this gets +1 Guard."
  guardAgainstContributingWeapon: (op, o) => exactly(o, { guard: o.guard }) && Number.isInteger(o.guard) && op.trigger === "onDefenseDeclared"
    && { trigger: op.trigger, action: "conditional", conditions: [{ kind: "strikeHasWeaponBonus" }], then: [guardThisStrike(o.guard)] },
  // "If this Blocks, choose 1 contributing Weapon; it gives no ATK bonus against your fighter for the rest of this turn."
  suppressOneContributingWeaponAgainstSelf: (op, o) => exactly(o, { expires: "thisTurnEnd", attributionRequired: true }) && op.trigger === "onBlock"
    && { trigger: op.trigger, action: "choice", target: "self", options: { kind: "suppressWeaponAgainstSelf" } },
  // "Replace your Character ATK with the target's printed Character ATK, maximum 4. Your Weapons add no Attack Bonus."
  reverseCharacterContribution: (op, o) => op.action === "modifyAttackPower" && op.target === "source" && op.duration === "thisStrike" && exactly(o, { copy: "opponentPrintedCharacterATK", cap: o.cap, replaceSelfCharacterATK: true, suppressOwnWeaponBonus: true }) && Number.isInteger(o.cap)
    && { trigger: op.trigger, action: "choice", target: "self", ...(op.limit ? { limit: op.limit } : {}), options: { kind: "borrowCharacterAttack", cap: o.cap, withoutOwnWeapons: true } },
  // Handlers (options.handler) are read the same way.
  // "Ignore up to 2 positive Weapon ATK from one attacking Weapon for that strike."
  "paperfu.ignoreWeaponContribution": (op, o) => exactly(o, { handler: o.handler, maximum: o.maximum, chosenInstances: 1, scope: "incomingStrike", positiveOnly: true }) && Number.isInteger(o.maximum)
    && { ...(op.trigger ? { trigger: op.trigger } : {}), action: "choice", target: "self", options: { kind: "ignoreWeaponAtk", perWeapon: o.maximum } },
  // "Move the selected card": a card from hand onto the deck, the bottom card of the deck into hand, or the card of the
  // event this use answers (that Punch, that Defense) from play or discard.
  "paperfu.moveSelectedCard": (op, o) => {
    const rest = { mustStillExist: true, neverFromScrapOrDestroyed: true, isDraw: false, isPlay: false };
    const head = { ...(op.trigger ? { trigger: op.trigger } : {}), action: "choice", target: "self" };
    if (exactly(o, { handler: o.handler, origin: "hand", destination: "deckTop", count: 1, filter: {}, ...rest })) return { ...head, options: { operation: "moveHandCard", amount: 1, destinations: ["deckTop"] } };
    if (exactly(o, { handler: o.handler, origin: "deckBottom", destination: "hand", count: 1, filter: {}, ...rest, noReshuffle: true, ifUnavailable: "skip" })) return { ...head, options: { operation: "takeDeckBottom" } };
    const fromEvent = JSON.stringify(o.origin) === '["play","discard"]' && ["hand", "deckTop"].includes(o.destination);
    if (fromEvent && exactly(o, { handler: o.handler, origin: o.origin, destination: o.destination, count: 1, filter: { eventCard: true, tag: o.filter?.tag }, ...rest }) && typeof o.filter.tag === "string") return { ...head, options: { operation: "moveEventCard", event: "resolved", destination: o.destination, tag: o.filter.tag } };
    if (fromEvent && exactly(o, { handler: o.handler, origin: o.origin, destination: o.destination, count: 1, filter: { eventDefense: true }, ...rest })) return { ...head, options: { operation: "moveEventCard", event: "defense", destination: o.destination } };
    return null;
  },
  // "Cap its first strike's damage at 1 before Barrier."
  "paperfu.strikeDamageCap": (op, o) => exactly(o, { handler: o.handler, cap: o.cap, strike: "currentFirst", stage: "afterBonusesBeforeBarrier" }) && Number.isInteger(o.cap)
    && { ...(op.trigger ? { trigger: op.trigger } : {}), action: "choice", target: "self", options: { kind: "capStrikeDamage", cap: o.cap } },
  // "If that strike Hits / is Blocked, ...": the follow-up waits for the current strike.
  "paperfu.afterCurrentStrike": (op, o) => exactly(o, { handler: o.handler }) && op.then
    && { ...(op.trigger ? { trigger: op.trigger } : {}), action: "choice", target: "self", options: { kind: "afterThisStrike" }, then: [].concat(op.then) },
  // "Remove Stapled or 1 Paper Cut from your fighter. If a token or stack was actually removed, ..." (the follow-up rides
  // on the option that removed something).
  "paperfu.choosePresentStatusRemoval": (op, o) => exactly(o, { handler: o.handler, choices: o.choices, requireActualRemoval: true }) && Array.isArray(o.choices) && o.choices.every((entry) => exactly(entry, { status: entry.status, amount: entry.amount }) && Number.isInteger(entry.amount))
    && choose(op, o.choices.map((entry) => ({ label: `Remove ${entry.amount} ${entry.status}`, conditions: [{ kind: "hasStatus", target: "self", status: entry.status }], effects: [{ action: "removeStatus", target: "self", status: entry.status, amount: entry.amount }, ...[].concat(op.then ?? [])] }))),
  // "Set aside 1 Defense (or any card) from hand. Add it to your hand after this turn's normal Hide draw."
  "paperfu.reserveHandCardUntilHideDraw": (op, o) => exactly(o, { handler: o.handler, cardType: o.cardType, capacity: 1, return: "afterCurrentTurnHideDraw", independentOfSource: true, isDraw: false })
    && { trigger: op.trigger, action: "choice", target: "self", options: { operation: "setHandCardAside", ...(o.cardType ? { type: o.cardType } : {}), release: "afterHideDraw" } },
  "paperfu.reserveUntilAfterHideDraw": (op, o) => exactly(o, { handler: o.handler, origin: "hand", count: 1, sourceIndependent: true, countsAsDraw: false, expires: "thisHideEnd" })
    && { trigger: op.trigger, action: "choice", target: "self", options: { operation: "setHandCardAside", release: "afterHideDraw" } },
  // "Choose one" among printed branches, each with its own conditions and effects.
  "paperfu.chooseLegalBranch": (op, o) => exactly(o, { handler: o.handler, choices: o.choices }) && Array.isArray(o.choices) && o.choices.every((entry) => !Object.keys(entry).some((key) => !["label", "conditions", "effects"].includes(key)))
    && choose(op, o.choices.map((entry) => ({ label: entry.label, ...(entry.conditions ? { conditions: entry.conditions } : {}), effects: entry.effects }))),
  // "If this Blocks, apply Stapled to the attacker. Record High or Low."
  chooseRecordedZoneAndApplyStatus: (op, o) => exactly(o, { status: "Stapled", amount: 1, zones: ["High", "Low"], target: "opponent" })
    && choose(op, o.zones.map((zone) => ({ label: `Staple them ${zone}`, effects: [{ action: "applyStatus", target: "opponent", status: o.status, amount: o.amount, options: { zone } }] }))),
  // Locations: scene counts, scene changes, each player in turn, paid scene actions and card moves.
  ...LOCATION_COMPOSITIONS,
  // Learned Combos: their own resolvers, as a Combo's native choices and plain operations.
  ...COMBO_COMPOSITIONS,
};

/** "Apply Stapled ... Record High or Low for Stapled": the zone is chosen first and bound, then the status records it. */
function zoneBeforeStatus(effects) {
  const ask = effects.find((effect) => effect.action === "chooseZone" && effect.options?.forStatus);
  if (!ask) return effects;
  const status = ask.options.forStatus;
  const bind = `zoneFor${status.replace(/\W/g, "")}`;
  if (!effects.some((effect) => effect.action === "applyStatus" && effect.status === status && !effect.options?.zone && !effect.options?.recordedZone)) return effects;
  return [{ ...ask, options: { zones: ask.options.zones, bind } }, ...effects.filter((effect) => effect !== ask).map((effect) => effect.action === "applyStatus" && effect.status === status ? { ...effect, options: { ...(effect.options ?? {}), recordedZone: bind } } : effect)];
}

/**
 * Exact printed patterns with no resolver name, each read as plain operations: (op) => rewrite, or null when it is not
 * that pattern.
 */
const PRINTED_PATTERNS = [
  // "Your next Attack this turn gains Flow" (printed as a Flow with a next-Attack duration): a rider the next Attack takes.
  (op) => op.action === "grantFlow" && op.duration === "nextAttackThisTurn" && exactly(op.options, { consumeOn: "declaration", normalFlowLimit: true, drawAfterAttackResolve: true })
    ? { trigger: op.trigger, action: "choice", target: "self", options: { operation: "nextAttackRider", flow: true } } : null,
  (op) => op.action === "grantFlow" && op.duration === "thisTurn" && exactly(op.options, { nextAttackOnly: true, sharedFlowDrawCap: "player once/turn" })
    ? { ...(op.trigger ? { trigger: op.trigger } : {}), action: "choice", target: "self", options: { operation: "nextAttackRider", flow: true } } : null,
  // "Your next Attack this Yell may be declared Low instead of its printed zone. If changed this way, its first strike
  // gets -1 Attack Power. Any next Attack consumes the permission."
  (op) => op.action === "chooseZone" && op.nativeEffect === "combat.chooseZone" && ["High", "Mid", "Low"].includes(op.options?.alternative) && Number.isInteger(op.options?.changedZoneFirstStrikePower)
    && exactly(op.options, { scope: "nextAttackThisYell", alternative: op.options.alternative, optional: true, changedZoneFirstStrikePower: op.options.changedZoneFirstStrikePower, consumeOnAnyNextAttack: true, respectCannot: true, expires: "yellEnd" })
    ? { ...(op.trigger ? { trigger: op.trigger } : {}), action: "choice", target: "self", options: { operation: "nextAttackRider", alsoZone: op.options.alternative, changedZonePower: op.options.changedZoneFirstStrikePower } } : null,
  // "Your next Kata this turn grants 2 bonus Focus after it resolves" (does not stack across copies).
  (op) => op.action === "gainFocus" && op.duration === "thisTurn" && JSON.stringify(op.conditions) === JSON.stringify([{ kind: "nextActualKataPlayedAfterSourceThisTurn" }, { kind: "ownTurn" }])
    ? { trigger: op.trigger, action: "choice", target: "self", ...(op.limit ? { limit: op.limit } : {}), options: { operation: "nextKataBonus", focus: op.amount } } : null,
];

/** The operations with every conditional on exactly `[condition]` replaced by the branch that holds (null if `[condition]`
 * is used any other way). */
function settleCondition(ops, condition, holds) {
  const key = JSON.stringify([condition]);
  return [].concat(ops ?? []).flatMap((op) => {
    if (op?.action === "conditional" && JSON.stringify(op.conditions) === key) return [].concat((holds ? op.then : op.else) ?? []);
    return [op];
  });
}

// "You may discard 1 other card as a cost. ... If you paid that cost, ...": two labelled options, the paid one with the
// discard as its cost; the "if you paid" conditional becomes the branch each option implies.
function optionalDiscardCost(op) {
  const o = op.options;
  if (op.action !== "choice" || !o || Array.isArray(o) || !exactly(o, { optionalCost: o.optionalCost, bind: o.bind }) || typeof o.bind !== "string") return null;
  const cost = o.optionalCost;
  if (!exactly(cost, { action: "discard", target: "self", amount: 1, excludeSource: true })) return null;
  const paid = { kind: "costPaid", value: o.bind };
  return choose(op, [{ label: "Discard 1 card first", costs: [discardFromHand(1)], effects: settleCondition(op.then, paid, true) }, { label: "Do not pay", effects: settleCondition(op.then, paid, false) }]);
}

// "Choose one: ink; or deadline" printed as named modes that a following conditional reads.
function namedModes(op) {
  const o = op.options;
  if (op.action !== "choice" || !o || Array.isArray(o) || !exactly(o, { modes: o.modes }) || !Array.isArray(o.modes) || o.modes.length < 2 || !o.modes.every((mode) => typeof mode === "string")) return null;
  return choose(op, o.modes.map((mode) => ({ label: mode[0].toUpperCase() + mode.slice(1), effects: settleCondition(op.then, { kind: "chosenMode", value: mode }, true).flatMap((child) => child?.action === "conditional" && child.conditions?.[0]?.kind === "chosenMode" && child.conditions.length === 1 ? [].concat(child.else ?? []) : [child]) })));
}

/** Every printed-text pattern, tried in order: the general ones, the Location ones, then the two above. */
const PATTERNS = [...PRINTED_PATTERNS, ...LOCATION_PATTERNS, optionalDiscardCost, namedModes];

/** Labelled options whose one cost is "remove one chosen status" become one option per status that can be removed. */
function expandChosenStatusCost(option) {
  const [cost] = option.costs ?? [];
  const o = cost?.options;
  if (option.costs?.length !== 1 || o?.resolver !== "removeOneChosenStatus") return [option];
  if (!exactly(o, { statuses: ["Stapled", "Laminate"], requirePresent: true, removeAllOfChosen: true, stage: "beforeDeclaration", noTearBonus: true })) return [option];
  return o.statuses.map((status) => ({ ...option, label: `${option.label}: ${status}`, conditions: [...(option.conditions ?? []), { kind: "hasStatus", target: "self", status }], costs: [{ action: "removeStatus", target: "self", status, amount: "all", options: { noTearBonus: true } }] }));
}

/** The operations one printed operation stands for (most compositions are one operation; a few are two). */
function plainOps(op) {
  if (!op || typeof op !== "object") return [op];
  const name = !Array.isArray(op.options) ? op.options?.resolver ?? op.options?.handler : null;
  const compose = typeof name === "string" ? COMPOSITIONS[name] : null;
  const pattern = compose ? null : PATTERNS.map((rewrite) => rewrite(op)).find(Boolean);
  return [].concat(compose ? compose(op, op.options) || op : pattern ?? op).map(plainOne);
}

/** One operation with every known composition inside it written out. */
function plainOne(rewritten) {
  const out = { ...rewritten };
  for (const branch of ["then", "else"]) if (out[branch]) out[branch] = [].concat(out[branch]).flatMap(plainOps);
  if (Array.isArray(out.options)) out.options = out.options.flatMap(expandChosenStatusCost).map((option) => ({ ...option, ...(option.costs ? { costs: option.costs.flatMap(plainOps) } : {}), ...(option.effects ? { effects: zoneBeforeStatus(option.effects.flatMap(plainOps)) } : {}) }));
  return out;
}

const cache = new WeakMap();
/** A program with its known compositions written out as plain operations (the printed program is never changed). */
export function plainProgram(program) {
  if (!Array.isArray(program)) return program;
  if (!cache.has(program)) cache.set(program, program.flatMap(plainOps));
  return cache.get(program);
}
