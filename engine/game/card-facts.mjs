// The card facts and rule tables the engine's Game (engine/game-base.mjs) reads: what kind of card this is, which zones
// it covers, what an effect does and when it waits, the resolver tables headless play uses, the combat ledger and the
// table's mode. Pure: plain data in, plain data out; no game state, no randomness, no card names or IDs.
import { attackPower, guard } from "../bots/bots.mjs";

export const num = (value) => Number.parseInt(String(value ?? 0), 10) || 0;
export const remove = (array, value) => { const index = array.indexOf(value); if (index >= 0) array.splice(index, 1); };
export const isAttack = (card) => attackPower(card) > 0;
// A Defense card is a Technique (or Starter) printed as a Defense; Defense Equipment and
// Reaction Items carry Guard too but are equipped or played through their own windows.
export const isDefense = (card) => guard(card) > 0 && (card.subtype === "Defense" || card.details?.Type === "Defense");
// "A Defense or Armor must match that declared zone unless text says otherwise" (rules glossary: Zone).
export const coversZone = (card, zone) => { const printed = String(card.zone ?? "").toLowerCase(); return printed.includes("any") || printed.split(",").map((entry) => entry.trim()).includes(String(zone ?? "").toLowerCase()); };
// Armor protects its printed zone(s); a strike with no declared zone yet meets every Armor.
export const armorCoversZone = (card, zone) => zone === undefined || zone === null || coversZone(card, zone);
export const cardType = (card) => card.subtype === "Kata" ? "Kata" : isAttack(card) ? "Attack" : card.subtype;
export const cardIsKind = (card, kind) => kind === "Attack" ? isAttack(card) : kind === "Defense" ? isDefense(card) : cardType(card) === kind;
export const PERMANENT_EQUIPMENT = ["Weapon", "Gear", "Defense Equipment"];
export const zones = ["High", "Mid", "Low"];
// A card's tags, plus "Two-Handed" for a Weapon whose printed Hands is 2 or more (decision 62):
// no Weapon prints that tag, but Location text refers to two-handed Weapons.
export const printedTags = (card) => card ? [...(card.tags ?? []), ...(card.subtype === "Weapon" && num(card.stats?.Hands) >= 2 ? ["Two-Handed"] : [])] : [];
// "That Attack deals 0 damage": prevention large enough to stop any strike.
export const ALL_DAMAGE = 999;

export const conditionKind = (condition) => typeof condition === "string" ? (condition.match(/kind=([a-zA-Z]+)/)?.[1] ?? "") : String(condition?.kind ?? "");
export const effectParam = (effect, kind) => (effect.conditions ?? []).find((condition) => conditionKind(condition) === kind)?.value;
// Conditions that describe an Attack aimed at the effect's owner. An Equipment effect carrying one
// answers the opponent's declared Attack; every other Equipment effect of that trigger belongs to
// the owner's own Attack, Defense or card.
const INCOMING_ATTACK_CONDITIONS = new Set(["incomingAttackTargetsSelf", "firstIncomingAttackThisRound", "incomingZones", "incomingAttackZone", "incomingAttackUsesWeapon", "incomingAttackIsUnarmed"]);
export const answersIncomingAttack = (effect) => (effect.conditions ?? []).some((condition) => INCOMING_ATTACK_CONDITIONS.has(conditionKind(condition)));
const ATTACKED_THIS_TURN_CONDITIONS = new Set(["attackedThisTurn", "playedAttackThisTurn"]);
export const needsAnAttackThisTurn = (effect) => (effect.conditions ?? []).some((condition) => ATTACKED_THIS_TURN_CONDITIONS.has(conditionKind(condition)) && condition?.value !== false);
// Context keys an effect resolution writes for the combat totals.
export const COMBAT_MODIFIER_KEYS = ["attackPowerModifier", "opponentAttackPowerModifier", "guardModifier", "defenseModifier", "damagePrevention", "piercing"];
export const isZoneCall = (choiceKind) => choiceKind === "incoming-zone" || choiceKind === "next-attack-zone";
/** A queued choice built when its turn comes (see offerChoice); plain data, never a closure, so games stay copyable. */
export const isDeferred = (choice) => typeof choice?.deferred === "string";
export const deferredDiscard = (player, effectId, amount) => ({ deferred: "discard", playerId: player.id, effectId, amount });
// Where the cards named by a choice's options live, by choice kind (when the choice does not say).
export const CHOICE_CARD_ZONES = /* @__PURE__ */ Object.freeze({ "cycle-discard-draw": ["hand"], "field-prep": ["hand"], "deck-look": ["deck"], "equipment-toggle": ["equipment"], reversal: ["hand"], reaction: ["hand"], defense: ["hand"] });
export const printedZones = (card) => { const printed = String(card?.zone ?? ""); return /any/i.test(printed) ? [...zones] : zones.filter((zone) => printed.split(",").map((entry) => entry.trim().toLowerCase()).includes(zone.toLowerCase())); };

// Status durations (rules: Status Effects). A status is "standing" (it counts while it lasts) unless
// its duration waits for an event: those are consumed by that event or activate later.
//   endOfTurn / turn       end of the current turn          endOfRound / round   after End-of-Round
//   nextHonor              the next Honor Phase             scene                the next Scene Change
//   nextTurn               "until your next turn": the start of the holder's next turn (Initiate)
//   duringNextTurn         becomes `then` (default endOfTurn) when the holder's next turn starts
//   nextInitiate           resolves its payload at the holder's next Initiate, then ends
//   nextRound              becomes endOfRound at the next Honor ("next round")
//   endOfTargetNextTurn    delayed damage at the end of the holder's next turn
//   nextAttack / nextDefense / nextIncomingAttack / nextKata / nextPurchase   consumed by that event
// Any status may also carry `expires`: a second moment at which it ends unused.
export const DEFERRED_DURATIONS = new Set(["nextAttack", "nextDefense", "nextIncomingAttack", "nextKata", "nextPurchase", "nextInitiate", "nextRound", "duringNextTurn", "endOfTargetNextTurn"]);
export const DURATION_ALIASES = /* @__PURE__ */ Object.freeze({ turn: "endOfTurn", round: "endOfRound" });

// Resolvers whose printed text reads "your Reversal against that attacker gets +X Attack Power".
// They arm a bonus that only a Reversal against the blocked attacker consumes (rules: Reversal,
// "Specific card text may improve a Reversal only as written"). A fallback replaces the bonus
// when the Reversal window for that attacker closes without a Reversal.
export const REVERSAL_BONUS_RESOLVERS = /* @__PURE__ */ Object.freeze({
  "defense.reversalBonus": {},
  "character.reversalAfterBlock": {},
  "reaction.reversalOrDefenseFollowup": { fallback: { action: "modifyDefense", duration: "nextHonor" } },
});

// Combo payoffs that land on the opponent later: they need their own target and duration.
export const TARGETED_COMBO_RESOLVERS = new Set(["combo.nextRoundSpeed", "combo.nextReactionPenalty"]);

/** Named, signed contributions to one combat total, e.g. "3 Card + 1 ATK + 1 Tempo". */
export function combatLedger() {
  const parts = [];
  return {
    add(label, value, { keep = false } = {}) {
      if (!value && !keep) return;
      const existing = parts.find((part) => part.label === label);
      if (existing) existing.value += value; else parts.push({ label, value });
    },
    list() { return parts.map((part) => ({ ...part })); },
  };
}

export const CARD_FAMILIES = /* @__PURE__ */ Object.freeze([
  "Attacks", "Defenses", "Consumables", "Katas", "Weapons", "Defense Equipment",
  "Gear", "Reaction Items", "Combos", "Other",
]);

export function cardFamily(card) {
  const subtype = String(card?.subtype ?? "");
  if (attackPower(card) > 0) return "Attacks";
  if (guard(card) > 0) return "Defenses";
  if (subtype === "Attack" || card?.cardType === "Attack") return "Attacks";
  if (subtype === "Defense" || card?.cardType === "Defense") return "Defenses";
  if (subtype === "Consumable") return "Consumables";
  if (subtype === "Kata") return "Katas";
  if (subtype === "Weapon") return "Weapons";
  if (subtype === "Defense Equipment") return "Defense Equipment";
  if (subtype === "Gear") return "Gear";
  if (subtype === "Reaction Item") return "Reaction Items";
  if (subtype === "Combo" || subtype === "Learned Combo" || card?.cardType === "Combo") return "Combos";
  return "Other";
}

const cardTelemetryKeys = [
  "offered", "drawn", "purchased", "played", "discarded", "destroyed", "hits", "blocks",
  "damageDealt", "damagePrevented", "effectApplications", "equipmentReadied", "equipmentExhausted", "learned", "activated",
  "heldTurns", "heldBeforePlay", "heldBeforeDiscard", "heldBeforeDestroy",
];

export const emptyFamilyTelemetry = () => Object.fromEntries([...cardTelemetryKeys, "winnerGames"].map((key) => [key, 0]));

// These are the contracts shared by the runtime and the coverage auditor.
// Keep resolver names exact: a family prefix is not an implementation.
export const HEADLESS_RESOLVER_ACTIONS = /* @__PURE__ */ Object.freeze({
  "attack.optionalDiscardDraw": "cycleDiscardDraw", "defense.optionalDiscardDraw": "cycleDiscardDraw", "defense.stepBackCycle": "cycleDiscardDraw",
  "attack.grantNextAttackFlow": "grantFlow", "character.green.linkedSpeedTempoFlow": "grantFlow", "character.secondKickNextKickFlow": "grantFlow",
  "consumable.nextAttackFlowUntilEndOfTurn": "grantFlow", "consumable.gainXp": "gainXP",
  "kata.flowGrant": "grantFlow", "kata.purchaseDiscount": "modifyCost", "kata.deckLook": "deckLook",
  "defense.deckLookChoice": "deckLook", "consumable.topThreeAttackSelection": "deckLook", "consumable.reorderTopThree": "deckLook",
  "reaction.preventIncomingDamage": "preventDamage", "reaction.reduceDeclaredAttackPower": "modifyAttackPower", "reaction.defenseAgainstIncomingAttack": "reactionDefense",
  "consumable.modifyAttackStat": "modifyAttackPower", "consumable.removeTemporaryNegativeStatModifier": "removeTemporaryNegativeStatModifier",
  "consumable.healAndRemoveStatus": "removeTemporaryStatus", "consumable.nextKataFocusBonus": "grantKataFocus", "consumable.preventInterfereOnNextAttack": "restrictReaction",
  "consumable.untargetableUntilTurnOrAttack": "untargetable", "consumable.warrantyIcePop": "restrictConsumable", "attack.final.onlyAttackLock": "restrictAttack",
  "character.cannotEquipWeapons": "restrictWeapon", "character.equipDiscardPermanentUntilHide": "equipFromDiscard", "character.green.linkedAttackHitRecycle": "recycle",
  "character.green.linkedAttackHitRewardChoice": "hitChoice", "character.incomingAttackSlowChoice": "incomingAttackChoice", "character.revealConsumableCycle": "cycleDiscardDraw",
  "character.exhaustReadyEquipmentLock": "equipmentToggle", "character.discardJunkDestroyChoice": "discardOrDestroy", "character.forcedJunkDiscardDestroyChoice": "discardOrDestroy",
  "kata.recoverThenDiscard": "recoverThenDiscard", "kata.recycle": "recycle", "kata.equipFromHand": "equipFromHand",
  "consumable.setSpeedToValue": "setSpeed", "consumable.modifyDefenseUntilNextTurn": "modifyDefenseUntilNextTurn", "consumable.preventAttackUntilNextTurn": "restrictAttack",
});

export const HEADLESS_STRUCTURED_RESOLVERS = new Set([
  "equipment.structured", "location.structured",
  "attack.final.defensiveReaction", "attack.final.comboMultiplicity", "attack.final.fireDrillFeint", "attack.final.cycle", "attack.final.hitChoice",
  "character.noWeaponOffenseDefenseChoice", "character.ignoreTemporaryAttackBonusesOnceGame", "character.reduceLargeAttackModifier", "character.discardToChangeDeclaredZone",
  "character.revealReplacementOnceGame", "character.junkDiscardToBottomCycle", "character.green.repeatModifiedCardTypeBonus",
  "consumable.cancelReaction", "consumable.raffleTicket", "consumable.replaceDisarmWithSelfDestroy", "consumable.replaceRevealedMarketOrLocation", "consumable.suppressChosenWeaponClause", "consumable.blockedAttackBacklash",
  "defense.playRestriction", "defense.beltExam", "defense.forceNextAttackZone", "defense.blockChoice", "defense.reversalTargetProtection",
  "kata.flowGrant", "kata.attackModifier", "kata.attackRestriction", "kata.branch", "kata.deferredEvent", "kata.variableCycle", "kata.deckLook", "kata.revealUntil", "kata.equipmentChoice", "kata.equipmentActivation", "kata.markCard", "kata.purchaseDiscount", "kata.recoverThenDiscard", "kata.recycle", "kata.equipFromHand", "kata.weaponModifier", "kata.damagePrevention",
  "reaction.preventIncomingDamage", "reaction.reduceDeclaredAttackPower", "reaction.secondNormalAttackPenaltyAndInitiateDraw", "reaction.defenseAgainstIncomingAttack", "reaction.forceAttackerDrawDiscardBeforeDefense", "reaction.defenseBeltExamCredit", "reaction.reversalOrDefenseFollowup", "reaction.preventForcedDiscard", "reaction.outOfTurnConsumableShield",
  "combo.grantFlow", "combo.gainXP", "combo.equipmentDefenseSuppression", "combo.discardWeaponChoice",
  "boss.hitTempoLock", "boss.startTurnDiscard", "boss.reveal",
  "boss.attack.hitTempoLock", "boss.profile.kataDefense", "boss.profile.blockDefense", "boss.profile.startTurnDiscardOrPower", "boss.stage.enrage", "boss.stage.stats", "boss.technique.revealNextArsenal", "boss.technique.nextDefense",
  "attack.currentAttackFlow", "attack.nextAttackArmorPenalty", "character.marketDiscountFloor", "consumable.nextIncomingAttackDefense", "consumable.revealTopFocusValue", "consumable.ascendPurchaseDiscount",
  "defense.nextPurchaseDiscount", "defense.nextTurnPurchaseDiscount", "defense.armorDefenseBonus",
  "kata.choice", "kata.controlledEscalation", "kata.discardBranch", "kata.zoneAttackReward", "kata.copyKata", "kata.comboHitReward", "kata.threeZonePlan",
  "reaction.preserveMarketDiscount", "reaction.cancelComboPayoff",
  "combo.nextRoundSpeed", "combo.nextReactionPenalty",
]);

export const SEMANTIC_EFFECT_ACTIONS = /* @__PURE__ */ Object.freeze({ "equipment.modifyDefenseContribution": "modifyDefenseContribution", "combat.modifyDefense": "modifyDefense", "combat.grantFlow": "grantFlow", "core.gainXP": "gainXP", "core.reveal": "reveal", "economy.modifyCost": "modifyCost", "economy.spendFocus": "spendFocus", "core.moveCard": "moveCard", "core.shuffle": "shuffleDeck" });

/** The engine action an effect resolves as: the dispatch key of `applyCardEffects`. */
export function effectAction(effect) {
  const rawAction = effect.action ?? effect.effect;
  const semanticAction = rawAction === "custom" ? effect.effect : rawAction;
  let action = SEMANTIC_EFFECT_ACTIONS[semanticAction] ?? HEADLESS_RESOLVER_ACTIONS[effect.resolver] ?? semanticAction;
  if ((rawAction === "custom" || [undefined, "custom", "core.custom", "core.choice"].includes(action)) && HEADLESS_STRUCTURED_RESOLVERS.has(String(effect.resolver ?? ""))) action = "structured";
  if (effect.resolver === "attack.final.hitChoice") action = "hitChoice";
  if (REVERSAL_BONUS_RESOLVERS[effect.resolver]) action = "reversalBonus";
  if (TARGETED_COMBO_RESOLVERS.has(effect.resolver)) action = "structured";
  return action;
}

/** What an effect does, by its dispatch action and by its printed semantic effect ("combat.preventDamage" -> "preventDamage"). */
export const effectMeanings = (effect) => new Set([effectAction(effect), String(effect.effect ?? "").split(".").pop()]);
export const isExhaustCost = (effect) => effectAction(effect) === "exhaust" && effect.target === "source";
export const structuredParameterKinds = new Set([
  "choiceKind", "choiceOptions", "incomingZones", "discardCost", "nonHonorSceneChangedThisRound",
  "sourceAffectedCountThreshold", "scheduledTiming", "minimumDraw", "firstSwapThisGame", "discardedByEffect",
  "selfIsLowestXp", "xpBehindLeaderAtLeast", "minFocusValue", "drawIfNoMatch", "speedPenaltyEvent", "forcedDiscardEvent", "sceneChangeOccurred",
  "eventCardType", "nextMatchingEvent", "boughtCardThisTurn", "event", "grantFlowTo", "beltExam",
  "firstNovelPurchasedCardType", "requiresCondition", "attackSpeedBonus", "attackPowerBonus", "optional",
  "onPaidGainFocus", "readyTiming", "maxAttacksAfterSource", "duration", "optionalExhaust", "mustDifferFromFirstAttackZone",
  "matchingZonePowerBonus", "ifHitSinceLastTurn", "otherwise", "revealUntilType", "keepRevealedMatch",
  "sourceAttackMatchesArmedEffect", "firstAttackInChosenZone", "afterResolveFocus", "source", "firstDamageEventBefore",
  "gainFocusIfDamageAfterReduction", "focusAmount", "copySource", "copyPrintedEffect", "preventRecursiveLoop",
  "learnedComboTriggeredThisTurn", "firstMatchingAttack", "minimumDamage", "gainFocus", "redBeltOrHigherCycle",
  "hpAtOrBelowHalfMax", "nextComboLearn", "discardUpTo", "drawEqualDiscarded", "differentCardTypesPlayedThisTurn",
  "triggerOnFirstThresholdCrossing", "chosenZoneFirstAttackPower", "otherZonesRequired", "otherZonesBefore",
  "completionFocus", "equipmentSubtype", "equippedOnly", "attackBonusDelta", "sameRoundOnly", "reactionPlayedAgainstSelf",
  "attackHasTag", "attackUsesSourceEquipment", "attackZones", "firstHitWithSourceThisRound", "defenseOutsideTurn",
  "currentAttackIsNormal", "discardedPrintedFocusValue", "firstNegativeCombatModifierThisRound", "nextPlayOfChosenCardFocus", "equipmentRestriction",
  "firstMatchingEventBefore", "attackIsReversal", "nextQualifyingAttackOnly", "nextAttackHasTag", "draw", "discard",
  "locationEvent", "locationOperation", "minimumFinalValue", "maximumFinalValue", "fixedValue", "choiceOptions", "cardType", "zones", "window", "nextPurchase", "minimumCost", "minimumPrintedCost",
  "destroyCount", "drawCount", "discardCount", "focusGain", "hpLoss", "maximumLoss", "appliesNextRound",
  "xpSourceAny", "isKoXp", "kataGrantedFlowThisAttack", "firstKataFlowThisTurn", "cardTypeAny",
  "attackedThisTurn", "printedCostAtLeast", "isComboFinisher", "healingSourceAny", "usesSceneChosenCounterZone",
  "attackHit", "sameRoundAsSceneChoice", "reductionSourceAny", "firstConsumableThisTurn", "firstItemPurchaseThisAscend",
  "cardSubtypeOrTagAny", "comboIsLearned", "printedFocusAtLeast",
  "firstAcrossPlayersPerRound", "equipmentExhaustedEarlierThisRound", "firstEquipmentExhaustThisRound",
  "equippedCardTagAny", "firstMatchingPerSceneStay", "attackUsesEquipmentTagAny", "equipmentReadiedOutsideInitiate",
  "itemPlayedBeforeFirstAttack", "reveal", "includeDiscard",
]);

export function resolveMode(definition, requested = null) {
  const id = requested ?? definition.mode?.id;
  const declared = (definition.modes ?? []).find((mode) => mode.id === id);
  if (declared) return declared;
  if (id === definition.mode?.id) return { ...definition.mode, players: { min: 2, max: 2, default: definition.mode.players ?? 2 }, roster: { size: 1, active: 1 }, victory: { lastFighterStanding: true, blackBelt: Boolean(definition.mode.blackBeltVictory) }, tiebreakers: [] };
  throw new Error(`Unknown mode ${id}`);
}
