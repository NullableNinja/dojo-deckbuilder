// Procedures any Second Printing card may print about a strike and the fighter it struck (docs/second-printing-bosses-
// plan.md, step 2, group E). A program names one with `options.procedure`; the interpreter (engine/effects/effect-program.mjs)
// accepts it only in exactly the shape checked here and hands it to the host (`host.performProcedure`), which does the
// work through the game methods named below. Nothing here knows a card's name or ID.
//   exhaustRecordedTargetEquipmentSlot          exhaust the struck fighter's Equipment in one slot ("their Feet Armor");
//   capCurrentStrikeDamage                      this strike deals at most N damage before Barrier;
//   ignoreGuardComponent                        this strike ignores Guard granted by Ongoing effects (a Location's);
//   nextPaidMarketPurchaseSurcharge             the struck player's next paid Market purchase this round costs +N;
//   preventRecordedFighterNormalReversal        the struck fighter cannot make a Reversal before the next Honor;
//   revealAndDiscardRecordedDefenderHandCard    the struck player reveals their hand and discards a card of a type;
//   preventNextVoluntaryInitiateTagByRecordedFighter  the struck fighter cannot tag out at its player's next Initiate;
//   directHPToOtherActivePlayerFighters         every other active player fighter loses N HP directly;
//   drawForRecordedDefendingController          the struck player draws N.
// "The struck fighter" (the recorded target) is the fighter the interpreter calls "opponent" for this run: the bound
// target, or the actor's opponent in the strike.
import { exactly, isWhole } from "./procedure-shapes.mjs";

const SLOTS = new Set(["Head", "Chest", "Arms", "Legs", "Feet", "Accessory"]);
/** The equipment kinds a slot may be narrowed to ("Feet Armor"), by the subtype the engine deals them as. */
const SLOT_KINDS = { Armor: "Defense Equipment", Gear: "Gear" };

/** "Feet Armor", "Accessory": { slot, subtype } (subtype null for any Equipment in that slot), or null. */
export function slotSelector(text) {
  const [slot, kind, ...rest] = String(text ?? "").trim().split(/\s+/);
  if (!SLOTS.has(slot) || rest.length || (kind !== undefined && !SLOT_KINDS[kind])) return null;
  return { slot, subtype: kind ? SLOT_KINDS[kind] : null };
}

/** Does this equipped card sit in the selected slot? */
export const fillsSlot = (card, selector) => String(card?.stats?.Slot ?? "") === selector.slot && (!selector.subtype || card.subtype === selector.subtype);

const amount = (value) => isWhole(value, 1, 5);

/** The procedures and the exact shape each is printed in. */
export const STRIKE_PROCEDURES = /* @__PURE__ */ Object.freeze({
  exhaustRecordedTargetEquipmentSlot: exactly(
    // Exhausting does not end an item's passive contribution and is not a use (it never wears the item).
    { slot: (value) => slotSelector(value) !== null, maximum: 1, ifPresent: true },
    { alreadyExhausted: "noAdditionalEffect", passiveArmorRemains: true, passiveEquipmentRemains: true, forcedExhaustIsNotUse: true },
  ),
  capCurrentStrikeDamage: exactly({ maximum: (value) => isWhole(value, 0, 20), order: "afterPreCapBonusesBeforeBarrier" }),
  ignoreGuardComponent: exactly({ component: "ongoingGuardOnly", duration: "currentStrike", preserveCharacterDEF: true, preserveArmor: true, preservePlayedDefenseGuard: true }),
  nextPaidMarketPurchaseSurcharge: exactly({
    stacking: "replaceSameCatalogMarker", nativeEffect: "economy.modifyCost", amount, targetController: "originalTargetController", afterDiscounts: true,
    minimumFinalCost: (value) => isWhole(value, 0, 10), paidMarketOnly: true, freeAcquisitionsUnaffected: true, comboLearningUnaffected: true,
    consume: "actualMarketPayment", expires: "nextHonor", sharedBy: "targetPlayer+catalogId",
  }),
  preventRecordedFighterNormalReversal: exactly({ stacking: "refresh", targetFighter: "recordedTarget", expires: "nextHonor", grantsExtraReversal: false }),
  revealAndDiscardRecordedDefenderHandCard: exactly({
    owner: "originalTargetController", revealWholeHand: true, filter: (value) => typeof value?.type === "string" && Object.keys(value).length === 1,
    amount: 1, ifAble: true, chooser: "defendingPlayer", revealAndDiscardAtomic: true, noPrintedFocus: true,
  }),
  preventNextVoluntaryInitiateTagByRecordedFighter: exactly({
    stacking: "refreshSameRestriction", targetFighter: "recordedTarget", expires: "afterAffectedControllerNextInitiate",
    mandatoryKOReplacementUnaffected: true, otherTimingsUnaffected: true, expiresEvenOnBench: true,
  }),
  directHPToOtherActivePlayerFighters: exactly({
    amount, snapshot: "otherConsciousActivePlayerFightersAtRiderStart", exclude: "originalTargetFighter", solo: "noRecipients", benchesExcluded: true,
    bypassArmorGuardBarrier: true, generatesMomentum: false, simultaneousRecipients: true, completeBeforeKOReplacement: true,
  }),
  drawForRecordedDefendingController: exactly({ amount, owner: "originalTargetController", normalReshuffle: true, beforeKOReplacement: true }),
});

/** The fighter the interpreter calls "opponent" for this run (the struck fighter of the strike it answers). */
const recordedTarget = (run) => run.bindings?.fighters?.target ?? run.host.opponentId(run.actorId);

/** What each procedure does, as calls on the Second Printing game (engine/game.mjs). */
const PERFORMED = {
  exhaustRecordedTargetEquipmentSlot: (game, run, options) => game.exhaustEquipmentInSlot(recordedTarget(run), slotSelector(options.slot)),
  capCurrentStrikeDamage: (game, run, options) => run.host.adjustStrike(run, { cap: options.maximum }),
  ignoreGuardComponent: (game, run) => run.host.adjustStrike(run, { ignoreOngoingGuard: true }),
  nextPaidMarketPurchaseSurcharge: (game, run, options) => game.placePurchaseSurcharge(recordedTarget(run), run.catalogId, { amount: options.amount, minimum: options.minimumFinalCost }),
  preventRecordedFighterNormalReversal: (game, run) => game.restrictFighter(recordedTarget(run), { actions: ["normalReversal"], expires: "thisRound", source: run.catalogId }),
  revealAndDiscardRecordedDefenderHandCard: (game, run, options) => game.revealHandAndDiscard(run, recordedTarget(run), { filter: options.filter, amount: options.amount }),
  preventNextVoluntaryInitiateTagByRecordedFighter: (game, run) => game.restrictFighter(recordedTarget(run), { actions: ["voluntaryTag"], expires: "afterNextOwnInitiate", source: run.catalogId }),
  directHPToOtherActivePlayerFighters: (game, run, options) => game.directHPToOtherPlayerFighters(run, [run.actorId, recordedTarget(run)], options.amount),
  drawForRecordedDefendingController: (game, run, options) => game.drawFor(recordedTarget(run), options.amount),
};

/** The game performs a strike procedure for a run. Any other host procedure (a Boss host's) does nothing at a table
 * with no Boss seat. */
export function performStrikeProcedure(game, run, options) {
  PERFORMED[options.procedure]?.(game, run, options);
}
