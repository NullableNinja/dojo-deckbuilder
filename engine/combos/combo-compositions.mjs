/**
 * Learned Combo compositions: a Combo resolver (`ultimate.v3.*`) printed in exactly its published shape is written out
 * as the plain operations the interpreter already runs (engine/combos/combo-programs.mjs for a Combo's own choices: choose a
 * fighter, choose your own cards, play an Attack from hand with riders on it). A resolver in any other shape is left as
 * it is and keeps blocking its card.
 *
 * Pure data in, data out: no card names or IDs, no game state.
 */

const ZONES = ["High", "Mid", "Low"];
const NEGATIVE_STATUSES = ["Ink Blot", "Scorch", "Laminate", "Stapled", "Denied", "Paper Cut", "Wet Floor", "Crumpled"];

/** True when `options` holds exactly these fields (besides `resolver`) with these values. */
function exactly(options, expected) {
  const keys = Object.keys(options ?? {}).filter((key) => key !== "resolver");
  return keys.length === Object.keys(expected).length && keys.every((key) => JSON.stringify(options[key]) === JSON.stringify(expected[key]));
}
const isCount = (value) => Number.isInteger(value) && value >= 1;

// ---------- The plain pieces (the same shapes the published Combos print natively) ----------

const activate = (action, extra = {}) => ({ trigger: "activate", action, target: "self", ...extra });
const choice = (options, extra = {}) => activate("choice", { options, ...extra });
/** "Choose a conscious, legally targetable opposing active fighter" (with the statuses it must have, and a status it
 * must be able to take, where the card prints them). */
const chooseTarget = (filter = {}) => choice({ operation: "select", bind: "target", owner: "opponent", from: "activeFighters", min: 1, max: 1, filter: { conscious: true, legallyTargetable: true, ...filter }, distinctInstances: true });
const chooseOwnCards = (bind, from, filter, min, max) => choice({ operation: "select", bind, owner: "self", from, filter, min, max, distinctInstances: true });
const playAttack = (filter, riders, zone) => choice({ operation: "playPhysicalAttack", from: "hand", owner: "self", filter, min: 1, max: 1, mode: "play", targetBind: "target", bind: "attack", mandatoryCostPreflight: true, provenance: "comboRoot", program: riders, ...(zone ? { declaredZone: zone } : {}) });
const firstStrikePower = (amount) => ({ trigger: "onAttackDeclared", action: "modifyAttackPower", target: "source", amount, options: { strikeOrdinals: [1] } });
const firstStrikePiercing = (amount) => ({ trigger: "onAttackDeclared", action: "piercing", target: "source", amount, options: { strikeOrdinals: [1], matchingArmorOnly: true } });
/** "If it Hits" / "on its first Hit": once in the Attack, at its first actual HP loss. */
const onFirstHit = (then) => ({ trigger: "onHit", action: "conditional", target: "source", conditions: [{ kind: "attackHit", value: true }], limit: { per: "action", max: 1 }, then });
const afterWholeAttack = (then) => ({ trigger: "afterResolve", action: "conditional", target: "source", conditions: [{ kind: "selectedActionFinished", value: true }], limit: { per: "action", max: 1 }, then });
const endAttacks = () => choice({ operation: "endAttacks", expires: "thisYellEnd", subject: "originalSourceFighter" });
// `wear`: the exhaust wears the item only when its card prints that it does (docs/decisions/cards-printed-text-wins.md CARDS-R2).
const exhaustReadyWeapons = (amount, hands, wear) => choice({ operation: "exhaustChosenEquipmentAsCost", owner: "self", equipped: true, ready: true, unbroken: true, naturalWear: wear, type: "Weapon", ...(hands ? { hands } : {}) }, amount > 1 ? { amount } : {});
const isFlag = (value) => typeof value === "boolean";
const status = (target, name, amount) => activate("applyStatus", { target, status: name, amount });
const removeStatus = (target, name, amount) => activate("removeStatus", { target, status: name, amount });
const nextDefenseGuard = (guard) => choice({ operation: "nextDefenseRider", guard });

// ---------- Effects a Combo's Attack prints on its first Hit ----------

const HIT_EFFECTS = {
  // "Apply Stapled recording High to that fighter."
  "ultimate.v3.applyStapledAtZone": (op, o) => exactly(o, { target: "opponent", zone: o.zone }) && ZONES.includes(o.zone)
    && activate("applyStatus", { target: "opponent", status: "Stapled", amount: 1, options: { zone: o.zone } }),
  // "Return 1 different Attack with numeric printed Power at most 2 from your discard to hand" (the Attack that Hit is
  // in play, never in the discard, so it is always a different one).
  "ultimate.v3.retrieveOtherSmallAttack": (op, o) => exactly(o, { from: "personalDiscard", numericPrintedPowerAtMost: o.numericPrintedPowerAtMost, excludeCurrentAttack: true, max: 1 }) && isCount(o.numericPrintedPowerAtMost)
    && choice({ operation: "returnDiscardToHand", cardType: "Attack", amount: 1, printedPowerAtMost: o.numericPrintedPowerAtMost }),
};
/** A first-Hit effect as plain operations, or null when one of them is not a known shape. */
function hitEffects(effects) {
  const plain = effects.map((effect) => {
    const name = effect?.options?.resolver;
    if (!name) return effect?.action === "applyStatus" ? { ...effect, trigger: "activate" } : null;
    return HIT_EFFECTS[name]?.(effect, effect.options) || null;
  });
  return plain.every(Boolean) ? plain : null;
}

// ---------- The Combo resolvers ----------

/** "Play 1 (High Kick / Low Sweep or Kick / Mid Attack) from hand with +N first-strike Power (and Piercing N). On its first
 * Hit, ... After it resolves, you cannot play more Attacks this Yell." */
function playHandAttack(op, o) {
  const fields = ["requiredTags", "anyTag", "requiredZone", "powerBonus", "piercing", "firstStrikeOnly", "endAttacksAfterResolve", "onFirstHit"];
  if (Object.keys(o).some((key) => key !== "resolver" && !fields.includes(key)) || o.firstStrikeOnly !== true || !ZONES.includes(o.requiredZone) || !isCount(o.powerBonus)) return null;
  if (o.requiredTags !== undefined && (!Array.isArray(o.requiredTags) || o.requiredTags.length !== 1)) return null;
  if (o.anyTag !== undefined && (!Array.isArray(o.anyTag) || o.anyTag.length < 2 || o.requiredTags !== undefined)) return null;
  if ((o.piercing !== undefined && !isCount(o.piercing)) || (o.endAttacksAfterResolve !== undefined && o.endAttacksAfterResolve !== true)) return null;
  const onHit = o.onFirstHit === undefined ? [] : Array.isArray(o.onFirstHit) ? hitEffects(o.onFirstHit) : null;
  if (!onHit) return null;
  const filter = { ...(o.requiredTags ? { actualTag: o.requiredTags[0] } : {}), ...(o.anyTag ? { actualTagIncludesAny: o.anyTag } : {}), legalDeclaredZone: o.requiredZone };
  const riders = [firstStrikePower(o.powerBonus), ...(o.piercing ? [firstStrikePiercing(o.piercing)] : []), ...(onHit.length ? [onFirstHit(onHit)] : []), ...(o.endAttacksAfterResolve ? [afterWholeAttack([endAttacks()])] : [])];
  return [chooseTarget(), playAttack(filter, riders, o.requiredZone)];
}

/** "Use your available normal Reversal with a Low Attack from hand. Its first strike gains +2 Power; if it Hits, apply
 * Wet Floor to that attacker." */
function normalZoneReversal(op, o) {
  if (!exactly(o, { from: "hand", zone: o.zone, powerBonus: o.powerBonus, onHit: o.onHit, spendNormalReversal: true, noExtraAllowance: true }) || !ZONES.includes(o.zone) || !isCount(o.powerBonus) || !Array.isArray(o.onHit)) return null;
  const onHit = hitEffects(o.onHit);
  if (!onHit) return null;
  return choice({ operation: "playPhysicalAttack", from: "hand", owner: "self", filter: { legalDeclaredZone: o.zone }, min: 1, max: 1, mode: "normalReversal", targetBind: "recordedAttacker", bind: "attack", mandatoryCostPreflight: true, provenance: "comboRoot",
    program: [firstStrikePower(o.powerBonus), onFirstHit(onHit)], declaredZone: o.zone, commitNormalAllowance: true });
}

/** "Reveal and reserve 2 other Hand Attacks in hand. Play 1 Kick from hand; its first strike may use their summed numeric
 * printed Power, capped at 6, instead of its own. Release the revealed cards after the Attack." The higher Power is always
 * used (decision 243): the Kick's first strike gains the difference when the capped sum beats its own printed Power. */
function revealHandsPowerReplacementKick(op, o) {
  if (!exactly(o, { revealCount: o.revealCount, filter: o.filter, actualHandKick: true, cap: o.cap, reserveThroughAction: true, firstStrikeOnly: true, noRulesCopy: true })) return null;
  if (!isCount(o.revealCount) || !isCount(o.cap) || !exactly(o.filter, { tag: o.filter?.tag, numericPrintedPower: true }) || typeof o.filter.tag !== "string") return null;
  const revealed = "revealed", sum = "revealedPower";
  return [
    chooseOwnCards(revealed, "hand", { actualType: "Attack", actualTag: o.filter.tag, numericPrintedPower: true, distinctFromSelectedAttack: true }, o.revealCount, o.revealCount),
    choice({ operation: "revealAndReserve", bind: revealed, release: "afterAttack" }),
    choice({ operation: "snapshot", bind: sum, formula: `printedPower(${revealed})`, min: 0, max: o.cap }),
    chooseTarget(),
    playAttack({ actualTag: "Kick" }, [{ trigger: "onAttackDeclared", action: "modifyAttackPower", target: "source", options: { strikeOrdinals: [1], replacePrintedPowerFrom: sum, max: o.cap } }]),
  ];
}

export const COMBO_COMPOSITIONS = {
  "ultimate.v3.revealHandsPowerReplacementKick": revealHandsPowerReplacementKick,
  // "Your next Market purchase this Ascend costs 3 less Focus, minimum 1. You may put that bought card on top of your deck
  // instead of in discard."
  "ultimate.v3.nextMarketDiscountAndTopdeck": (op, o) => exactly(o, { discount: o.discount, floor: o.floor, oneActualPurchase: true, optionalAcquisitionDestination: "deckTop", expires: "thisHide", excludeComboAcquisition: true }) && isCount(o.discount) && isCount(o.floor)
    && choice({ operation: "registerMarketDiscount", amount: o.discount, floor: o.floor, topdeckOption: true }),
  "ultimate.v3.normalLowReversal": normalZoneReversal,
  "ultimate.v3.playHandAttack": playHandAttack,
  // "Exhaust 1 ready equipped Weapon. Recover 3 HP and gain 2 Barrier. You cannot play more Attacks this Yell."
  "ultimate.v3.exhaustWeaponForSerenity": (op, o) => exactly(o, { requireReady: true, heal: o.heal, barrier: o.barrier, endAttacksThisYell: true, wearAfterWholeAction: o.wearAfterWholeAction }) && isCount(o.heal) && isCount(o.barrier) && isFlag(o.wearAfterWholeAction)
    && [exhaustReadyWeapons(1, undefined, o.wearAfterWholeAction), activate("heal", { amount: o.heal, options: { capAtMaxHP: true } }), status("self", "Barrier", o.barrier), endAttacks()],
  // "Exhaust 1 ready equipped two-Hand Weapon. Gain 3 Barrier. Your next played Defense before your next Hide gains +2 Guard."
  "ultimate.v3.exhaustTwoHandWeaponAndBrace": (op, o) => exactly(o, { requireReady: true, barrier: o.barrier, nextPlayedDefenseGuard: o.nextPlayedDefenseGuard, expires: "nextHide", wearAfterWholeAction: o.wearAfterWholeAction }) && isCount(o.barrier) && isCount(o.nextPlayedDefenseGuard) && isFlag(o.wearAfterWholeAction)
    && [exhaustReadyWeapons(1, 2, o.wearAfterWholeAction), status("self", "Barrier", o.barrier), nextDefenseGuard(o.nextPlayedDefenseGuard)],
  // "Exhaust 2 ready equipped one-Hand Weapons. Return up to 2 Defenses from your discard to hand. Your next played Defense
  // before your next Hide gains +1 Guard."
  "ultimate.v3.dualWeaponDefenseRecovery": (op, o) => exactly(o, { weapons: o.weapons, handsEach: o.handsEach, requireReady: true, discardDefenses: { min: 0, max: o.discardDefenses?.max }, nextPlayedDefenseGuard: o.nextPlayedDefenseGuard, expires: "nextHide", wearEachBoundItemOnce: o.wearEachBoundItemOnce })
    && isCount(o.weapons) && isCount(o.handsEach) && isCount(o.discardDefenses.max) && isCount(o.nextPlayedDefenseGuard) && isFlag(o.wearEachBoundItemOnce)
    && [exhaustReadyWeapons(o.weapons, o.handsEach, o.wearEachBoundItemOnce), choice({ operation: "returnDiscardToHand", cardType: "Defense", amount: o.discardDefenses.max, optional: true }), nextDefenseGuard(o.nextPlayedDefenseGuard)],
  // "Discard 1 Attack and 1 Consumable from hand (paid together). <then: recover 4 HP, draw 3>."
  "ultimate.v3.atomicHandCosts": (op, o) => exactly(o, { cards: o.cards, destination: "personalDiscard", notPlayOrUse: true }) && Array.isArray(o.cards) && o.cards.length > 0 && o.cards.every((entry) => exactly(entry, { type: entry.type, count: entry.count }) && isCount(entry.count) && typeof entry.type === "string")
    && choice({ kind: "atomicCost", mandatory: true, costs: o.cards.map((entry) => activate("discard", { amount: entry.count, options: { from: "hand", controllerChooses: true, filter: { type: entry.type } } })) }, { then: [].concat(op.then ?? []) }),
  // "Choose an opposing active fighter with Wet Floor who can take Laminate. Remove their Wet Floor, apply Laminate to them.
  // <then: gain 2 Barrier, draw 1, discard 1>."
  "ultimate.v3.atomicStatusConversion": (op, o) => exactly(o, { target: "opponent", requiredStatus: o.requiredStatus, removeAllRequired: true, apply: o.apply, preflightReapplyLock: true }) && NEGATIVE_STATUSES.includes(o.requiredStatus) && NEGATIVE_STATUSES.includes(o.apply)
    && [chooseTarget({ withStatuses: [o.requiredStatus], canTakeStatus: o.apply }), removeStatus("opponent", o.requiredStatus, "all"), status("opponent", o.apply, 1), ...[].concat(op.then ?? [])],
  // "Choose an opposing active fighter with both Ink Blot and Scorch. Remove 1 of their Scorch, deal 3 direct HP loss to
  // them, then (if they are still conscious) apply 1 Ink Blot."
  "ultimate.v3.inkfireConversion": (op, o) => exactly(o, { target: "opponent", requiredStatuses: o.requiredStatuses, removeScorchAsCost: o.removeScorchAsCost, directHpLoss: o.directHpLoss, thenInk: o.thenInk, stopOnTargetKO: true })
    && Array.isArray(o.requiredStatuses) && o.requiredStatuses.includes("Scorch") && o.requiredStatuses.every((name) => NEGATIVE_STATUSES.includes(name)) && isCount(o.removeScorchAsCost) && isCount(o.directHpLoss) && isCount(o.thenInk)
    && [chooseTarget({ withStatuses: o.requiredStatuses }), removeStatus("opponent", "Scorch", o.removeScorchAsCost), activate("loseHP", { target: "opponent", amount: o.directHpLoss }),
      activate("conditional", { conditions: [{ kind: "conscious", target: "opponent" }], then: [status("opponent", "Ink Blot", o.thenInk)] })],
  // "Choose an opposing active fighter with Crumpled. Remove 1 or 2 of their Crumpled stacks and apply that many Scorch. If
  // you removed 2, draw 2 cards, then discard 1 card."
  "ultimate.v3.creaseToScorch": (op, o) => exactly(o, { target: "opponent", requiredStatus: "Crumpled", removeMin: 1, removeMax: 2, applyScorchEqualActualRemoved: true, twoRemovedReward: o.twoRemovedReward }) && Array.isArray(o.twoRemovedReward)
    && [chooseTarget({ withStatuses: ["Crumpled"] }), choice([
      { label: "Remove 1 Crumpled: apply 1 Scorch", effects: [removeStatus("opponent", "Crumpled", 1), status("opponent", "Scorch", 1)] },
      { label: "Remove 2 Crumpled: apply 2 Scorch, then draw 2 and discard 1", conditions: [{ kind: "hasStatus", target: "opponent", status: "Crumpled", operator: ">=", amount: 2 }],
        effects: [removeStatus("opponent", "Crumpled", 2), status("opponent", "Scorch", 2), ...o.twoRemovedReward.map((effect) => ({ ...effect, trigger: "activate" }))] },
    ])],
  // "You may bottom-deck 1 Attack from your play area to draw 1 card. If that Attack Hit this fighter this Yell, also gain
  // Rush Order."
  "ultimate.v3.optionalTrailAttackBottom": (op, o) => exactly(o, { from: "ownPlayArea", actualType: "Attack", draw: o.draw, ifHitExactTargetThisYell: o.ifHitExactTargetThisYell, samePhysicalInstance: true }) && isCount(o.draw) && Array.isArray(o.ifHitExactTargetThisYell)
    && choice([
      { label: `Bottom-deck an Attack from play: draw ${o.draw}`, conditions: [{ kind: "playAreaHasType", value: "Attack" }],
        effects: [chooseOwnCards("trail", "playArea", { actualType: "Attack", movable: true }, 1, 1), activate("bottomDeck", { options: { bind: "trail", from: "playArea", to: "deckBottom", mandatoryPayment: true } }), activate("draw", { amount: o.draw }),
          activate("conditional", { conditions: [{ kind: "boundCardHitTargetThisYell", binding: "trail" }], then: o.ifHitExactTargetThisYell.map((effect) => ({ ...effect, trigger: "activate" })) })] },
      { label: "Keep it in play", effects: [] },
    ]),
  // "Choose up to 3 Attacks from your discard. Reserve 1 to add after this Hide draw; bottom the others."
  "ultimate.v3.routeDiscardAttacks": (op, o) => exactly(o, { from: "personalDiscard", min: 1, max: o.max, reserveFor: "afterThisHideDraw", reserve: 1, remainder: "deckBottom", notDraw: true }) && isCount(o.max)
    && [chooseOwnCards("routed", "personalDiscard", { actualType: "Attack", movable: true }, 1, o.max), choice({ operation: "routeBoundCards", bind: "routed", reserve: 1, release: "afterHideDraw", remainder: "deckBottom" })],
  // "Return that exact Dodge (the Defense whose Block opened this window) from your discard to hand if it is still there."
  "ultimate.v3.returnBoundDodge": (op, o) => exactly(o, { from: "personalDiscard", onlyExactEnablingInstance: true, notDraw: true })
    && choice({ operation: "moveEventCard", event: "defense", destination: "hand" }),
  // "Reserve up to 2 Defense cards from your discard. After your next Hide draw, return 1 to hand and discard the other."
  "ultimate.v3.reserveDefensesForNextHide": (op, o) => exactly(o, { from: "personalDiscard", min: 1, max: o.max, returnToHand: 1, discardRemainder: true, returnEvent: "afterNextHideDraw", notDraw: true }) && isCount(o.max)
    && [chooseOwnCards("shelved", "personalDiscard", { actualType: "Defense", movable: true }, 1, o.max), choice({ operation: "reserveBoundCards", bind: "shelved", release: "afterHideDraw", keep: 1 })],
  // "Your next Attack this Yell gains +2 first-strike Power and Flow" (that Attack is the Combo's: no Focus or Momentum).
  // "comboRoot" only where the card prints that the Attack yields no Focus or Momentum (CARDS-R3).
  "ultimate.v3.prepareNextAttack": (op, o) => exactly(o, { powerBonus: o.powerBonus, flow: true, firstStrikeOnly: true, expires: "thisYellEnd", ...(o.comboRoot ? { comboRoot: true } : {}) }) && isCount(o.powerBonus)
    && choice({ operation: "nextAttackRider", power: o.powerBonus, flow: true, ...(o.comboRoot ? { comboRoot: true } : {}) }),
};
