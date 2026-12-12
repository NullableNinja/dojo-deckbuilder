// The Second Printing effect-program interpreter (docs/second-printing-plan.md, Phase 3).
//
// A card's effectProgram (content/editions/second-printing/source/authoring-contract.json) is an array of operations:
//   { trigger, action, target?, amount?, status?, conditions?, limit?, options?, then?, else?, duration? }
// This module does two things with one vocabulary, so what the coverage report says runs is exactly what runs:
//   - inspectProgram(program): every piece it cannot execute faithfully, as short reasons ("handler x", "condition y").
//     An empty list means the whole program runs. One unsupported clause blocks the whole card; nothing is guessed.
//   - runTrigger / resume: executes the operations for one trigger against a host (the game), with conditions,
//     shared limits, costs before benefits, labelled choices, conditional then/else branches and card selections.
//
// The interpreter never reads a card's name or ID, never rolls dice and never touches game state itself: every
// change goes through the host. A choice the host cannot answer at once suspends the run as plain JSON (the
// remaining operations), and resume() continues it later, so a pending choice survives saves and replays.

export const PENDING = Object.freeze({ pending: true });

import { plainProgram } from "./effect-compositions.mjs";
import { ACTUAL_FILTER_FIELDS, actualFilterReasons, boundOperationReasons, comboChoiceReasons, comboProgramReasons, equipmentOwnerName, formulaParts, grantsAnyZone, isBlockedAttackSelect, isCardSelect, isDefenseCommit, isOpposingEquipmentReturn, isOpposingEquipmentSelect, isReplay, isReversalPlay, isSnapshot, isStatusSelect, isTargetSelect, learnedComboReasons, matchesActualFilter, printedSpecificZones, selfRiderOperation, snapshotKind, snapshotSource } from "../combos/combo-programs.mjs";
import { BOSS_PROCEDURES, hostCardMoveReasons } from "../bosses/boss-procedures.mjs";
import { BOSS_CONDITION_FIELDS, bossConditionReasons, isBossCondition } from "../bosses/boss-conditions.mjs";
import { fillsSlot, slotSelector, STRIKE_PROCEDURES } from "./strike-procedures.mjs";

const ZONES = ["High", "Mid", "Low"];
const FIGHTER_TARGETS = new Set(["self", "opponent"]);
/** "Each opposing active fighter": every opponent still in play (host.opponentIds), never a teammate or a bench. */
const ALL_OPPONENTS = "allOpponents";
const OP_KEYS = new Set(["trigger", "action", "target", "amount", "status", "conditions", "limit", "options", "then", "else", "duration", "id", "nativeEffect"]);
const OP_DURATIONS = new Set(["thisStrike", "thisAttack", "firstStrike", "currentStrike", "afterThisStrike", "nextAttackThisTurnFirstStrike", "boundPendingAttackFirstStrike", "afterCombat", "nextAttack", "thisRound"]);
/** Durations that belong to one action and target only (anything else under them is a different rule). */
const DURATION_SHAPES = {
  // "Your next Attack this turn gets +N on its first strike": a bonus that waits for the next Attack, gone at your Hide.
  nextAttackThisTurnFirstStrike: (op) => op.action === "modifyAttackPower" && (op.target ?? "self") === "self",
  // "The first strike of that Attack gets -N": a Reaction's change to the Attack it answers.
  boundPendingAttackFirstStrike: (op) => op.action === "modifyAttackPower" && op.target === "opponent",
  // "Your next Attack gets +N Power" / "the opponent's next Attack gets -N Power": held on that fighter until the next
  // Attack they make, whichever turn it comes in (the Card Forge's "power up your next Attack" and "weaken").
  nextAttack: (op) => op.action === "modifyAttackPower" && ["self", "opponent"].includes(op.target ?? "self") && !op.options,
  // "Gain +N Speed until the end of the round": a Speed change that ends with the round.
  thisRound: (op) => op.action === "modifySpeed" && (op.target ?? "self") === "self",
  // "Draw N after combat" / "refund that 1 Focus after combat": it waits for the strike to finish.
  afterCombat: (op) => op.action === "draw" || (op.action === "gainFocus" && op.amount > 0 && op.options?.refundOnly === true),
};
const TRIGGERS = new Set(["onPlay", "onHit", "onBlock", "afterResolve", "onEquip", "onInitiate", "onHide", "onAttackDeclared", "onDefenseDeclared", "passive", "activate"]);
const NATIVE = new Set(["core.destroy", "core.draw", "core.heal", "core.gainFocus", "combat.modifyAttackPower", "combat.modifyGuard", "combat.piercing", "combat.preventDamage", "core.discard"]);
// A nativeEffect option that names the operation's own First Printing effect is a label only (it changes nothing).
// loseHP is direct HP loss (no Armor, Guard or Barrier), which is what "deal N direct damage" prints as combat.dealDamage.
const NATIVE_OF = { destroySource: "core.destroy", draw: "core.draw", discard: "core.discard", heal: "core.heal", gainFocus: "core.gainFocus", modifyAttackPower: "combat.modifyAttackPower", modifyGuard: "combat.modifyGuard", piercing: "combat.piercing", loseHP: "combat.dealDamage" };
// An operation-level nativeEffect that names that operation's own effect (a label only): "equipment.exhaust" on an
// exhaust cost.
// "core.moveCard" also labels a bottom-deck, and "combat.dealDamage" direct HP loss (a Learned Combo prints both).
const NATIVE_LABEL = { "equipment.exhaust": ["exhaustSource"], "core.choice": ["choice"], "combat.chooseZone": ["chooseZone"], "core.moveCard": ["choice", "bottomDeck"], "combat.dealDamage": ["loseHP"] };
// A labelled choice may come wrapped: { options: [...labelled options], ...flags }. Only these flags are understood:
//   chooser "playerController"     the card's controller chooses (the default);
//   atomicPayment                  an option's costs are judged together when offered and paid in full (as always);
//   beforeNormalReversalDecision   the choice is answered before the Reversal window (the engine opens that window
//                                  only once every choice a Block created is answered);
//   noBadHabitFocus                a discard paid here never pays Bad Habit's Focus (only Bad Habit's own action does);
//   spendLimitOnlyOnPaidExchange   the enclosing limit is spent only when an option with a cost is taken;
//   notDefensePractice             not offered when the Defense is played as practice: a choice triggered by
//                                  declaring or blocking with a Defense only ever runs from a real defense;
//   window "declarationBeforePrintedFocus"  asked when the Defense is declared (its costs never involve Focus).
const DEFENSE_TRIGGERS = new Set(["onDefenseDeclared", "onBlock"]);
const CHOICE_WRAPPER_FLAGS = {
  chooser: (value) => value === "playerController",
  atomicPayment: (value) => value === true,
  beforeNormalReversalDecision: (value) => value === true,
  noBadHabitFocus: (value) => value === true,
  spendLimitOnlyOnPaidExchange: (value) => value === true,
  notDefensePractice: (value, op) => value === true && DEFENSE_TRIGGERS.has(op.trigger),
  window: (value, op) => value === "declarationBeforePrintedFocus" && op.trigger === "onDefenseDeclared",
  // "The target's controller may ...": the struck fighter's controller makes the choice and pays its costs.
  actingController: (value) => value === ACTING_TARGET_CONTROLLER,
  // "If they cannot pay, they take this option": an option without costs (an unpayable option is never offered).
  noCardAvailable: (value, op) => labelledOptions(op)?.some((option) => option.label === value && !(option.costs ?? []).length),
  // The optional cost is offered as one of the options, before its benefit (as every labelled choice is).
  optionalCostBeforeBenefit: (value) => value === true,
};
/** "The target's controller" as a card prints it: the controller of the fighter the effect's strike targeted. */
const ACTING_TARGET_CONTROLLER = "originalTargetController";
/** Scene choices (engine/effects/location-compositions.mjs) beyond counts and changes, each checked to its exact shape. */
const isZoneName = (zone) => ZONES.includes(zone);
const EQUIPMENT_TYPES = ["Weapon", "Gear", "Armor"];
const SCENE_CHOICES = {
  markEventAttack: (op) => !only(op.options, ["kind", "key"]).length && typeof op.options.key === "string",
  attackSequence: (op) => !only(op.options, ["kind", "key", "match", "mark"]).length && typeof op.options.key === "string" && typeof op.options.mark === "string" && Array.isArray(op.options.match) && op.options.match.length > 0 && op.options.match.every(isZoneName),
  sceneState: (op) => !only(op.options, ["kind", "key", "value"]).length && op.target === "source" && typeof op.options.key === "string" && (isZoneName(op.options.value) || (Array.isArray(op.options.value) && op.options.value.every(isZoneName)) || (Number.isInteger(op.options.value) && op.options.value >= 0)),
  // Wave 5 of the card unlocks: a scene counter spent as a payment, a zone each player keeps for this scene entry (shown
  // once everyone has chosen), zones collected toward an exit, a Defense offered back to its deck top, and a Market price paid
  // partly with a discarded card.
  spendSceneCounter: (op) => !only(op.options, ["kind", "key", "amount"]).length && op.target === "source" && typeof op.options.key === "string" && Number.isInteger(op.options.amount) && op.options.amount > 0,
  playerSceneZone: (op) => !only(op.options, ["kind", "key", "zones"]).length && (op.target ?? "self") === "self" && typeof op.options.key === "string" && Array.isArray(op.options.zones) && op.options.zones.length > 1 && op.options.zones.every(isZoneName),
  collectSceneZone: (op) => !only(op.options, ["kind", "key", "required"]).length && op.target === "source" && typeof op.options.key === "string" && Array.isArray(op.options.required) && op.options.required.length > 0 && op.options.required.every(isZoneName),
  replaceDefenseDiscard: (op) => !only(op.options, ["kind"]).length && (op.target ?? "self") === "self" && Array.isArray(op.then) && op.then.length > 0,
  afterEventConsumable: (op) => !only(op.options, ["kind"]).length && (op.target ?? "self") === "self" && Array.isArray(op.then) && op.then.length > 0,
  ignoreStrikeArmor: (op) => !only(op.options, ["kind"]).length && (op.target ?? "self") === "self",
  costedPurchaseDiscount: (op) => !only(op.options, ["kind", "amount", "floor", "bind", "discard"]).length && (op.target ?? "self") === "self" && Number.isInteger(op.options.amount) && op.options.amount > 0
    && Number.isInteger(op.options.floor) && op.options.floor >= 0 && typeof op.options.bind === "string" && typeof op.options.discard?.type === "string" && op.options.discard.amount === 1 && !only(op.options.discard, ["type", "amount"]).length,
  advanceSceneCycle: (op) => !only(op.options, ["kind", "key", "cycle"]).length && op.target === "source" && Array.isArray(op.options.cycle) && op.options.cycle.length > 1 && op.options.cycle.every(isZoneName),
  claimZoneMarker: (op) => !only(op.options, ["kind", "key"]).length && op.target === "source" && typeof op.options.key === "string",
  sceneSpeed: (op) => !only(op.options, ["kind", "amount"]).length && Number.isInteger(op.options.amount) && (op.target ?? "self") === "self",
  // Card unlocks wave 6: what follows waits for the enclosing action (a Combo's whole payoff included); the event Attack
  // keeps only its highest-DEF matching Armor (the coverage counted under a name); the zones a Location lets the event
  // Attack use (offered before its declaration); its printed Focus traded for Flow; the struck fighter's controller
  // answers; Tempo's Power for the event Attack; a Kata's effect skipped; a bet marked and settled; a Defense mark.
  afterEnclosingAction: (op) => !only(op.options, ["kind"]).length && (op.target ?? "self") === "self" && Array.isArray(op.then) && op.then.length > 0,
  keepHighestArmor: (op) => !only(op.options, ["kind", "coverage"]).length && (op.target ?? "self") === "self" && typeof op.options.coverage === "string",
  sceneAttackZones: (op) => !only(op.options, ["kind", "zones"]).length && (op.target ?? "self") === "self" && Array.isArray(op.options.zones) && op.options.zones.length > 1 && op.options.zones.every(isZoneName),
  replaceEventPrintedFocus: (op) => !only(op.options, ["kind"]).length && (op.target ?? "self") === "self",
  asEventTarget: (op) => !only(op.options, ["kind"]).length && (op.target ?? "self") === "self" && Array.isArray(op.then) && op.then.length > 0,
  tempoPowerChange: (op) => !only(op.options, ["kind", "amount"]).length && (op.target ?? "self") === "self" && Number.isInteger(op.options.amount) && op.options.amount > 0,
  skipEventKata: (op) => !only(op.options, ["kind"]).length && (op.target ?? "self") === "self",
  markHandBet: (op) => !only(op.options, ["kind", "type"]).length && (op.target ?? "self") === "self" && op.options.type === "Attack",
  settleHandBet: (op) => !only(op.options, ["kind"]).length && (op.target ?? "self") === "self",
  sceneDefenseMark: (op) => !only(op.options, ["kind", "guard"]).length && (op.target ?? "self") === "self" && Number.isInteger(op.options.guard) && op.options.guard > 0,
  purchaseDiscount: (op) => !only(op.options, ["kind", "amount", "floor", "type", "bind"]).length && Number.isInteger(op.options.amount) && op.options.amount > 0 && Number.isInteger(op.options.floor) && op.options.floor >= 0
    && (op.options.type === undefined || typeof op.options.type === "string") && (op.options.bind === undefined || typeof op.options.bind === "string") && (op.target ?? "self") === "self",
};
// Procedures the interpreter runs, each in exactly the shape the cards print (a fixed set of options, or a check of the
// whole operation). The Boss host's procedures are performed by the host; for them the interpreter runs nothing.
const PROCEDURES = {
  // "You cannot make a Reversal from this Block": the defender forgoes this Block's Reversal window only.
  forgoNormalReversalFromThisBlock: { automatic: true, descriptiveOnly: true, doesNotSpendUnusedAllowanceForLaterBlocks: true },
  ...BOSS_PROCEDURES,
  ...STRIKE_PROCEDURES,
};
/** The labelled options of a choice, plain or wrapped; null when the choice is some other kind. */
const labelledOptions = (op) => Array.isArray(op.options) ? op.options : Array.isArray(op.options?.options) ? op.options.options : null;

// ---------- Conditions ----------

const CONDITION_FIELDS = {
  ownTurn: ["value", "target", "operator"],
  hasStatus: ["status", "target", "value", "operator", "amount"],
  attackZone: ["value", "target", "operator"],
  attackTag: ["value", "operator"],
  attackHasTag: ["value", "operator"],
  attackHit: ["value", "target", "operator"],
  attackBlocked: ["value", "target", "operator"],
  firstAttack: ["value", "operator"],
  firstStrike: ["value", "operator"],
  phase: ["value", "operator"],
  actorIsPlayer: ["value", "operator"],
  conscious: ["target", "value", "operator"],
  defenderPlayedDefense: ["value", "operator"],
  missingHP: ["target", "value", "operator", "amount"],
  hasTempo: ["target", "value", "operator"],
  previousHadStatus: ["status", "target", "value", "operator", "snapshot"],

  tempoSpentThisRound: ["target", "value", "operator"],
  // Wave 5: facts about hands, HP, equipment and what was played or hit, in exactly the shapes the cards print.
  hasEquipment: ["target", "value", "operator"],
  // "You must have no Weapon equipped."
  noEquipment: ["target", "value"],
  freeHands: ["target", "value", "operator"],
  currentHPAtMostHalfMax: ["target", "compare"],
  handSizeAtDeclaration: ["value", "operator"],
  handCountExcludingSource: ["value", "operator"],
  statusStacksBelowCap: ["target", "status", "value"],
  attackPlayOrdinalThisYell: ["value", "operator"],
  actualAttackCardsPlayedThisTurn: ["value", "operator"],
  fighterHitSinceLastOwnHide: ["target"],
  activeFighterHitSinceLastOwnHide: ["target", "physicalFighter", "positiveActualStrikeHPLoss"],
  playedPunchKickKataThisYell: [],
  statusRemovedByThisSource: ["value", "operator"],
  targetBlockedEarlierAttackSinceOwnHide: [],
  equipmentConditionBeforeRepair: ["operator", "amount"],
  statusActuallyRemoved: ["target", "status", "value"],
  removedStackCount: ["value", "operator", "amount"],
  canNewlyApplyStatus: ["target", "status", "respectReapplicationLock"],
  snapshotContainsTypes: ["binding", "types"],
  handEmptyAtDeclaration: [],
  actualStrikeHpLoss: ["target", "operator", "amount", "value"],
  previousAttackOppositeHighLow: [],
  lastThreeAttackZonesDistinct: [],
  earlierOwnEffectRemovedNegativeStatusFromSameFighterThisTurn: ["exclude"],
  // Written by the compositions (engine/effects/effect-compositions.mjs), never printed directly.
  equipmentCount: ["target", "operator", "value"],
  handLacksType: ["value"],
  handHasType: ["value"],
  // "An Attack in your play area" (a resolved card of that type, never Equipment).
  playAreaHasType: ["value"],
  // "If that Attack Hit this fighter this Yell": the card a select bound, and the fighter this resolution targets.
  boundCardHitTargetThisYell: ["binding"],
  readyItemCount: ["operator", "value"],
  normalReversalAvailable: [],
  priorDistinctAttackZoneCount: ["operator", "value"],
  paidCardsIncludeJunk: ["value"],
  sourceStrikeHPDamage: ["operator", "value"],
  incomingAttackTargetsSelf: ["target", "value"],
  incomingStrikeWindow: ["value"],
  discardHasType: ["value", "otherThanSource"],
  // Wave 30: what a card paid earlier in this strike (by name), and Tempo spent on this strike.
  paidBoundCardCount: ["binding", "operator", "amount"],
  paidBoundCard: ["binding"],
  paidBoundItemUse: ["binding"],
  defenderSpentTempoOnThisStrike: [],
  tempoSpentOnSource: [],
  // Wave 31: Weapon ATK in the strike (the attacker's positive Weapon contributions).
  positiveWeaponContribution: ["target", "value"],
  strikeHasWeaponBonus: [],
  // "When your Defense card Blocks": this fighter's side of the strike ("attacker" or "defender").
  strikeRole: ["value"],
  // Locations: the scene event a Location's effect answers (LOCATION_EVENTS), and "that exact card is still in your
  // discard pile" (the event's card, written by engine/effects/location-compositions.mjs).
  locationEvent: ["value"],
  eventCardInDiscard: [],
  // Locations at strike time: the event's Attack (declared zone, Flow, marks), its target, the strike's Defense, and
  // what its player did earlier this turn. "Target" is the fighter the event's Attack targets.
  eventAttackMarked: ["value"],
  targetHasStatus: ["value"],
  targetHasStatusAtDeclaration: ["value"],
  targetZoneHasEquippedArmor: ["value"],
  activeHasArmorCoveringIncomingZone: ["value"],
  attackZoneEqualsSceneState: ["value"],
  // "A Flow Attack" here: the event's Attack had Flow as it was played (its printed Flow, or Flow given to it before its
  // declaration); a Location's own Flow does not count (decision 237). "Has" at declaration, "had" once it resolved.
  attackHasFlowAtPlay: ["value"],
  attackHadFlowAtPlay: ["value"],
  // The event strike is the first that actually Hit for its Attack card; the event's target is still conscious; the
  // event's defender (the block event's actor) has a status as the strike's result is known.
  firstActualHitOfThisAttack: ["value"],
  eventTargetStillConscious: ["value"],
  defenderHasStatusAtResult: ["value"],
  // The junkDestroyed event destroyed at least one card; the event's Attack is in the zone this player chose for the
  // scene (a per-player scene value).
  actualJunkDestroyed: ["value"],
  attackZoneEqualsBinding: ["value"],
  // The event's Attack paid a Location to ignore all matching Armor DEF on its strike, and how much DEF that ignored.
  paidArmorInspection: ["value"],
  ignoredArmorAtLeast: ["value"],
  // The event's Consumable use passed its legality check and its costs can be paid (heard before it is committed).
  consumableLegallyPreflighted: ["value"],
  // Card unlocks wave 6. The event Attack's first strike (Blocked: no actual HP loss; its actual HP loss), the event
  // Attack is a Learned Combo's own (its "finishing Attack"), the matching Armor counted under a name at its first
  // strike, the zone of the player's preceding Attack against that same fighter this Yell, the cards a draw actually
  // drew, the event card's actual type, a fighter that is not a Boss, a legal Tempo spend, a played Defense Blocking
  // here for the first time this scene, and the event card being its player's marked bet.
  firstStrikeBlocked: ["value"],
  firstStrikeHPLoss: ["value", "operator"],
  legalLearnedComboFinishingAttackAnnounced: ["value"],
  boundCoverageCount: ["value", "operator", "binding"],
  priorAttackExistsAgainstSameFighterThisYell: ["value"],
  declaredZoneDiffersFromPreviousAgainstSameFighter: ["value"],
  actualCardsDrawn: ["value", "operator"],
  cardType: ["value"],
  eventDefenderIsPlayerControlled: ["value"],
  targetIsPlayerControlled: ["value"],
  tempoSpendWasLegal: ["value"],
  firstActualBlockByPlayedDefenseCard: ["value"],
  eventCardIsOwnMarkedBet: ["value"],
  attackerFasterAtDeclaration: ["value"],
  // Speeds as the event's Attack was declared (recorded then): the actor slower than its target, the defender faster
  // than its attacker, and the two tied.
  actorSlowerThanTargetAtDeclaration: ["value"],
  defenderFasterAtDeclaration: ["value"],
  declarationSpeedsTied: ["value"],
  attackIsNormalReversal: ["value"],
  actorIsDefender: ["value"],
  defenseCardPlayedForStrike: ["value"],
  handSizeAfterDefenseCosts: ["value", "operator"],
  actualDrawEarlierThisYell: ["value"],
  playedKataEarlierThisYell: ["value"],
  playedKataEarlierThisTurn: ["value"],
  usedConsumableEarlierThisTurn: ["value"],
  equippedOrUsedConsumableEarlierThisTurn: ["value"],
  differentAttackCardBlockedAgainstSameFighterEarlierThisYell: ["value"],
  // Locations: the equip, exhaust, ready and purchase events (the event's card and what it changed), and this turn's
  // promotion. "Free Hands before/after" are the Hands the equip found free and left free.
  equippedType: ["value"],
  freeHandsBeforeEquip: ["value", "operator"],
  freeHandsAfterEquip: ["value", "operator"],
  equippedWeaponCount: ["value", "operator"],
  exhaustWasPaidCost: ["value"],
  changedExhaustedToReady: ["value"],
  outsideInitiate: ["value"],
  promotedThisTurn: ["value"],
  purchaseType: ["value"],
  purchaseUsedThisLocationDiscount: ["value"],
  consumableActuallyUsed: ["value"],
  // "A Gear in hand that can legally be equipped now, and N other cards to pay with."
  handHasLegalEquip: ["value", "otherCards"],
  returnedConsumableUsedByActor: ["value"],
  // The event's Attack took a rider named by the binding ("an Attack using this bonus"); its strike's actual HP loss.
  eventAttackUsedBinding: ["value"],
  eventStrikeUsedBinding: ["value"],
  actualStrikeHPLoss: ["value", "operator"],
  playedAnyAttackThisTurn: ["value"],
  // Learned Combos: the strike of the played Attack (1 is its first), and "after that whole Attack resolves".
  strikeOrdinal: ["value"],
  selectedActionFinished: ["value"],
  // Step 2 of the Boss plan: facts about a recorded fighter and the target of a strike, for any card. "Recorded" is the
  // fighter the effect's event names (the Attack's target, the attacker or defender of a strike the source heard).
  recordedTargetConscious: ["operator", "value"],
  recordedAttackerConscious: ["operator", "value"],
  recordedDefenderConscious: ["operator", "value"],
  targetPermanentEquipmentCount: ["operator", "value"],
  targetControllerHandSizeAtDeclaration: ["operator", "value"],
  targetTempoUsed: ["operator", "value"],
  targetControllerInitiateBegunThisRound: ["operator", "value"],
  // Equipment in one slot of the target ("Feet Armor", "Accessory"; engine/effects/strike-procedures.mjs slotSelector), and
  // "the target has no Feet Armor equipped" as a named instance of it; the Hands the target's Equipment occupies.
  targetEquipmentInSlot: ["slot", "operator", "value"],
  targetHasFeetArmor: ["operator", "value"],
  targetOccupiedHands: ["operator", "value"],
  // The Boss host's conditions (engine/bosses/boss-conditions.mjs), answered by the host.
  ...BOSS_CONDITION_FIELDS,
};
/**
 * The scene events the game reports to the current Location (SecondPrintingGame.locationEvent). A Location effect
 * answering any other event cannot run yet, so it keeps blocking its card under "condition locationEvent <event>".
 *   sceneReveal         the Location has just entered play (each player is then visited in turn)
 *   manualSceneAction   a player uses the Location's action during their own Yell (a legal action, "use-location")
 *   purchase            a player completed a Market purchase (the bought card is the event's card)
 *   junkDestroyed       Junk was destroyed (the event counts the cards)
 *   attack              an Attack is declared, before Reactions (its attacker's event; the target is bound)
 *   defense             a Defense card is played against a strike, after its costs and before its own effects
 *   strikeResult        the strike has resolved (its attacker's event: damage, Hit)
 *   block               the strike dealt no actual HP loss (its defender's event, Defense card or not)
 *   afterAttack         the whole Attack has resolved (its attacker's event)
 *   attackResolved      the combat has fully resolved: the Attack, and any Reversal it led to (decision 237: "after a
 *                       combat fully resolves" waits for that Reversal); the original attacker's event
 *   consumableUseCommit a legal Consumable use is about to be committed in its player's own Yell (the event's card);
 *                       the use waits for any question this asks, then resolves
 *   consumableResolve   a Consumable use has resolved (the event's card); also printed "consumableResolved"
 *   consumableReturned  a used Consumable has returned to the Supply (the event's card; the player who used it)
 *   purchasePrice       a Market purchase's price is being worked out (scenePurchaseDiscounts reads the discounts),
 *                       and again once that purchase is complete and paid (the discounts it used are spent then)
 *   equipmentEquip      a card was equipped (the event's card; the Hands free before and after the equip)
 *   equipmentExhaust    an equipped item was exhausted to pay a cost; heard once the action that paid it is over
 *   equipmentReadied    an exhausted equipped item was readied by an effect (the event's card)
 *   comboComplete       a Learned Combo's whole payoff has resolved (its Attack included); heard once it is over
 *   focusGeneration     an Attack card play's printed Focus is about to be gained (heard as it is declared, before
 *                       Reactions; never for a Reversal)
 *   coreFlowDraw        an Attack's Flow draw happened (the cards it actually drew)
 *   tempoSpent          an attacker spends Tempo on a strike (what Tempo gives it is worked out then)
 *   beforeKataEffect    a Kata is played in its player's own Yell, before its effect (the play waits for the answer)
 *   kataResolved        a Kata has fully resolved; heard once the action is over
 */
export const LOCATION_EVENTS = Object.freeze(["sceneReveal", "manualSceneAction", "purchase", "purchasePrice", "junkDestroyed", "attack", "defense", "strikeResult", "block", "afterAttack", "attackResolved", "consumableUseCommit", "consumableResolve", "consumableReturned", "equipmentEquip", "equipmentExhaust", "equipmentReadied", "comboComplete",
  "focusGeneration", "coreFlowDraw", "tempoSpent", "beforeKataEffect", "kataResolved"]);
/** One event printed under two names: "after a Consumable use resolves" (consumableResolve, consumableResolved). */
const LOCATION_EVENT_NAMES = { consumableResolved: "consumableResolve" };
const KNOWN_LOCATION_EVENTS = new Set([...LOCATION_EVENTS, ...Object.keys(LOCATION_EVENT_NAMES)]);
/** Fields a condition must carry exactly as printed (anything else is a different rule). */
const CONDITION_EXACT = {
  currentHPAtMostHalfMax: { compare: "2*currentHP<=maxHP" },
  activeFighterHitSinceLastOwnHide: { physicalFighter: true, positiveActualStrikeHPLoss: true },
};
const OPERATORS = new Set([undefined, "==", "eq", "!=", "neq", ">=", "gte", "<=", ">", "gt", "<"]);

function inspectCondition(condition, reasons) {
  const fields = CONDITION_FIELDS[condition?.kind];
  if (!fields) { reasons.push(`condition ${condition?.kind}`); return; }
  if (Object.keys(condition).some((field) => field !== "kind" && !fields.includes(field))) reasons.push(`condition ${condition.kind} (${Object.keys(condition).filter((field) => field !== "kind" && !fields.includes(field)).join(", ")})`);
  if (!OPERATORS.has(condition.operator)) reasons.push(`condition operator ${condition.operator}`);
  if (condition.target !== undefined && !FIGHTER_TARGETS.has(condition.target)) reasons.push(`condition target ${condition.target}`);
  for (const [field, value] of Object.entries(CONDITION_EXACT[condition.kind] ?? {})) if (condition[field] !== undefined && condition[field] !== value) reasons.push(`condition ${condition.kind} ${field} ${condition[field]}`);
  if (condition.kind === "hasEquipment" && !["Weapon", "Armor", "Gear"].includes(condition.value)) reasons.push(`condition hasEquipment ${condition.value}`);
  if (condition.kind === "noEquipment" && !["Weapon", "Armor", "Gear"].includes(condition.value)) reasons.push(`condition noEquipment ${condition.value}`);
  if (condition.kind === "strikeRole" && !["attacker", "defender"].includes(condition.value)) reasons.push(`condition strikeRole ${condition.value}`);
  if (isBossCondition(condition.kind)) reasons.push(...bossConditionReasons(condition));
  if (condition.kind === "locationEvent" && !KNOWN_LOCATION_EVENTS.has(condition.value)) reasons.push(`condition locationEvent ${condition.value}`);
  if (condition.kind === "targetEquipmentInSlot" && !slotSelector(condition.slot)) reasons.push(`condition targetEquipmentInSlot slot ${condition.slot}`);
  if (condition.kind === "earlierOwnEffectRemovedNegativeStatusFromSameFighterThisTurn" && JSON.stringify(condition.exclude) !== '["expiry","consumption","opponentEffect"]') reasons.push("condition earlierOwnEffectRemovedNegativeStatus exclude");
}

function compare(actual, condition, fallback = true) {
  const expected = condition.value ?? fallback;
  switch (condition.operator) {
    case "!=": case "neq": return actual !== expected;
    case ">=": case "gte": return actual >= expected;
    case "<=": return actual <= expected;
    case ">": case "gt": return actual > expected;
    case "<": return actual < expected;
    default: return actual === expected;
  }
}

// ---------- Play timing ----------

/** "Has this player attacked this turn?" read as a count: true needs at least one Attack, false needs none. */
const attackedAsCount = (condition) => ({ operator: condition.value === false ? "<" : ">=", value: 1 });

/**
 * Conditions on this turn's Attacks, each read as a comparison against the number of Attack cards its player has
 * played this turn: the counted kind as printed, and the yes/no kinds ("if you attacked this turn") as at least one.
 */
const ATTACK_COUNT_GATES = {
  actualAttackCardsPlayedThisTurn: (condition) => condition,
  playedAnyAttackThisTurn: attackedAsCount,
  attackedThisTurn: attackedAsCount,
  playedAttackThisTurn: attackedAsCount,
};

/** Fails at `attacksMade`, and some later count up to the printed value (plus one, for ">") would pass. */
function opensWithMoreAttacks(condition, attacksMade) {
  if (compare(attacksMade, condition)) return false;
  const lastCount = Math.max(attacksMade, Number(condition.value) || 0) + 1;
  for (let count = attacksMade + 1; count <= lastCount; count += 1) if (compare(count, condition)) return true;
  return false;
}

const opsWithin = (ops) => [].concat(ops ?? []).flatMap((op) => [op, ...opsWithin(op.then), ...opsWithin(op.else)]);

/**
 * True when a card's printed play pays off only after more of this turn's Attacks than `attacksMade`
 * ("if you have played 3 or more Attack cards this turn"). It reads the program alone, so a policy can hold
 * the card until its Attacks are made without knowing any card.
 */
export function playAwaitsMoreAttacks(printed, attacksMade) {
  const onPlay = (printed ?? []).filter((op) => op.trigger === "onPlay");
  const gates = opsWithin(onPlay).flatMap((op) => (op.conditions ?? []).filter((condition) => Object.hasOwn(ATTACK_COUNT_GATES, condition?.kind ?? "")));
  return gates.some((condition) => opensWithMoreAttacks(ATTACK_COUNT_GATES[condition.kind](condition), attacksMade));
}

/** True when every condition holds for this run. */
export function conditionsPass(run, conditions = []) {
  const { host, ctx } = run;
  return conditions.every((condition) => {
    // "The opponent" is the fighter this resolution chose as its target (a Learned Combo's select), else the opponent.
    const subject = condition.target === "opponent" ? targetId(run, "opponent") : run.actorId;
    switch (condition.kind) {
      case "ownTurn": return compare(host.isActive(subject), condition);
      // With an amount: "has at least N stacks" (the operator compares the stacks); without: whether it is held at all.
      case "hasStatus": return condition.amount !== undefined ? compare(host.statusStacks(subject, condition.status), { operator: condition.operator ?? ">=", value: condition.amount }) : compare(host.statusStacks(subject, condition.status) > 0, condition);
      case "attackZone": return compare(ctx.zone ?? null, condition, null);
      case "attackTag": case "attackHasTag": return compare(Boolean(ctx.attackCard?.tags?.includes(condition.value)), { ...condition, value: true });
      case "attackHit": return compare(ctx.damage > 0, condition);
      case "attackBlocked": return compare(ctx.blocked === true || (ctx.damage === 0 && Boolean(ctx.defenseCard)), condition);
      // "If this is your first Attack play this Yell": this Yell's Attacks, counting this one once it has resolved.
      case "firstAttack": {
        if (ctx.firstAttack !== undefined) return compare(Boolean(ctx.firstAttack), condition);
        const made = host.attackFacts(run.actorId).length;
        const resolved = ["afterResolve", "onHit", "onBlock"].includes(run.trigger);
        return compare(host.isActive(run.actorId) && made === (resolved ? 1 : 0), condition);
      }
      case "firstStrike": return compare(ctx.strike === undefined || ctx.strike === 1, condition);
      case "phase": return compare(host.phase(), condition, null);
      case "actorIsPlayer": return compare(!host.isBoss(run.actorId), condition);
      case "conscious": return compare(host.hp(subject) > 0, condition);
      case "defenderPlayedDefense": return compare(Boolean(ctx.defenseCard), condition);
      case "missingHP": return compare(host.maxHp(subject) - host.hp(subject), { operator: condition.operator ?? ">=", value: condition.value ?? condition.amount ?? 1 });
      case "hasTempo": return compare(host.hasTempo(subject), condition);
      // "If any was removed" / "if you had none before paying": the stacks recorded at that moment, else the current ones.
      // "If they already had X before this play": read before the card's own application (the ops run in printed order).
      case "previousHadStatus": if (condition.value === "beforeSourcePlay") return host.statusStacks(subject, condition.status) > 0; {
        // A snapshot lists only the statuses held then: one it does not list was held at 0.
        const snapshot = ["beforePayment", "beforeActivation"].includes(condition.snapshot) ? run.bindings?.beforePayment?.[subject] : undefined;
        const recorded = snapshot ? snapshot[statusNameOf(run, condition.status)] ?? snapshot[condition.status] ?? 0 : ["beforePayment", "beforeActivation"].includes(condition.snapshot) ? undefined : run.bindings?.removed?.[subject]?.[condition.status];
        return compare((recorded ?? host.statusStacks(subject, condition.status)) > 0, condition);
      }
      case "tempoSpentThisRound": return compare(host.tempoSpent(subject), condition);
      case "hasEquipment": return host.equipment(subject).some((card) => isType(card, condition.value));
      case "noEquipment": return !host.equipment(subject).some((card) => isType(card, condition.value));
      case "freeHands": return compare(host.freeHands(subject), condition);
      case "currentHPAtMostHalfMax": return 2 * host.hp(subject) <= host.maxHp(subject);
      // The hand as the Attack is declared: every card in it but the Attack itself.
      case "handSizeAtDeclaration": case "handCountExcludingSource": return compare(host.cards(run.actorId, "hand").filter((card) => card.instanceId !== run.sourceId).length, condition);
      case "statusStacksBelowCap": return host.statusStacks(subject, condition.status) < condition.value;
      // This Attack's place among this Yell's Attack plays (the Attacks already made, plus this one).
      case "attackPlayOrdinalThisYell": return compare(host.attacksThisTurn(run.actorId) + 1, condition);
      case "actualAttackCardsPlayedThisTurn": return compare(host.attacksThisTurn(run.actorId), condition);
      case "fighterHitSinceLastOwnHide": case "activeFighterHitSinceLastOwnHide": return host.hitSinceOwnHide(subject);
      // "If a token was removed": a removal earlier in this card's resolution took at least one stack.
      // "If this fighter Blocked one of your earlier Attacks since your last Hide".
      case "targetBlockedEarlierAttackSinceOwnHide": return run.host.blockedSinceOwnHide(run.actorId);
      // "If its condition was at most N before repair": the condition the repair found.
      case "equipmentConditionBeforeRepair": return run.bindings?.repairedFrom !== undefined && compare(run.bindings.repairedFrom, { operator: condition.operator, value: condition.amount });
      case "equipmentCount": return compare(host.equipment(subject).filter((card) => ["Weapon", "Armor", "Gear"].some((type) => isType(card, type))).length, condition);
      // A Reaction answering a strike: the strike targets this fighter, in the zone the window names.
      case "incomingAttackTargetsSelf": return compare(Boolean(ctx.incomingAttackTargetsSelf) && Boolean(ctx.attackCard), condition);
      case "incomingStrikeWindow": {
        const zones = { incomingStrike: ZONES, incomingLowStrikeReaction: ["Low"], incomingMidStrikeReaction: ["Mid"], incomingHighStrikeReaction: ["High"], incomingHighOrMidStrikeReaction: ["High", "Mid"], incomingWeaponEnhancedStrike: ZONES }[condition.value] ?? [];
        return Boolean(ctx.incomingAttackTargetsSelf) && Boolean(ctx.attackCard) && zones.includes(ctx.zone);
      }
      case "handHasType": return host.cards(run.actorId, "hand").some((card) => card.instanceId !== run.sourceId && (condition.value === null || isType(card, condition.value)));
      case "playAreaHasType": return host.cards(run.actorId, "played").some((card) => !host.equipment(run.actorId).includes(card) && isType(card, condition.value));
      case "boundCardHitTargetThisYell": return (run.bindings?.cards?.[condition.binding] ?? []).some((id) => host.hitTargetThisYell(run.actorId, id, targetId(run, "opponent")));
      case "priorDistinctAttackZoneCount": return compare(new Set(host.attackFacts(run.actorId).map((fact) => fact.zone)).size, condition);
      // "If this strike deals at least N actual HP damage" (the attacker's run, after the strike).
      case "sourceStrikeHPDamage": return ctx.role === "attacker" && compare(Number(ctx.damage) || 0, condition);
      case "paidCardsIncludeJunk": return (run.bindings?.paid?.[condition.value] ?? []).some((card) => isType(card, "Junk"));
      case "normalReversalAvailable": return host.reversalAvailable(run.actorId);
      case "readyItemCount": return compare(host.readyItems(run.actorId).length, condition);
      case "handLacksType": return !host.cards(run.actorId, "hand").some((card) => card.instanceId !== run.sourceId && isType(card, condition.value));
      case "discardHasType": return host.cards(run.actorId, "discard").some((card) => (!condition.otherThanSource || card.instanceId !== run.sourceId) && isType(card, condition.value));
      // "If a stack was removed": the count a removal bound under that name.
      case "statusActuallyRemoved": {
        if (condition.value !== undefined) return (run.bindings?.removedCounts?.[condition.value] ?? 0) > 0;
        // "If it was removed" (no binding): a removal earlier in this resolution took stacks of that status.
        const removed = run.bindings?.removed ?? {};
        const seats = condition.target ? [String(subject)] : Object.keys(removed);
        return seats.some((seat) => (removed[seat]?.[condition.status] ?? 0) > host.statusStacks(Number(seat), condition.status));
      }
      // "If you paid": cards or items a cost of this card remembered by name, in this resolution or earlier in the strike.
      case "paidBoundCardCount": return compare(paidUnder(run, condition.binding).length, { operator: condition.operator, value: condition.amount });
      case "paidBoundCard": case "paidBoundItemUse": return paidUnder(run, condition.binding).length > 0;
      case "defenderSpentTempoOnThisStrike": return host.defenderSpentTempoOnStrike(run);
      case "tempoSpentOnSource": return host.tempoSpentOnStrike(run);
      // "A strike targeting you with a positive Weapon ATK contribution": the attacker's Weapons that would add to it.
      case "positiveWeaponContribution": return compare(Boolean(ctx.attackCard) && host.positiveWeapons(opponentId(run), run.actorId).length > 0, condition);
      // "Against a strike with a Weapon ATK bonus": what the attacker's Weapons gave this strike.
      case "strikeHasWeaponBonus": return host.strikeWeaponBonus(run).length > 0;
      case "strikeRole": return ctx.role === condition.value;
      case "locationEvent": return ctx.locationEvent === (LOCATION_EVENT_NAMES[condition.value] ?? condition.value);
      case "eventCardInDiscard": { const id = ctx.eventCard?.instanceId ?? ctx.eventCardId; return Boolean(id) && host.cards(run.actorId, "discard").some((card) => card.instanceId === id); }
      case "strikeOrdinal": return compare(ctx.strike ?? 1, condition);
      case "eventAttackMarked": return host.eventAttackMarked(run, condition.value);
      // "Its target has X" (at declaration: the attack event is heard as the Attack is declared).
      case "targetHasStatus": case "targetHasStatusAtDeclaration": return host.statusStacks(eventTargetId(run), condition.value) > 0;
      case "targetZoneHasEquippedArmor": return compare(host.armorCovers(eventTargetId(run), ctx.zone ?? null), condition);
      case "activeHasArmorCoveringIncomingZone": return compare(host.armorCovers(run.actorId, ctx.zone ?? null), condition);
      case "attackZoneEqualsSceneState": return Boolean(ctx.zone) && ctx.zone === host.sceneState(condition.value);
      case "attackHasFlowAtPlay": case "attackHadFlowAtPlay": return compare(host.eventAttackFlowAtPlay(run), condition);
      case "firstActualHitOfThisAttack": return compare(Boolean(ctx.firstActualHit), condition);
      case "eventTargetStillConscious": return compare(host.hp(eventTargetId(run)) > 0, condition);
      case "defenderHasStatusAtResult": return ctx.role === "defender" && host.statusStacks(run.actorId, condition.value) > 0;
      case "actualJunkDestroyed": return compare((Number(ctx.junkCount) || 0) > 0, condition);
      case "attackZoneEqualsBinding": return Boolean(ctx.zone) && ctx.zone === host.playerSceneValue(run.actorId, condition.value);
      case "paidArmorInspection": return compare(host.strikeIgnoresAllArmor(run), condition);
      case "consumableLegallyPreflighted": return compare(Boolean(ctx.consumableLegal), condition);
      case "firstStrikeBlocked": return compare(ctx.damage !== undefined && firstStrikeLoss(ctx) === 0, condition);
      case "firstStrikeHPLoss": return compare(firstStrikeLoss(ctx), condition);
      case "legalLearnedComboFinishingAttackAnnounced": return compare(host.eventAttackIsCombo(run), condition);
      case "boundCoverageCount": return compare(host.strikeArmorCoverage(run, condition.binding), condition);
      case "priorAttackExistsAgainstSameFighterThisYell": return compare(host.previousZoneAgainstTarget(run) !== null, condition);
      case "declaredZoneDiffersFromPreviousAgainstSameFighter": { const previous = host.previousZoneAgainstTarget(run); return compare(previous !== null && Boolean(ctx.zone) && ctx.zone !== previous, condition); }
      case "actualCardsDrawn": return compare(Number(ctx.cardsDrawn) || 0, condition);
      case "cardType": { const card = ctx.attackCard ?? ctx.eventCard; return compare(Boolean(card) && isType(card, condition.value), { ...condition, value: true }); }
      case "eventDefenderIsPlayerControlled": case "targetIsPlayerControlled": return compare(!host.isBoss(eventTargetId(run)), condition);
      case "tempoSpendWasLegal": return compare(Boolean(ctx.tempoLegal), condition);
      case "firstActualBlockByPlayedDefenseCard": return compare(Boolean(ctx.defenseCard) && !host.blockedHereBefore(ctx.defenseCard.instanceId), condition);
      case "eventCardIsOwnMarkedBet": return compare(host.isMarkedBet(run, ctx.attackCard?.instanceId ?? ctx.attackCardId), condition);
      case "ignoredArmorAtLeast": return host.strikeIgnoredArmor(run) >= condition.value;
      case "attackerFasterAtDeclaration": return compare(host.speed(run.actorId) > host.speed(eventTargetId(run)), condition);
      case "actorSlowerThanTargetAtDeclaration": return compare(declaredSpeed(run, run.actorId) < declaredSpeed(run, eventTargetId(run)), condition);
      case "defenderFasterAtDeclaration": return compare(ctx.role === "defender" && declaredSpeed(run, run.actorId) > declaredSpeed(run, eventTargetId(run)), condition);
      case "declarationSpeedsTied": return compare(declaredSpeed(run, run.actorId) === declaredSpeed(run, eventTargetId(run)), condition);
      case "attackIsNormalReversal": return compare(Boolean(ctx.isReversal), condition);
      case "actorIsDefender": return compare(ctx.role === "defender", condition);
      case "defenseCardPlayedForStrike": return compare(Boolean(ctx.defenseCard ?? ctx.defenseCardId), condition);
      case "handSizeAfterDefenseCosts": return compare(host.cards(run.actorId, "hand").length, condition);
      case "actualDrawEarlierThisYell": return compare(host.turnFact(run.actorId, "drewInYell"), condition);
      case "playedKataEarlierThisYell": case "playedKataEarlierThisTurn": return compare(host.turnFact(run.actorId, "playedKata"), condition);
      case "usedConsumableEarlierThisTurn": return compare(host.turnFact(run.actorId, "usedConsumable"), condition);
      case "equippedOrUsedConsumableEarlierThisTurn": return compare(host.turnFact(run.actorId, "equipped") || host.turnFact(run.actorId, "usedConsumable"), condition);
      case "differentAttackCardBlockedAgainstSameFighterEarlierThisYell": return compare(host.blockedEarlierThisYell(run, eventTargetId(run)), condition);
      case "equippedType": return Boolean(ctx.eventCard) && isType(ctx.eventCard, condition.value);
      case "freeHandsBeforeEquip": return ctx.freeHandsBefore !== undefined && compare(ctx.freeHandsBefore, condition);
      case "freeHandsAfterEquip": return ctx.freeHandsAfter !== undefined && compare(ctx.freeHandsAfter, condition);
      case "equippedWeaponCount": return compare(host.equipment(subject).filter((card) => isType(card, "Weapon")).length, condition);
      case "exhaustWasPaidCost": return compare(Boolean(ctx.paidCost), condition);
      case "changedExhaustedToReady": return compare(Boolean(ctx.changedExhaustedToReady), condition);
      case "outsideInitiate": return compare(host.phase() !== "Initiate", condition);
      case "promotedThisTurn": return compare(host.promotedThisTurn(run.actorId), condition);
      case "purchaseType": return Boolean(ctx.eventCard) && isType(ctx.eventCard, condition.value);
      case "purchaseUsedThisLocationDiscount": return (ctx.sceneDiscounts ?? []).includes(condition.value);
      case "consumableActuallyUsed": return compare(Boolean(ctx.consumableUsed), condition);
      case "returnedConsumableUsedByActor": return compare(ctx.consumableUser === run.actorId, condition);
      case "eventAttackUsedBinding": case "eventStrikeUsedBinding": return host.attackUsedBinding(run, condition.value);
      case "actualStrikeHPLoss": return compare(Number(ctx.damage) || 0, condition);
      case "playedAnyAttackThisTurn": return compare(host.attacksThisTurn(run.actorId), ATTACK_COUNT_GATES.playedAnyAttackThisTurn(condition));
      case "handHasLegalEquip": {
        const hand = host.cards(run.actorId, "hand");
        return hand.length > (condition.otherCards ?? 0) && hand.some((card) => isType(card, condition.value) && host.canEquipFromHand(run.actorId, card.instanceId));
      }
      case "selectedActionFinished": return compare(Boolean(ctx.selectedActionFinished), condition);
      case "removedStackCount": return compare(run.bindings?.removedCounts?.[condition.value] ?? 0, { operator: condition.operator, value: condition.amount });
      // "Play only if X can be newly applied": none on the fighter now, and nothing (Laminate's lock) would refuse it.
      case "canNewlyApplyStatus": return host.statusStacks(subject, condition.status) === 0 && host.statusApplicable(subject, condition.status);
      // The hand as the Attack was declared (recorded by the game then), not as it is after the strike.
      // "If this strike deals exactly N HP damage to you": the defender's run, after the strike.
      // "If your immediately previous Attack play this Yell used the other of High and Low" (this one is not recorded yet).
      case "previousAttackOppositeHighLow": { const previous = host.attackFacts(run.actorId).at(-1)?.zone; return ["High", "Low"].includes(previous) && ["High", "Low"].includes(ctx.zone) && previous !== ctx.zone; }
      // "If this completes three consecutive Attack plays this Yell in three different zones" (after it resolves).
      case "lastThreeAttackZonesDistinct": { const last = host.attackFacts(run.actorId).slice(-3); return last.length === 3 && new Set(last.map((fact) => fact.zone)).size === 3; }
      // The threshold is printed as `amount` or as `value`.
      case "actualStrikeHpLoss": return run.ctx.role === "defender" && compare(Number(run.ctx.damage) || 0, { operator: condition.operator, value: condition.amount ?? condition.value });
      case "recordedTargetConscious": return compare(host.hp(targetId(run, "opponent")) > 0, condition);
      case "recordedAttackerConscious": return compare(host.hp(recordedFighterId(run, "recordedAttacker")) > 0, condition);
      case "recordedDefenderConscious": return compare(host.hp(recordedFighterId(run, "recordedDefender")) > 0, condition);
      // "Permanent Equipment cards equipped": every card in the target's equipment.
      case "targetPermanentEquipmentCount": return compare(host.equipment(targetId(run, "opponent")).length, condition);
      case "targetControllerHandSizeAtDeclaration": return compare(host.targetHandAtDeclaration(run), condition);
      case "targetTempoUsed": return compare(host.tempoSpent(targetId(run, "opponent")), condition);
      case "targetControllerInitiateBegunThisRound": return compare(host.turnBegunThisRound(targetId(run, "opponent")), condition);
      case "targetEquipmentInSlot": return compare(targetFillsSlot(run, condition.slot), condition);
      case "targetHasFeetArmor": return compare(targetFillsSlot(run, FEET_ARMOR), condition);
      case "targetOccupiedHands": return compare(host.occupiedHands(targetId(run, "opponent")), condition);
      case "handEmptyAtDeclaration": return host.handAtDeclaration(run.actorId) === 0;
      // "If you removed a negative status from your fighter earlier this turn" (by your own effects).
      case "earlierOwnEffectRemovedNegativeStatusFromSameFighterThisTurn": return host.cleansedThisTurn(run.actorId);
      case "snapshotContainsTypes": return (condition.types ?? []).every((type) => (run.bindings?.snapshots?.[condition.binding] ?? []).some((card) => isType(card, type)));
      case "statusRemovedByThisSource": return compare(Object.values(run.bindings?.removed ?? {}).some((byStatus) => Object.values(byStatus).some((stacks) => stacks > 0)), condition);
      case "playedPunchKickKataThisYell": {
        const earlier = host.playedThisTurn(run.actorId, run.sourceId);
        return ["Punch", "Kick"].every((tag) => earlier.some((card) => card.tags?.includes(tag))) && earlier.some((card) => isType(card, "Kata"));
      }
      default:
        // A Boss condition is a fact of the Boss seat: a host that seats no Boss has none, so it never holds there.
        if (isBossCondition(condition.kind)) return host.bossFact ? compare(host.bossFact(run, condition.kind, condition), condition) : false;
        throw new Error(`Unsupported condition ${condition.kind}`);
    }
  });
}

const FEET_ARMOR = "Feet Armor";
/** Whether the target has Equipment in that slot (ready or exhausted: exhausted Equipment is still equipped). */
const targetFillsSlot = (run, slot) => run.host.equipment(targetId(run, "opponent")).some((card) => fillsSlot(card, slotSelector(slot)));

/** What a cost remembered under this name: this run's bindings, else what the host kept for this card's strike. */
const paidUnder = (run, name) => run.bindings?.paid?.[name] ?? run.host.paidThisStrike?.(run, name) ?? [];

/** A fighter's Speed as the event's Attack was declared (the host's record of it), else now. */
const declaredSpeed = (run, id) => run.host.speedAtDeclaration?.(run, id) ?? run.host.speed(id);

/** The fighter the event's Attack targets (bound by the game for a scene event), else the opponent. */
const eventTargetId = (run) => run.bindings?.fighters?.target ?? opponentId(run);
/** The actual HP loss of the event Attack's first strike (its only strike, for most Attacks). */
const firstStrikeLoss = (ctx) => Number(ctx.firstStrikeDamage ?? ctx.damage) || 0;

// ---------- Limits ----------

const SHARED_BY_PLAYER_AND_CATALOG = new Set(["player+catalog", "playerCatalog", "playerAndCatalog", "player+catalogId", "player+sourceCatalogId"]);
/** "Once per round across all Reimburse sources": one use per player, shared by every card carrying the keyword. */
const SHARED_BY_PLAYER_AND_KEYWORD = "player+keyword";
/**
 * Limits shared by a card and a fighter other than its actor: "once per player per round" on a Boss Rule is counted for
 * the player of the event it hears (the event's player, or the defending player of a strike). The Boss's own limit
 * ("once per round") is its actor's, like any card's. The host names the event's fighters in ctx.eventSeats.
 */
const SHARED_BY_EVENT_SEAT = { "eventPlayer+catalogId": "eventPlayer", "eventDefendingPlayer+catalogId": "eventDefender" };
const SHARED_BY_BOSS_AND_CATALOG = "boss+catalogId";

/** A keyword as limits share it: "Reimburse" and "reimburse" are one keyword, so one limit. */
const keywordKey = (keyword) => keyword.trim().toLowerCase();

/**
 * A limit as { period: "action" | "turn" | "round", max, ability, keyword? }, or a reason string when it is not
 * supported. A limit with a keyword is shared by every card of that player carrying the keyword.
 */
export function normalizeLimit(limit) {
  if (!limit) return null;
  const max = limit.count ?? limit.max ?? 1;
  if (!Number.isInteger(max) || max < 1) return `limit count ${max}`;
  if (limit.scope === "sourceAction") return { period: "action", max, ability: "" };
  // "Once in this action" (a Learned Combo's rider on the Attack it plays).
  if (limit.per === "action" && limit.scope === undefined && limit.sharedBy === undefined) return { period: "action", max, ability: "" };
  const period = limit.period ?? limit.per ?? (["turn", "round"].includes(limit.scope) ? limit.scope : null);
  if (!["turn", "round"].includes(period)) return `limit period ${period ?? limit.scope}`;
  const shared = limit.sharedBy ?? (["turn", "round"].includes(limit.scope) ? null : limit.scope);
  if (shared === SHARED_BY_PLAYER_AND_KEYWORD) return typeof limit.keyword === "string" && limit.keyword.trim() ? { period, max, ability: "", keyword: keywordKey(limit.keyword) } : "limit keyword";
  if (SHARED_BY_EVENT_SEAT[shared]) return { period, max, ability: limit.ability ?? "", seat: SHARED_BY_EVENT_SEAT[shared] };
  if (!SHARED_BY_PLAYER_AND_CATALOG.has(shared) && shared !== SHARED_BY_BOSS_AND_CATALOG) return `limit shared by ${shared}`;
  return { period, max, ability: limit.ability ?? "" };
}

/** Every keyword a player+keyword limit names anywhere in a printed program (nested operations included). */
function limitKeywords(node, found = new Set()) {
  if (Array.isArray(node)) { for (const entry of node) limitKeywords(entry, found); return found; }
  if (!node || typeof node !== "object") return found;
  const limit = node.limit ? normalizeLimit(node.limit) : null;
  if (limit?.keyword) found.add(limit.keyword);
  for (const value of Object.values(node)) limitKeywords(value, found);
  return found;
}

/**
 * The keywords a limit may be shared by (the authoring vocabulary's `keywords` in scripts/card-authoring/standard.mjs).
 * A card's tags mix keywords with type tags ("Weapon", "Focus"), so a tag alone is not enough: a limit naming a type
 * tag would quietly share one limit across every card of that type.
 */
export const LIMIT_KEYWORDS = Object.freeze(["reimburse"]);
const REGISTERED_LIMIT_KEYWORDS = new Set(LIMIT_KEYWORDS);

/**
 * A keyword limit names a registered keyword its card carries: a limit naming any other word (a typo, a type tag)
 * would quietly open a separate or a far wider limit, so it is a reason the card cannot run. `tags` are the card's
 * printed tags, where its keywords are printed.
 */
function unsupportedLimitKeywords(printed, tags = []) {
  const carried = new Set(tags.filter((tag) => typeof tag === "string").map(keywordKey));
  return [...limitKeywords(printed)].flatMap((keyword) => [
    ...(REGISTERED_LIMIT_KEYWORDS.has(keyword) ? [] : [`limit keyword ${keyword} is not a registered keyword`]),
    ...(carried.has(keyword) ? [] : [`limit keyword ${keyword} not printed on the card`]),
  ]);
}

function limitKey(run, op, limit) {
  const window = limit.period === "action" ? `action:${run.actionKey}` : `${limit.period}:${run.host.periodKey(limit.period)}`;
  const sharedBy = limit.keyword ? `keyword:${limit.keyword}` : run.catalogId;
  const owner = limit.seat ? `${limit.seat}:${run.ctx.eventSeats?.[limit.seat] ?? run.actorId}` : run.actorId;
  return `${owner}|${sharedBy}|${limit.ability}|${window}|${limit.period === "action" ? opIndexKey(op) : ""}`;
}
// "Once per action" belongs to each printed effect: two effects with the same trigger and action (a first stack, and a
// second stack under a condition) each get their own use, so the key is the whole printed record.
const opKeys = new WeakMap();
const opIndexKey = (op) => { if (op.id) return op.id; if (!opKeys.has(op)) opKeys.set(op, JSON.stringify(op)); return opKeys.get(op); };
/**
 * "Once per whole Attack": an effect a strike triggers happens at most once for each Attack (its strikes share it),
 * counted per source and printed effect. True when it may happen now (and counts it).
 */
function wholeAttackOnce(run, op) {
  const attackId = run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId;
  if (!op.options?.oncePerWholeAttack || !attackId) return true;
  // An Attack resolves within one action, so the action and the Attack card together name this play of it.
  const key = `wholeAttack|${run.actionKey}|${run.sourceId}|${attackId}|${opIndexKey(op)}`;
  if (run.host.limitUses(key) > 0) return false;
  run.host.useLimit(key);
  return true;
}
const limitOpen = (run, op) => { const limit = normalizeLimit(op.limit); return !limit || run.host.limitUses(limitKey(run, op, limit)) < limit.max; };
const spendLimit = (run, op) => { const limit = normalizeLimit(op.limit); if (limit) run.host.useLimit(limitKey(run, op, limit)); };

// ---------- Windows and eligibility (optional costed uses) ----------
// A window says when an optional use may be offered; an eligibility is the printed extra requirement. Each is a
// predicate over the run: the host's facts and the event context (role: "attacker" or "defender" during a strike).

const attacking = (run) => run.ctx.role === "attacker";
const defending = (run) => run.ctx.role === "defender";
const hit = (run) => attacking(run) && run.ctx.damage > 0;
const ownAttackBlocked = (run) => attacking(run) && run.ctx.damage === 0 && Boolean(run.ctx.defenseCard);
const ownYell = (run) => run.host.isActive(run.actorId) && run.host.phase() === "Yell";
/** A strike declared against this fighter, in one of these zones (its Reaction Window). */
const incomingStrike = (run, zones) => Boolean(run.ctx.incomingAttackTargetsSelf) && Boolean(run.ctx.attackCard) && zones.includes(run.ctx.zone);
const resolvedOwn = (run, test) => ownYell(run) && !run.ctx.role && Boolean(run.ctx.resolvedCard) && test(run.ctx.resolvedCard);
const attackResolved = (run, test) => ownYell(run) && attacking(run) && Boolean(run.ctx.resolvedCard) && test(run.ctx.resolvedCard);

const WINDOWS = {
  ownYell: (run) => ownYell(run),
  ownInitiate: (run) => run.host.isActive(run.actorId) && run.host.phase() === "Initiate",
  onHit: (run) => hit(run),
  onBlock: (run) => (defending(run) && run.ctx.damage === 0 && Boolean(run.ctx.defenseCard)) || ownAttackBlocked(run),
  ownYellAfterOwnAttackBlocked: (run) => ownYell(run) && ownAttackBlocked(run),
  ownYellAfterOwnKata: (run) => resolvedOwn(run, (card) => isType(card, "Kata")), // starter Katas included
  ownYellAfterOwnConsumableUsed: (run) => resolvedOwn(run, (card) => card.subtype === "Consumable"),
  ownYellAfterOwnPunch: (run) => attackResolved(run, (card) => card.tags?.includes("Punch")),
  ownYellAfterOwnAttack: (run) => attackResolved(run, () => true),
  afterBoundIncomingLowStrike: (run) => defending(run) && run.ctx.damage > 0 && run.ctx.zone === "Low",
  ownInitiateAfterEquip: (run) => run.host.isActive(run.actorId) && run.host.phase() === "Initiate",
  // "In an incoming (High / Mid / High or Mid) strike's Reaction Window": a strike declared against this fighter.
  incomingStrikeReaction: (run) => incomingStrike(run, ZONES),
  incomingHighStrikeReaction: (run) => incomingStrike(run, ["High"]),
  incomingMidStrikeReaction: (run) => incomingStrike(run, ["Mid"]),
  incomingHighOrMidStrikeReaction: (run) => incomingStrike(run, ["High", "Mid"]),
  // "When declaring your Attack": asked as it is declared (before Reactions); the use itself lands with the strike.
  ownYellDeclarationBeforeReactions: (run) => ownYell(run) && attacking(run) && Boolean(run.ctx.attackCard) && !run.ctx.isReversal,
};
const zoneHit = (zone) => (run) => hit(run) && run.ctx.zone === zone;
const ELIGIBILITY = {
  ownAttackHit: hit,
  ownHighAttackHit: zoneHit("High"),
  ownMidAttackHit: zoneHit("Mid"),
  ownLowAttackHit: zoneHit("Low"),
  ownPunchAttackHit: (run) => hit(run) && Boolean(run.ctx.attackCard?.tags?.includes("Punch")),
  ownAttackBlocked,
  ownMidAttackBlocked: (run) => ownAttackBlocked(run) && run.ctx.zone === "Mid",
  playedDefenseBlocked: (run) => defending(run) && run.ctx.damage === 0 && Boolean(run.ctx.defenseCard),
  handHasCard: (run) => run.host.cards(run.actorId, "hand").length > 0,
  selfHPAtLeast2AndHandHasCard: (run) => run.host.hp(run.actorId) >= 2 && run.host.cards(run.actorId, "hand").length > 0,
  sourceFighterConscious: (run) => run.host.hp(run.actorId) > 0,
  opponentHasPaperCut: (run) => run.host.statusStacks(opponentId(run), "Paper Cut") > 0,
  selfHasStapledOrPaperCut: (run) => run.host.statusStacks(run.actorId, "Stapled") > 0 || run.host.statusStacks(run.actorId, "Paper Cut") > 0,
  noOwnAttackCardPlayedThisYell: (run) => !run.host.attackedThisTurn(run.actorId),
  // Wave 9: this Yell's Attack plays (the one resolving is already recorded), other Hands, Laminate's lock, blocks this round.
  exactlySecondOwnAttackDifferentZoneFromFirst: (run) => { const attacks = run.host.attackFacts(run.actorId); return attacking(run) && attacks.length === 2 && attacks[1].zone !== attacks[0].zone; },
  ownSecondActualAttackCardThisYellHit: (run) => hit(run) && run.host.attackFacts(run.actorId).length === 2,
  ownActualAttackPlaysCoverAllThreeZonesThisYell: (run) => { const zones = new Set(run.host.attackFacts(run.actorId).map((fact) => fact.zone)); return ZONES.every((zone) => zones.has(zone)); },
  ownAttackHitOtherHandDifferentWeaponAndLaminateApplicationLegal: (run) => {
    const source = run.host.findCard(run.actorId, run.sourceId);
    const other = run.host.equipment(run.actorId).some((card) => card.instanceId !== run.sourceId && isType(card, "Weapon") && card.catalogId !== source?.catalogId);
    return hit(run) && other && run.host.statusApplicable(opponentId(run), "Laminate");
  },
  playedDefenseBlockedAndAttackerLaminateApplicationLegal: (run) => defending(run) && run.ctx.damage === 0 && Boolean(run.ctx.defenseCard) && run.host.statusApplicable(opponentId(run), "Laminate"),
  firstOwnActualAttackCardThisYell: (run) => run.host.attackFacts(run.actorId).length === 0,
  ownPriorActualAttackCardThisYell: (run) => run.host.attackFacts(run.actorId).length > 0,
  ownLowAttackDeclared: (run) => run.ctx.zone === "Low",
  // "Your fighter is the current target" (the strike in whose Reaction Window this is used).
  attackerHasPositiveWeaponATK: (run) => Boolean(run.ctx.attackCard) && run.host.positiveWeapons(opponentId(run), run.actorId).length > 0,
  // "After your Defense card Blocks" and that Defense is still in your play area or discard pile.
  playedDefenseBlockedAndEventDefenseMovable: (run) => defending(run) && run.ctx.damage === 0 && Boolean(run.ctx.defenseCard) && ["played", "discard"].some((zone) => run.host.cards(run.actorId, zone).some((card) => card.instanceId === run.ctx.defenseCard.instanceId)),
  sourceFighterIsCurrentTarget: (run) => Boolean(run.ctx.incomingAttackTargetsSelf) && Boolean(run.ctx.attackCard),
  currentTargetHasRushOrder: (run) => run.host.statusStacks(opponentId(run), "Rush Order") > 0,
  currentFighterBlockedIncomingMidStrikeThisRound: (run) => run.host.blocksThisRound(run.actorId).some((fact) => fact.incomingZone === "Mid"),
};

/** Gear events (optionalGearUse) as windows. */
const GEAR_EVENTS = {
  ownYell: WINDOWS.ownYell,
  afterPlayedDefenseBlocksStrike: (run) => defending(run) && run.ctx.damage === 0 && Boolean(run.ctx.defenseCard),
  afterOwnAttackStrikeActualHPLoss: (run) => hit(run),
  ownHideBeforeCleanup: (run) => run.host.isActive(run.actorId) && run.host.phase() === "Hide",
};

/** May this optional use be offered now? */
function optionalUseOpen(run, op) {
  const options = op.options ?? {};
  if (options.kind === "optionalGearUse") return Boolean(GEAR_EVENTS[options.event]?.(run));
  return Boolean(WINDOWS[options.window]?.(run)) && (options.eligibility === undefined || Boolean(ELIGIBILITY[options.eligibility]?.(run)));
}

// ---------- Inspection ----------

const only = (options, allowed) => Object.keys(options ?? {}).filter((field) => !allowed.includes(field));
// Options that restate the authoring contract's own status rules (caps, ticks, expiry, what each status does). The
// status service implements the contract, so a restatement adds nothing to run; a different rule would be a
// different field and blocks the card.
const DESCRIPTIVE_STATUS_OPTIONS = ["obeyContractLifecycle", "statusDefinition", "definition", "contract", "cap", "expiry", "expires", "effect",
  "speed", "futureInitiateDraws", "refreshSpentDraw", "removeCancelsUnusedDraw", "restoreTempo", "reorderInitiative", "characterDEF", "minimumCharacterDEF",
  "honor", "damage", "healingPenalty", "futureHonorTicks", "onApply", "refresh", "nextAttack", "respectReapplicationLock", "tear", "consume", "guardPenalty",
  "escape", "affectsBonusFocus", "cancelPlay", "printedOwnTurnGainOnly", "actualAttackCardPlayOnly", "grantsZonePermission", "honorTicks",
  "refreshSharedTickCounter", "removesLaminateWithoutTear", "targetFighter"];
// function: the card's function ("discard 1 Attack"), read like a type (starter Attacks included).
const CARD_FILTER_FIELDS = ["type", "typeIn", "numericPrintedFocus", "printedGuard", "function", ...ACTUAL_FILTER_FIELDS];
/** Fighter selectors and the side each one names ("either": the op's own target). */
const FIGHTER_SELECTORS = { recordedTarget: "opponent", recordedAttacker: "opponent", recordedDefender: "opponent", chosenActive: "either", boundWearerOrPlayingFighter: "self", chosenLivingActiveOpponent: "opponent" };
/** "Which fighter of that side" on an operation: the selector names the operation's own side. */
const selectorReasons = (op, action) => {
  const selector = op.options?.targetFighter;
  return selector === undefined || FIGHTER_SELECTORS[selector] === (op.target ?? "self") || FIGHTER_SELECTORS[selector] === "either" ? [] : [`${action} targetFighter ${selector}`];
};
/** "Once per whole Attack" on an effect a strike triggers: true only (the host keys it by the source and that Attack). */
const wholeAttackReasons = (op, action) => op.options?.oncePerWholeAttack === undefined || op.options.oncePerWholeAttack === true ? [] : [`${action} oncePerWholeAttack`];
/** Actions a card can forbid for a while (restrictActions), when they expire and what lifts them early. */
const RESTRICTABLE = new Set(["playAttack", "playKata", "normalReversal"]);
const RESTRICTION_EXPIRY = new Set(["thisTurnEnd", "nextOwnInitiate", "thisRound"]);
const RESTRICTION_RELEASE = new Set(["ownActualHighAttackPlayedAfterRegistration"]);
/** Where a selection from hand can send cards. */
const SELECT_DESTINATIONS = new Set(["Destroyed", "deckTop", "deckBottom", "discard"]);
/** Finite effects a card can register for later (registerFiniteEffect), by the event that fires them. */
const FINITE_EVENTS = new Set(["afterNormalHideDraw", "afterOwnAttackResolves", "nextOwnInitiate"]);
/** The one condition an "after your Attack resolves" effect prints: the previous Attack this Yell, same fighter, other zone. */
const PREVIOUS_ATTACK_OTHER_ZONE = JSON.stringify([{ kind: "previousAttackSameFighterDifferentZone", scope: "thisYell", includeEarlierPlays: true }]);
/** Things a play may require to have happened earlier this Yell (requiredPlayConditions). */
const PLAY_CONDITIONS = new Set(["completedActualAttackThisYell", "completedConsumableUseThisYell"]);
const COST_FAILURES = new Set(["skipBranch", "rejectWithoutMutation"]);
/** Card-moving resolvers the cards print on an inspect operation, each checked to its exact shape. */
const CARD_RESOLVERS = {
  // Move one card: from hand (set aside until after this turn's Hide draw, or onto the deck), from a discard pile,
  // or the source card itself, onto the top of that pile's owner's deck.
  selectAndMove: (op, reasons) => {
    const options = op.options;
    if (only(options, ["resolver", "from", "to", "filter", "optional"]).length) reasons.push(`selectAndMove option ${only(options, ["resolver", "from", "to", "filter", "optional"]).join(", ")}`);
    if (!["hand", "discard", "source", "play"].includes(options.from)) reasons.push(`selectAndMove from ${options.from}`);
    if (!["deckTop", "deckBottom", "sourceEscrow"].includes(options.to)) reasons.push(`selectAndMove to ${options.to}`);
    // From your play area: a resolved card of a type (never permanent Equipment, which also sits there).
    if (options.from === "play" && (!options.filter?.type || ["Weapon", "Armor", "Gear"].includes(options.filter.type) || (op.target ?? "self") !== "self")) reasons.push("selectAndMove from play shape");
    if (options.to === "sourceEscrow" && options.from !== "hand") reasons.push("selectAndMove escrow from a pile");
    if (only(options.filter, ["type", "other", "source"]).length) reasons.push(`selectAndMove filter ${only(options.filter, ["type", "other", "source"]).join(", ")}`);
    if (op.amount !== 1) reasons.push("selectAndMove amount");
    if (!FIGHTER_TARGETS.has(op.target ?? "self") || (op.target === "opponent" && options.from !== "discard")) reasons.push(`selectAndMove target ${op.target}`);
  },
  // Reveal cards from hand and keep them there, reserved (they cannot pay another cost) until this combat ends.
  revealAndReserveHandCard: (op, reasons) => {
    const options = op.options;
    if (only(options, ["resolver", "filter", "exactTypes", "distinctInstances", "exactCount", "release"]).length) reasons.push(`revealAndReserveHandCard option ${only(options, ["resolver", "filter", "exactTypes", "distinctInstances", "exactCount", "release"]).join(", ")}`);
    if (options.release !== "combatEnd") reasons.push(`revealAndReserveHandCard release ${options.release}`);
    if (only(options.filter, ["type"]).length) reasons.push("revealAndReserveHandCard filter");
    if (options.exactTypes && options.exactTypes.length !== op.amount) reasons.push("revealAndReserveHandCard types");
    if (options.exactCount !== undefined && options.exactCount !== op.amount) reasons.push("revealAndReserveHandCard count");
    if ((op.target ?? "self") !== "self" || !Number.isInteger(op.amount) || op.amount < 1) reasons.push("revealAndReserveHandCard shape");
  },
};
const isCardResolver = (op) => op.action === "inspect" && Boolean(CARD_RESOLVERS[op.options?.resolver]);

/** "Spend N Focus" printed as a negative gain: a payment from Focus already held (never from a later printed gain). */
const isFocusPayment = (op) => (op.options?.requireAvailable === true && op.options?.isPayment === true) || (op.options?.reason === "cost" && op.options?.requireExisting === true);

/** Allowed option fields per action; a function returns extra reasons for values it cannot run. */
const ACTION_RULES = {
  applyStatus: (op, reasons) => {
    const extra = only(op.options, ["zone", "recordedZone", "optional", "requireLegalApplicationAtPreflight", ...DESCRIPTIVE_STATUS_OPTIONS]);
    if (extra.length) reasons.push(`applyStatus option ${extra.join(", ")}`);
    if (op.options?.optional !== undefined && op.options.optional !== true) reasons.push("applyStatus optional");
    if (!Number.isInteger(op.amount) || op.amount < 1) reasons.push("applyStatus amount");
    if (!FIGHTER_TARGETS.has(op.target ?? "self")) reasons.push(`applyStatus target ${op.target}`);
    // recordedZone: a zone, the strike's zone ("eventStrikeZone"), or the name of a zone bound earlier by chooseZone.
    if (op.status === "Stapled" && !ZONES.includes(op.options?.zone) && typeof op.options?.recordedZone !== "string") reasons.push("applyStatus Stapled without a printed zone");
    // Which fighter of that side: in every mode today one fighter per side is on the mat, so each selector names it.
    const selector = op.options?.targetFighter;
    if (selector !== undefined && FIGHTER_SELECTORS[selector] !== (op.target ?? "self") && FIGHTER_SELECTORS[selector] !== "either") reasons.push(`applyStatus targetFighter ${selector}`);
    if (op.options?.cancelPlay === true || op.options?.restoreTempo === true || op.options?.reorderInitiative === true || op.options?.refreshSpentDraw === true) reasons.push("applyStatus rule beyond the contract");
  },
  removeStatus: (op, reasons) => {
    // preserveRemainingCounter: the stacks left keep their timer (the ledger never resets it on a removal).
    // recordActualRemoved: the stacks actually removed are recorded (the interpreter always records them).
    const extra = only(op.options, ["requireExact", "explicitRemovalNoTearBonus", "noTearBonus", "explicitRemoval", "noTearDamage", "upTo", "cancelPendingDraw", "preserveRemainingCounter", "cost", "bindRemovedCount", "bindActualRemoved", "recordActualRemoved", "targetFighter", "oncePerWholeAttack"]);
    if (extra.length) reasons.push(`removeStatus option ${extra.join(", ")}`);
    reasons.push(...selectorReasons(op, "removeStatus"), ...wholeAttackReasons(op, "removeStatus"));
    if (op.options?.recordActualRemoved !== undefined && op.options.recordActualRemoved !== true) reasons.push("removeStatus recordActualRemoved");
    if (op.amount !== "all" && (!Number.isInteger(op.amount) || op.amount < 1)) reasons.push("removeStatus amount");
    if (!FIGHTER_TARGETS.has(op.target ?? "self")) reasons.push(`removeStatus target ${op.target}`);
  },
  // "Shuffle your deck" / "shuffle your discard pile into your deck" (core.shuffle): includeDiscard puts that seat's
  // discard pile into its deck first. The host shuffles with the game's seeded RNG and reports it (docs/deck-shuffle.md).
  shuffleDeck: (op, reasons) => {
    const extra = only(op.options, ["includeDiscard"]); if (extra.length) reasons.push(`shuffleDeck option ${extra.join(", ")}`);
    if (op.options?.includeDiscard !== undefined && typeof op.options.includeDiscard !== "boolean") reasons.push("shuffleDeck includeDiscard");
    if (op.amount !== undefined) reasons.push("shuffleDeck amount");
    if (!FIGHTER_TARGETS.has(op.target ?? "self")) reasons.push(`shuffleDeck target ${op.target}`);
  },
  draw: (op, reasons) => { const extra = only(op.options, ["actualDraw", "normalReshuffle"]); if (extra.length) reasons.push(`draw option ${extra.join(", ")}`); if (!Number.isInteger(op.amount) || op.amount < 0) reasons.push("draw amount"); if ((op.target ?? "self") !== "self") reasons.push(`draw target ${op.target}`); },
  gainFocus: (op, reasons) => {
    // A negative gain marked as a payment ("spend 1 Focus") needs that Focus available.
    // refundOnly: "refund exactly that 1 Focus" (a plain gain, never printed Focus), after combat only.
    const extra = only(op.options, ["printed", "requireAvailable", "isPayment", "reason", "requireExisting", "cannotUseLaterPrintedGain", "refundOnly"]);
    if (op.options?.refundOnly !== undefined && (op.options.refundOnly !== true || op.duration !== "afterCombat")) reasons.push("gainFocus refundOnly");
    if (extra.length) reasons.push(`gainFocus option ${extra.join(", ")}`);
    if (!Number.isInteger(op.amount)) reasons.push("gainFocus amount");
    if (op.amount < 0 && !isFocusPayment(op)) reasons.push("gainFocus negative without payment");
    if ((op.target ?? "self") !== "self") reasons.push(`gainFocus target ${op.target}`);
  },
  // cap "stageMaxHP": a Boss's Max HP is its stage's, so healing capped at Max HP (as always) is capped there.
  // chooseFrom "ownConsciousActiveOrBench": one conscious fighter the player controls, active or benched, chosen then.
  heal: (op, reasons) => { const extra = only(op.options, ["capAtMaxHP", "cappedAtMaxHP", "cannotRevive", "consciousOnly", "consciousOriginalSourceOnly", "maxHP", "nativeEffect", "revive", "cap", "chooseFrom"]); if (op.options?.chooseFrom !== undefined && op.options.chooseFrom !== "ownConsciousActiveOrBench") reasons.push(`heal chooseFrom ${op.options.chooseFrom}`); if (op.options?.revive === true) reasons.push("heal revive"); if (op.options?.cap !== undefined && op.options.cap !== "stageMaxHP") reasons.push(`heal cap ${op.options.cap}`); if (extra.length) reasons.push(`heal option ${extra.join(", ")}`); if (!Number.isInteger(op.amount) || op.amount < 0) reasons.push("heal amount"); if ((op.target ?? "self") !== "self") reasons.push(`heal target ${op.target}`); },
  loseHP: (op, reasons) => {
    // finishCommittedEffectBeforeKOReplacement: the effect finishes before any K.O. is handled (one fighter a side: it always does).
    // mustRemainConscious: as a cost it needs more HP than it takes (as every HP cost here already does).
    if (op.options?.mustRemainConscious !== undefined && (op.options.mustRemainConscious !== true || op.options.reason !== "cost")) reasons.push("loseHP mustRemainConscious");
    // beforeNormalReversal: an Attack's own effect after its strike happens before the Reversal window opens (as always).
    // koCredit "none": a K.O. by this loss gives no opposing fighter K.O. credit.
    const extra = only(op.options, ["mustRemainConscious", "damageClass", "damageKind", "bypassArmorGuardBarrier", "bypassProtection", "generatesMomentum", "noMomentum", "noHit", "noMomentumOrHit", "nativeEffect", "cost", "preventable", "reason", "finishCommittedEffectBeforeKOReplacement", "targetFighter", "oncePerWholeAttack", "beforeNormalReversal", "koCredit"]);
    if (op.options?.koCredit !== undefined && op.options.koCredit !== "none") reasons.push(`loseHP koCredit ${op.options.koCredit}`);
    if (op.options?.reason !== undefined && op.options.reason !== "cost") reasons.push(`loseHP reason ${op.options.reason}`);
    if (op.options?.beforeNormalReversal !== undefined && op.options.beforeNormalReversal !== true) reasons.push("loseHP beforeNormalReversal");
    reasons.push(...selectorReasons(op, "loseHP"), ...wholeAttackReasons(op, "loseHP"));
    if (extra.length) reasons.push(`loseHP option ${extra.join(", ")}`);
    if (op.options?.preventable === true) reasons.push("loseHP preventable");
    if (!Number.isInteger(op.amount) || op.amount < 0) reasons.push("loseHP amount");
    const target = op.target ?? "self";
    if (!FIGHTER_TARGETS.has(target) && target !== ALL_OPPONENTS) reasons.push(`loseHP target ${op.target}`);
    // A cost is paid by one fighter, so it never names every opponent.
    if (target === ALL_OPPONENTS && (op.options?.cost === true || op.options?.reason === "cost")) reasons.push(`loseHP cost target ${target}`);
  },
  discard: (op, reasons) => cardMove(op, reasons, "discard"),
  bottomDeck: (op, reasons) => cardMove(op, reasons, "bottomDeck"),
  destroyJunk: (op, reasons) => {
    // requireExact: exactly the printed count; rememberAs names the payment for the card's own text (nothing reads it).
    const extra = only(op.options, ["from", "fromIn", "excludeZones", "optional", "mandatory", "cost", "role", "failure", "requireExact", "rememberAs"]);
    if (op.options?.requireExact !== undefined && op.options.requireExact !== true) reasons.push("destroyJunk requireExact");
    if (extra.length) reasons.push(`destroyJunk option ${extra.join(", ")}`);
    if (op.options?.failure !== undefined && !COST_FAILURES.has(op.options.failure)) reasons.push(`destroyJunk failure ${op.options.failure}`);
    if (op.options?.excludeZones && op.options.excludeZones.some((zone) => !["Scrap", "Destroyed", "supply"].includes(zone))) reasons.push("destroyJunk excludeZones");
    const from = junkPiles(op);
    if (!from.length || from.some((zone) => !["hand", "discard"].includes(zone))) reasons.push(`destroyJunk from ${op.options?.from}`);
  },
  modifyAttackPower: (op, reasons) => strikeModifier(op, reasons, "modifyAttackPower"),
  // "Gain +N Speed until the end of the round" (closed list: gainSpeed n): only for the round, only your own fighter.
  modifySpeed: (op, reasons) => {
    if (op.options !== undefined) reasons.push("modifySpeed options");
    if (!Number.isInteger(op.amount) || op.amount === 0) reasons.push("modifySpeed amount");
    if (op.duration !== "thisRound") reasons.push(`modifySpeed duration ${op.duration}`);
  },
  modifyGuard: (op, reasons) => {
    const extra = only(op.options, ["component", "floor", "duration", "nativeEffect"]);
    if (extra.length) reasons.push(`modifyGuard option ${extra.join(", ")}`);
    if (op.options?.component && op.options.component !== "playedDefenseOnly") reasons.push(`modifyGuard component ${op.options.component}`);
    if (op.options?.duration && op.options.duration !== "currentStrike") reasons.push(`modifyGuard duration ${op.options.duration}`);
    if (!Number.isInteger(op.amount)) reasons.push("modifyGuard amount");
    // "This Defense gets +N Guard for the current strike" is the guarding side's Guard for that strike.
    const sourceThisStrike = op.target === "source" && op.options?.duration === "currentStrike";
    if (!FIGHTER_TARGETS.has(op.target ?? "self") && !sourceThisStrike) reasons.push(`modifyGuard target ${op.target}`);
  },
  piercing: (op, reasons) => {
    // scope "eventAttackFirstStrike": a Location's Piercing for the Attack whose declaration it heard (its first strike).
    const extra = only(op.options, ["nativeEffect", "strike", "check", "scope"]);
    if (extra.length) reasons.push(`piercing option ${extra.join(", ")}`);
    if (op.options?.scope !== undefined && op.options.scope !== "eventAttackFirstStrike") reasons.push(`piercing scope ${op.options.scope}`);
    if (op.options?.check !== undefined && op.options.check !== FINAL_CHECK) reasons.push(`piercing check ${op.options.check}`);
    if (op.options?.strike && op.options.strike !== "first") reasons.push(`piercing strike ${op.options.strike}`);
    if (!Number.isInteger(op.amount) || op.amount < 1) reasons.push("piercing amount");
  },
  // scope "eventAttack": the Attack of the scene event this answers; Flow still draws at most once a turn (as always).
  grantFlow: (op, reasons) => {
    const extra = only(op.options, ["normalSharedFlowLimit", "scope", "obeyExistingFirstFlowDrawPerTurn"]);
    if (extra.length) reasons.push(`grantFlow option ${extra.join(", ")}`);
    if (op.options?.scope !== undefined && op.options.scope !== "eventAttack") reasons.push(`grantFlow scope ${op.options.scope}`);
    if (op.options?.obeyExistingFirstFlowDrawPerTurn !== undefined && op.options.obeyExistingFirstFlowDrawPerTurn !== true) reasons.push("grantFlow obeyExistingFirstFlowDrawPerTurn");
  },
  // requireReady: only a ready item can pay (as every exhaust cost here already requires).
  exhaustSource: (op, reasons) => { if (only(op.options, ["requireReady"]).length || (op.options?.requireReady !== undefined && op.options.requireReady !== true)) reasons.push(`exhaustSource option ${only(op.options, ["requireReady"]).join(", ") || "requireReady"}`); },
  destroySource: (op, reasons) => {
    // As a printed cost ("Destroy this: ..."): from the resolving Reaction (or its equipped slot) to Destroyed.
    const extra = only(op.options, ["afterSourceCardResolution", "origin", "destination", "printedCost"]);
    if (extra.length) reasons.push(`destroySource option ${extra.join(", ")}`);
    if (op.options?.destination !== undefined && !["Destroyed", "destroyed"].includes(op.options.destination)) reasons.push(`destroySource destination ${op.options.destination}`);
    if (op.options?.origin !== undefined && op.options.origin !== "resolvingReactionOrEquipped") reasons.push(`destroySource origin ${op.options.origin}`);
  },
  inspect: (op, reasons) => {
    const extra = only(op.options, ["reshuffle", "choose", "remainder", "countsAsDraw", "from", "snapshot", "chooseTop", "chooseExactlyOneIfAvailable"]);
    if (op.options?.chooseExactlyOneIfAvailable !== undefined && (op.options.chooseExactlyOneIfAvailable !== true || op.options.choose?.max !== 1)) reasons.push("inspect chooseExactlyOneIfAvailable shape");
    if (extra.length) reasons.push(`inspect option ${extra.join(", ")}`);
    // "Put 1 back on top and the rest on the bottom": exactly one kept on top, the rest to the bottom, nothing taken.
    // "Return up to 1 to the top": { min: 0, max: 1 }.
    const keepOnTop = op.options?.chooseTop === 1 || JSON.stringify(op.options?.chooseTop) === '{"min":0,"max":1}';
    if (op.options?.chooseTop !== undefined && (!keepOnTop || op.options.choose || remainderOf(op.options.remainder).destination !== "deckBottom")) reasons.push("inspect chooseTop shape");
    const choose = op.options?.choose;
    // distinctInstances: never the same card twice (a pick is always of distinct cards); distinctBy "actualCardType":
    // at most one card of each actual type (a starter counts by its playable function).
    if (choose && (only(choose, ["max", "min", "filter", "destination", "reveal", "countsAsDraw", "distinctInstances", "distinctBy"]).length || !["hand", undefined].includes(choose.destination) || only(choose.filter, CARD_FILTER_FIELDS).length
      || (choose.distinctInstances !== undefined && choose.distinctInstances !== true) || (choose.distinctBy !== undefined && choose.distinctBy !== "actualCardType"))) reasons.push("inspect choose shape");
    if (choose) reasons.push(...actualFilterReasons(choose.filter));
    const remainder = remainderOf(op.options?.remainder);
    if (!["deckBottom", "deckTop", "discard", "splitTopBottom"].includes(remainder.destination) || only(remainder.raw, ["destination", "order", "anySplit", "orderEach"]).length) reasons.push(`inspect remainder ${JSON.stringify(op.options?.remainder)}`);
    if (op.options?.reshuffle === true) reasons.push("inspect reshuffle");
    if (!["deckTop", "deck", undefined].includes(op.options?.from)) reasons.push(`inspect from ${op.options?.from}`);
    if (!Number.isInteger(op.amount) || op.amount < 1) reasons.push("inspect amount");
    if ((op.target ?? "self") !== "self") reasons.push(`inspect target ${op.target}`);
  },
  repair: (op, reasons) => {
    const extra = only(op.options, ["equipped", "unbroken", "cap", "revealCondition", "types"]);
    if (extra.length) reasons.push(`repair option ${extra.join(", ")}`);
    if (op.target !== "chosenEquipment") reasons.push(`repair target ${op.target}`);
    if (op.options?.revealCondition) reasons.push("repair revealCondition");
  },
  choice: (op, reasons) => {
    // A Learned Combo's choice operations (engine/combos/combo-programs.mjs).
    const combo = comboChoiceReasons(op, inspectOp);
    if (combo) { reasons.push(...combo); return; }
    if (!Array.isArray(op.options) && Array.isArray(op.options?.options)) {
      const flags = Object.keys(op.options).filter((key) => key !== "options");
      const unknown = flags.filter((key) => !CHOICE_WRAPPER_FLAGS[key] || !CHOICE_WRAPPER_FLAGS[key](op.options[key], op));
      if (unknown.length) reasons.push(`choice wrapper ${unknown.join(", ")}`);
    }
    const labelled = labelledOptions(op);
    if (labelled) {
      if (!labelled.length) reasons.push("choice without options");
      for (const option of labelled) {
        const extra = only(option, ["label", "costs", "effects", "conditions"]);
        if (extra.length) reasons.push(`choice option field ${extra.join(", ")}`);
        for (const condition of option.conditions ?? []) inspectCondition(condition, reasons);
        for (const cost of option.costs ?? []) inspectOp(cost, reasons, { cost: true });
        for (const effect of option.effects ?? []) inspectOp(effect, reasons);
      }
      return;
    }
    const handler = op.options?.handler;
    if (handler === "paperfu.weaponContribution" || handler === "paperfu.armorContribution") {
      const extra = only(op.options, ["handler", "amount", "zones", "scope", "component", "positiveContributionQualifiesForWear", "remainsWhileExhausted"]);
      if (extra.length) reasons.push(`${handler} option ${extra.join(", ")}`);
      if (op.trigger !== "passive" || op.options.scope !== "whileEquipped" || !Number.isInteger(op.options.amount)) reasons.push(`${handler} shape`);
      // "Any Armor" covers every zone (rules: Armor and Gear, "Any" is Universal); it is printed alone.
      const zones = op.options.zones;
      if (handler === "paperfu.armorContribution" && (!Array.isArray(zones) || !(JSON.stringify(zones) === '["Any"]' || zones.every((zone) => ZONES.includes(zone))))) reasons.push("armor contribution zones");
      return;
    }
    if (op.options?.kind === "optionalGearUse") {
      const extra = only(op.options, ["kind", "event", "window", "optional", "sourceMustBeEquipped", "wearerMustBeActive", "requireReady", "costs", "atomic", "preflightTargetsCostsAndLimit", "consumeLimitOnCommitOnly", "qualifyingNaturalWear", "trigger", "period", "requireOwnYell"]);
      if (extra.length) reasons.push(`optionalGearUse option ${extra.join(", ")}`);
      if (!GEAR_EVENTS[op.options.event]) reasons.push(`gear event ${op.options.event}`);
      for (const cost of op.options.costs ?? []) inspectOp(cost, reasons, { cost: true });
      return;
    }
    if (op.options?.resolver === "v3.optionalCostedUse") {
      const extra = only(op.options, ["resolver", "window", "costs", "validateAllCostsAndEligibilityBeforePayment", "atomicPayment", "reserveLimitAtCommit", "qualifyingItemUse", "noExtraReactionWindow"]);
      if (extra.length) reasons.push(`v3.optionalCostedUse option ${extra.join(", ")}`);
      if (!WINDOWS[op.options.window]) reasons.push(`window ${op.options.window}`);
      for (const cost of op.options.costs ?? []) inspectOp(cost, reasons, { cost: true });
      return;
    }
    if (handler === "paperfu.optionalCostedUse") {
      // beforeNormalReversalChoice: Block triggers already resolve before the Reversal window opens.
      // noExtraPriority: using it opens no further Reaction priority (the engine has none to open).
      // validateTargetsBeforePayment / paymentExcludesEventCard / reserveMandatoryHandCard: what the use moves is checked
      // before paying (its eligibility says so), and its cost never takes that card.
      const flags = ["validateTargetsBeforePayment", "paymentExcludesEventCard", "reserveMandatoryHandCard"];
      const extra = only(op.options, ["handler", "optional", "costs", "validateAllCostsBeforePayment", "reserveLimitAtCommit", "window", "eligibility", "snapshotBeforePayment", "beforeNormalReversalChoice", "noExtraPriority", ...flags]);
      for (const flag of flags) if (op.options[flag] !== undefined && op.options[flag] !== true) reasons.push(`optionalCostedUse ${flag}`);
      if (op.options.noExtraPriority !== undefined && op.options.noExtraPriority !== true) reasons.push("optionalCostedUse noExtraPriority");
      if (extra.length) reasons.push(`optionalCostedUse option ${extra.join(", ")}`);
      if (op.options.snapshotBeforePayment !== undefined && JSON.stringify(op.options.snapshotBeforePayment) !== '["opponentDenied"]') reasons.push("optionalCostedUse snapshotBeforePayment");
      if (op.options.beforeNormalReversalChoice !== undefined && (op.options.beforeNormalReversalChoice !== true || op.options.window !== "onBlock")) reasons.push("optionalCostedUse beforeNormalReversalChoice");
      if (!WINDOWS[op.options.window]) reasons.push(`window ${op.options.window}`);
      if (op.options.eligibility !== undefined && !ELIGIBILITY[op.options.eligibility]) reasons.push(`eligibility ${op.options.eligibility}`);
      for (const cost of op.options.costs ?? []) inspectOp(cost, reasons, { cost: true });
      return;
    }
    if (op.options?.kind === "restrictActions") {
      const options = op.options;
      if (only(options, ["kind", "actions", "expires", "releaseEvent"]).length) reasons.push(`restrictActions option ${only(options, ["kind", "actions", "expires", "releaseEvent"]).join(", ")}`);
      if (!Array.isArray(options.actions) || !options.actions.length || options.actions.some((action) => !RESTRICTABLE.has(action))) reasons.push(`restrictActions actions ${options.actions}`);
      if (!RESTRICTION_EXPIRY.has(options.expires)) reasons.push(`restrictActions expires ${options.expires}`);
      if (options.releaseEvent !== undefined && !RESTRICTION_RELEASE.has(options.releaseEvent)) reasons.push(`restrictActions release ${options.releaseEvent}`);
      return;
    }
    if (op.options?.kind === "modes") {
      const options = op.options;
      if (only(options, ["kind", "modes", "chooseAndBindTargetBeforeCost"]).length) reasons.push(`modes option ${only(options, ["kind", "modes", "chooseAndBindTargetBeforeCost"]).join(", ")}`);
      if (!Array.isArray(options.modes) || options.modes.length < 2) reasons.push("modes shape");
      for (const mode of options.modes ?? []) {
        if (only(mode, ["id", "then", "requiresLivingOpponent"]).length) reasons.push(`mode field ${only(mode, ["id", "then", "requiresLivingOpponent"]).join(", ")}`);
        for (const effect of [].concat(mode.then ?? [])) inspectOp(effect, reasons);
      }
      return;
    }
    if (op.options?.kind === "selectCards") {
      const options = op.options;
      const extra = only(options, ["kind", "from", "filter", "min", "max", "destination", "role", "mandatory", "preflightBeforePlayAndPrintedFocus", "failure", "countsAsDraw", "reveal"]);
      if (extra.length) reasons.push(`selectCards option ${extra.join(", ")}`);
      if (options.from !== "hand") reasons.push(`selectCards from ${options.from}`);
      if (!SELECT_DESTINATIONS.has(options.destination)) reasons.push(`selectCards destination ${options.destination}`);
      if (only(options.filter, CARD_FILTER_FIELDS).length) reasons.push(`selectCards filter ${only(options.filter, CARD_FILTER_FIELDS).join(", ")}`);
      if (!Number.isInteger(options.max) || options.max < 1 || (options.min ?? 0) > options.max) reasons.push("selectCards count");
      if (options.failure !== undefined && !COST_FAILURES.has(options.failure)) reasons.push(`selectCards failure ${options.failure}`);
      return;
    }
    if (op.options?.kind === "atomicCost") {
      const options = op.options;
      const extra = only(options, ["kind", "costs", "mandatory", "preflightBeforePlayAndPrintedFocus", "rejectWithoutMutation"]);
      if (extra.length) reasons.push(`atomicCost option ${extra.join(", ")}`);
      const tempo = (cost) => cost?.action === "choice" && cost.options?.kind === "spendUnusedTempo" && !only(cost.options, ["kind", "normalCombatSpend", "requireHigherSpeed"]).length && cost.options.normalCombatSpend !== true && cost.options.requireHigherSpeed !== true;
      // A discard paid all at once ("discard 1 other card: ..."), checked as an ordinary cost.
      const discard = (cost) => cost?.action === "discard" && (cost.target ?? "self") === "self";
      if (!Array.isArray(options.costs) || !options.costs.length || !(options.costs.every(tempo) || options.costs.every(discard))) reasons.push("atomicCost costs");
      for (const cost of options.costs ?? []) if (discard(cost)) inspectOp(cost, reasons, { cost: true });
      return;
    }
    if (op.options?.kind === "registerFiniteEffect") {
      const options = op.options;
      if (!FINITE_EVENTS.has(options.event)) { reasons.push(`registerFiniteEffect event ${options.event}`); return; }
      const extra = only(options, ["kind", "event", "maxTriggers", "expires", "conditions", "maxPending"]);
      if (extra.length) reasons.push(`registerFiniteEffect option ${extra.join(", ")}`);
      // "At your next Initiate beginning after this, ...; only 1 such delivery from this card may be pending."
      const timing = options.event === "afterOwnAttackResolves" ? options.expires === "thisHide" && JSON.stringify(options.conditions) === PREVIOUS_ATTACK_OTHER_ZONE
        : options.event === "nextOwnInitiate" ? options.expires === "nextOwnInitiate" && options.conditions === undefined && options.maxPending === 1
        : options.expires === "thisHideEnd" && options.conditions === undefined;
      if (options.maxPending !== undefined && options.event !== "nextOwnInitiate") reasons.push("registerFiniteEffect maxPending");
      if (options.maxTriggers !== 1 || !timing) reasons.push("registerFiniteEffect timing");
      return;
    }
    if (op.options?.operation === "returnDiscardToHand") {
      const options = op.options;
      // printedPowerAtMost: an Attack whose numeric printed Power is at most that; min: "up to N" with at least that many.
      if (only(options, ["operation", "cardType", "amount", "optional", "otherThanSource", "printedPower", "printedPowerAtMost", "min"]).length || !["Attack", "Defense", "Kata"].includes(options.cardType) || !Number.isInteger(options.amount) || options.amount < 1
        || (options.min !== undefined && (!Number.isInteger(options.min) || options.min < 1 || options.min > options.amount || options.optional)) || (options.printedPowerAtMost !== undefined && !Number.isInteger(options.printedPowerAtMost))) reasons.push("returnDiscardToHand shape");
      return;
    }
    if (op.options?.operation === "moveHandCard") {
      const options = op.options;
      if (only(options, ["operation", "amount", "destinations"]).length || options.amount !== 1 || !Array.isArray(options.destinations) || !options.destinations.length || options.destinations.some((place) => !["deckTop", "deckBottom"].includes(place))) reasons.push("moveHandCard shape");
      return;
    }
    if (op.options?.operation === "optionalCost") {
      if (only(op.options, ["operation", "cost"]).length || !["bottomDeck", "discard"].includes(op.options.cost?.action)) { reasons.push("optionalCost shape"); return; }
      inspectOp(op.options.cost, reasons, { cost: true });
      return;
    }
    if (op.options?.kind === "revealHand") {
      if (only(op.options, ["kind", "bindSnapshot"]).length || typeof op.options.bindSnapshot !== "string") reasons.push("revealHand shape");
      return;
    }
    if (op.options?.operation === "chooseMode") {
      const modes = op.options.modes;
      if (only(op.options, ["operation", "modes"]).length || !Array.isArray(modes) || modes.length < 2 || modes.some((mode) => only(mode, ["id", "effects"]).length)) { reasons.push("chooseMode shape"); return; }
      for (const mode of modes) for (const effect of mode.effects ?? []) inspectOp(effect, reasons);
      return;
    }
    if (op.options?.operation === "nextKataBonus") { if (only(op.options, ["operation", "focus"]).length || !Number.isInteger(op.options.focus)) reasons.push("nextKataBonus shape"); return; }
    if (op.options?.kind === "ignoreCharacterDefense") { if (only(op.options, ["kind", "amount"]).length || !Number.isInteger(op.options.amount) || op.options.amount < 1) reasons.push("ignoreCharacterDefense shape"); return; }
    if (op.options?.kind === "capStrikeDamage") { if (only(op.options, ["kind", "cap"]).length || !Number.isInteger(op.options.cap) || op.options.cap < 0) reasons.push("capStrikeDamage shape"); return; }
    if (op.options?.kind === "ignoreWeaponAtk") { if (only(op.options, ["kind", "perWeapon", "total"]).length || (op.options.perWeapon === undefined) === (op.options.total === undefined)) reasons.push("ignoreWeaponAtk shape"); return; }
    if (op.options?.kind === "suppressWeaponAgainstSelf") { if (only(op.options, ["kind"]).length) reasons.push("suppressWeaponAgainstSelf shape"); return; }
    if (op.options?.kind === "borrowCharacterAttack") { if (only(op.options, ["kind", "cap", "withoutOwnWeapons"]).length || !Number.isInteger(op.options.cap) || op.options.withoutOwnWeapons !== true) reasons.push("borrowCharacterAttack shape"); return; }
    if (op.options?.operation === "takeDeckBottom") { if (only(op.options, ["operation"]).length) reasons.push("takeDeckBottom shape"); return; }
    if (op.options?.operation === "moveEventCard") { if (only(op.options, ["operation", "event", "destination", "tag"]).length || !["resolved", "defense"].includes(op.options.event) || !["hand", "deckTop"].includes(op.options.destination)) reasons.push("moveEventCard shape"); return; }
    if (op.options?.kind === "afterThisStrike") { if (only(op.options, ["kind"]).length || !op.then) reasons.push("afterThisStrike shape"); return; }
    if (op.options?.kind === "powerFromPriorZones") { if (only(op.options, ["kind", "max"]).length) reasons.push("powerFromPriorZones shape"); return; }
    if (op.options?.kind === "powerFromPaidWeapon") { if (only(op.options, ["kind", "binding", "cap"]).length) reasons.push("powerFromPaidWeapon shape"); return; }
    // comboRoot: the Attack that takes it is the Combo's own (no Focus, no Momentum).
    if (op.options?.operation === "nextAttackRider") { if (only(op.options, ["operation", "power", "flow", "unlessZone", "anyZoneExceptThis", "requiredZone", "requiredTag", "alsoZone", "changedZonePower", "binding", "comboRoot"]).length || (op.options.binding !== undefined && typeof op.options.binding !== "string") || (op.options.comboRoot !== undefined && op.options.comboRoot !== true)) reasons.push("nextAttackRider shape"); return; }
    // "Your next played Defense before your next Hide gains +N Guard."
    if (op.options?.operation === "nextDefenseRider") { if (only(op.options, ["operation", "guard"]).length || !Number.isInteger(op.options.guard) || op.options.guard < 1) reasons.push("nextDefenseRider shape"); return; }
    // "Reserve the chosen cards; after your next Hide draw, keep 1 of them in hand and discard the others."
    if (op.options?.operation === "reserveBoundCards") { if (JSON.stringify(Object.keys(op.options).sort()) !== JSON.stringify(["bind", "keep", "operation", "release"]) || typeof op.options.bind !== "string" || op.options.keep !== 1 || op.options.release !== "afterHideDraw") reasons.push("reserveBoundCards shape"); return; }
    // "Reserve 1 of the chosen cards to add after this Hide draw; bottom the others."
    if (op.options?.operation === "routeBoundCards") { if (JSON.stringify(Object.keys(op.options).sort()) !== JSON.stringify(["bind", "operation", "release", "remainder", "reserve"]) || typeof op.options.bind !== "string" || op.options.reserve !== 1 || op.options.release !== "afterHideDraw" || op.options.remainder !== "deckBottom") reasons.push("routeBoundCards shape"); return; }
    if (op.options?.kind === "spendTempoForGuard") { if (only(op.options, ["kind", "guard"]).length || !Number.isInteger(op.options.guard)) reasons.push("spendTempoForGuard shape"); return; }
    if (op.options?.operation === "spendReversal") { if (only(op.options, ["operation"]).length) reasons.push("spendReversal shape"); return; }
    if (op.options?.operation === "guardStamp") { if (only(op.options, ["operation", "guard"]).length || !Number.isInteger(op.options.guard)) reasons.push("guardStamp shape"); return; }
    if (op.options?.kind === "inspectDestroyJunk") { if (only(op.options, ["kind", "count"]).length || !Number.isInteger(op.options.count)) reasons.push("inspectDestroyJunk shape"); return; }
    if (op.options?.operation === "moveSourceTo") { if (only(op.options, ["operation", "destination"]).length || !["deckBottom", "hand"].includes(op.options.destination)) reasons.push("moveSourceTo shape"); return; }
    if (op.options?.kind === "deferToStrike") { if (only(op.options, ["kind", "event"]).length || !op.then) reasons.push("deferToStrike shape"); return; }
    if (op.options?.kind === "directDamageFromAttackPower") { if (only(op.options, ["kind", "cap"]).length || !Number.isInteger(op.options.cap)) reasons.push("directDamageFromAttackPower shape"); return; }
    if (op.options?.kind === "reflectStrikeLoss") { if (only(op.options, ["kind", "values"]).length || !Array.isArray(op.options.values)) reasons.push("reflectStrikeLoss shape"); return; }
    if (op.options?.kind === "preventExactStrikeDamage") { if (only(op.options, ["kind", "exact"]).length || !Number.isInteger(op.options.exact)) reasons.push("preventExactStrikeDamage shape"); return; }
    if (op.options?.kind === "revealTopCostForGuard") { if (only(op.options, ["kind", "guard"]).length || !Number.isInteger(op.options.guard)) reasons.push("revealTopCostForGuard shape"); return; }
    if (op.options?.operation === "setSourceAside") {
      if (only(op.options, ["operation", "release", "onReturn"]).length || !["afterHideDraw", "nextInitiate"].includes(op.options.release)) reasons.push("setSourceAside shape");
      for (const child of [].concat(op.options.onReturn ?? [])) inspectOp(child, reasons);
      return;
    }
    if (op.options?.operation === "returnWeaponForGuard") { if (only(op.options, ["operation", "guardPerHand", "cap"]).length) reasons.push("returnWeaponForGuard shape"); return; }
    if (op.options?.operation === "topdeckFromDiscard") { if (only(op.options, ["operation", "drawIfPrintedFocus"]).length) reasons.push("topdeckFromDiscard shape"); return; }
    if (op.options?.operation === "discardSource") { if (only(op.options, ["operation"]).length || op.target !== "source") reasons.push("discardSource shape"); return; }
    if (op.options?.operation === "setHandCardAside") { if (only(op.options, ["operation", "type", "release", "bonusFocus"]).length || !["afterHideDraw", "nextInitiate"].includes(op.options.release)) reasons.push("setHandCardAside shape"); return; }
    if (op.options?.operation === "returnBlockedAttack") { if (only(op.options, ["operation", "excludeCatalogIds"]).length) reasons.push("returnBlockedAttack shape"); return; }
    if (op.options?.operation === "destroyRecordedBlockingDefense") { if (only(op.options, ["operation"]).length) reasons.push("destroyRecordedBlockingDefense shape"); return; }
    // "Reveal the top card. If its numeric printed Focus is 0, put it into your hand; otherwise bottom it and gain its
    // Focus (maximum 2; a missing or non-numeric value gives 0)."
    if (op.options?.kind === "resolveTopPrintedFocus") {
      const expected = { kind: "resolveTopPrintedFocus", from: "deckTop", count: 1, reshuffle: false, reveal: true, numericZero: { destination: "hand", countsAsDraw: false }, otherwise: { destination: "deckBottom", gainBonusFocusFromPrintedValue: true, maximum: 2, nonnumericFallback: 0 } };
      if (JSON.stringify(op.options) !== JSON.stringify(expected)) reasons.push("resolveTopPrintedFocus shape");
      return;
    }
    if (op.options?.operation === "registerMarketDiscount") {
      const options = op.options;
      // topdeckOption: "you may put that bought card on top of your deck instead of in discard".
      if (only(options, ["operation", "amount", "equipmentAmount", "floor", "notStacking", "topdeckOption"]).length || !Number.isInteger(options.amount) || !Number.isInteger(options.floor) || ![undefined, true].includes(options.topdeckOption)) reasons.push("registerMarketDiscount shape");
      return;
    }
    // "Your next ordinary Market purchase this Ascend costs 2 less Focus, minimum 1" (Combos and other acquisitions excluded).
    if (op.options?.operation === "registerPurchaseDiscount") {
      const expected = { operation: "registerPurchaseDiscount", market: "ordinary", qualifyingPurchases: 1, consumeOn: "completedPaidPurchase", expires: "thisHide", exclude: ["ComboAcquisition", "universalAbility", "ultimate"] };
      const options = op.options;
      if (only(options, [...Object.keys(expected), "reduction", "minimumFinalCost"]).length || Object.entries(expected).some(([key, value]) => JSON.stringify(options[key]) !== JSON.stringify(value)) || !Number.isInteger(options.reduction) || !Number.isInteger(options.minimumFinalCost)) reasons.push("registerPurchaseDiscount shape");
      return;
    }
    if (op.options?.operation === "exhaustChosenEquipmentAsCost") {
      const options = op.options;
      // hands: a Weapon occupying exactly that many Hands; amount: that many distinct items, all exhausted.
      if (only(options, ["operation", "owner", "equipped", "ready", "unbroken", "naturalWear", "type", "rememberAs", "hands"]).length || options.owner !== "self" || options.equipped !== true || options.ready !== true || options.unbroken !== true || typeof options.naturalWear !== "boolean" || (options.type !== undefined && !["Weapon", "Gear", "Armor"].includes(options.type))
        || (options.hands !== undefined && (!Number.isInteger(options.hands) || options.hands < 1)) || (op.amount !== undefined && (!Number.isInteger(op.amount) || op.amount < 1))) reasons.push("exhaustChosenEquipmentAsCost shape");
      return;
    }
    if (op.options?.operation === "topDeckHandAttackAsCost") {
      if (only(op.options, ["operation", "amount"]).length || op.options.amount !== 1) reasons.push("topDeckHandAttackAsCost shape");
      return;
    }
    // "Ready 1 of your exhausted Equipment. Readying does not repair it or reset a use limit."
    // "You may ready 1 exhausted Gear" (optional, of a type) is the same operation.
    if (op.options?.operation === "readyChosenEquipment") {
      const expected = { operation: "readyChosenEquipment", owner: "self", equipped: true, exhausted: true, preserveCondition: true, preserveUseLimits: true };
      const { optional, type, ...rest } = op.options;
      if (JSON.stringify(Object.keys(rest).sort()) !== JSON.stringify(Object.keys(expected).sort()) || Object.entries(expected).some(([key, value]) => rest[key] !== value)
        || (optional !== undefined && optional !== true) || (type !== undefined && !EQUIPMENT_TYPES.includes(type))) reasons.push("readyChosenEquipment shape");
      return;
    }
    // mandatory: "return 1 Gear equipped to that fighter, if any" (one must go back when there is one).
    if (op.options?.operation === "returnEquipmentToHand") { if (only(op.options, ["operation", "type", "mandatory"]).length || (op.options.mandatory !== undefined && op.options.mandatory !== true) || !EQUIPMENT_TYPES.includes(op.options.type) || (op.target ?? "self") !== "self") reasons.push("returnEquipmentToHand shape"); return; }
    if (op.options?.operation === "equipFromHand") { if (only(op.options, ["operation", "type", "discard"]).length || !EQUIPMENT_TYPES.includes(op.options.type) || !Number.isInteger(op.options.discard) || op.options.discard < 0 || (op.target ?? "self") !== "self") reasons.push("equipFromHand shape"); return; }
    if (op.options?.operation === "replaceMarketCard") { if (only(op.options, ["operation"]).length || (op.target ?? "self") !== "self") reasons.push("replaceMarketCard shape"); return; }
    if (op.options?.operation === "moveDiscardCard") { if (only(op.options, ["operation", "type", "to"]).length || typeof op.options.type !== "string" || !["deckBottom", "deckTop"].includes(op.options.to) || (op.target ?? "self") !== "self") reasons.push("moveDiscardCard shape"); return; }
    if (op.options?.operation === "discardChosenEquipmentAsCost") { if (only(op.options, ["operation", "type", "ready"]).length || !EQUIPMENT_TYPES.includes(op.options.type) || op.options.ready !== true || (op.target ?? "self") !== "self") reasons.push("discardChosenEquipmentAsCost shape"); return; }
    if (op.options?.operation === "returnSourceToSupply") {
      if (only(op.options, ["operation", "afterSourceCardResolution"]).length) reasons.push("returnSourceToSupply shape");
      return;
    }
    // Scene pieces (engine/effects/location-compositions.mjs): a Location's own counts, scene changes, each player in turn, moves.
    if (op.options?.kind === "sceneCount") {
      const options = op.options;
      if (only(options, ["kind", "key", "amount", "threshold", "amountFrom", "perPlayerTurn"]).length || typeof options.key !== "string" || options.amount !== 1 || !Number.isInteger(options.threshold) || (options.amountFrom !== undefined && options.amountFrom !== "eventJunkCount") || (options.perPlayerTurn !== undefined && options.perPlayerTurn !== true) || op.target !== "source") reasons.push("sceneCount shape");
      return;
    }
    if (op.options?.kind === "sceneChange") { if (only(op.options, ["kind"]).length || op.target !== "source") reasons.push("sceneChange shape"); return; }
    if (SCENE_CHOICES[op.options?.kind]) { if (!SCENE_CHOICES[op.options.kind](op)) reasons.push(`${op.options.kind} shape`); for (const child of [].concat(op.then ?? [])) inspectOp(child, reasons); return; }
    // onlyZones: one card for each named zone, each printed for exactly that zone ("1 High-only and 1 Low-only Defense").
    if (op.options?.operation === "revealFromHand") {
      const zoned = op.options.onlyZones === undefined || (Array.isArray(op.options.onlyZones) && op.options.onlyZones.every(isZoneName) && new Set(op.options.onlyZones).size === op.options.amount);
      if (only(op.options, ["operation", "type", "amount", "onlyZones"]).length || typeof op.options.type !== "string" || !Number.isInteger(op.options.amount) || op.options.amount < 1 || !zoned || (op.target ?? "self") !== "self") reasons.push("revealFromHand shape");
      return;
    }
    if (op.options?.kind === "forEachPlayer") {
      if (only(op.options, ["kind"]).length || op.target !== "source" || !op.then) reasons.push("forEachPlayer shape");
      for (const child of [].concat(op.then ?? [])) inspectOp(child, reasons);
      return;
    }
    if (op.options?.operation === "moveCards") {
      const { from, to } = op.options;
      if (only(op.options, ["operation", "from", "to"]).length || !["discardTop", "eventCard"].includes(from) || to !== "deckTop" || (op.target ?? "self") !== "self") reasons.push("moveCards shape");
      return;
    }
    reasons.push(handler ? `handler ${handler}` : op.options?.resolver ? `resolver ${op.options.resolver}` : op.options?.kind ? `choice kind ${op.options.kind}` : op.options?.operation ? `choice operation ${op.options.operation}` : "choice shape");
  },
  chooseZone: (op, reasons) => {
    const options = op.options ?? {};
    if (!Array.isArray(options.zones) || !options.zones.length || options.zones.some((zone) => !ZONES.includes(zone))) { reasons.push("chooseZone zones"); return; }
    // The Attack's own declared zone: the zone question the Attack already asks as it is declared.
    if (op.target === "source") { if (only(options, ["zones", "stage"]).length || options.stage !== "declaration") reasons.push("chooseZone declaration shape"); return; }
    // A zone chosen and bound for what follows (a status that records it).
    if (!["self", "opponent"].includes(op.target ?? "self") || only(options, ["zones", "bind"]).length || typeof options.bind !== "string") reasons.push("chooseZone shape");
  },
  conditional: (op, reasons) => {
    const options = op.options ?? {};
    if (options.procedure) {
      const shape = PROCEDURES[options.procedure];
      const plain = !op.then && !op.else && !op.conditions?.length;
      const exact = typeof shape === "function" ? shape(op) : shape && Object.keys(options).length === Object.keys(shape).length + 1 && Object.entries(shape).every(([key, value]) => options[key] === value);
      if (!plain || !exact) reasons.push(`procedure ${options.procedure}`);
      return;
    }
    if (options.resolver) { reasons.push(`resolver ${options.resolver}`); return; }
    const extra = only(options, ["phase", "ordered", "preflightMandatoryCosts", "requireAllMandatoryCostsAndTargetsBeforePlay", "printedFocusAfterSuccessfulCostPreflight", "consumeAllowanceOnLegalPlayOnly", "preflightMandatoryCostsAndSelections", "printedFocusAfterCostsBeforeEffects", "requiredPlayConditions", "playRequirement"]);
    if (options.playRequirement !== undefined && (options.playRequirement !== true || op.else)) reasons.push("conditional playRequirement");
    for (const condition of options.requiredPlayConditions ?? []) if (!PLAY_CONDITIONS.has(condition?.kind) || only(condition, ["kind", "target"]).length || (condition.target ?? "self") !== "self") reasons.push(`play condition ${condition?.kind}`);
    if (extra.length) reasons.push(`conditional option ${extra.join(", ")}`);
    if (options.phase && options.phase !== "Yell") reasons.push(`conditional phase ${options.phase}`);
    if (!op.then && !op.else) reasons.push("conditional without branches");
  },
};

function cardMove(op, reasons, action) {
  // A move from a zone the host keeps (the face-up Boss Guard): its exact shape (engine/bosses/boss-procedures.mjs).
  if (op.options?.sourceZone !== undefined) { reasons.push(...hostCardMoveReasons(op)); return; }
  // Discarding the source item itself (a printed cost): its own shape.
  if (action === "discard" && op.target === "source") {
    if (only(op.options, ["origin", "destination", "reason"]).length || (op.options?.destination && op.options.destination !== "ownerDiscard")) reasons.push("discard source shape");
    return;
  }
  if (op.options?.origin !== undefined && op.options.origin !== "hand") reasons.push(`${action} origin ${op.options.origin}`);
  if (op.options?.cardType !== undefined && !["Attack", "Defense", "Kata", "Junk"].includes(op.options.cardType)) reasons.push(`${action} cardType ${op.options.cardType}`);
  if (op.options?.choice !== undefined && op.options.choice !== "controller") reasons.push(`${action} choice ${op.options.choice}`);
  if (op.options?.requireExact !== undefined && op.options.requireExact !== true) reasons.push(`${action} requireExact`);
  // "The target's controller discards": the struck fighter's controller pays from their own hand.
  const byTargetController = action === "discard" && op.options?.owner === ACTING_TARGET_CONTROLLER;
  if (op.options?.owner !== undefined && !(byTargetController && op.target === "opponent")) reasons.push(`${action} owner ${op.options.owner}`);
  const extra = only(op.options, ["from", "origin", "controllerChooses", "otherThanSource", "excludeSource", "filter", "cardType", "rememberAs", "requireExact", "mandatory", "ifAble", "upToAvailable", "cost", "role", "preflight", "order", "optional", "failure", "preflightBeforePlayAndPrintedFocus", "choice", "owner", ...(action === "discard" ? ["entireHand", "minimum"] : [])]);
  // "Discard your entire remaining hand, at least N cards" (written by a composition).
  if (op.options?.entireHand !== undefined && (op.options.entireHand !== true || !Number.isInteger(op.options.minimum) || op.options.minimum < 1)) reasons.push(`${action} entireHand`);
  if (op.options?.failure !== undefined && !COST_FAILURES.has(op.options.failure)) reasons.push(`${action} failure ${op.options.failure}`);
  if (extra.length) reasons.push(`${action} option ${extra.join(", ")}`);
  if (!["hand", undefined].includes(op.options?.from)) reasons.push(`${action} from ${op.options?.from}`);
  if (only(op.options?.filter, CARD_FILTER_FIELDS).length) reasons.push(`${action} filter ${only(op.options.filter, CARD_FILTER_FIELDS).join(", ")}`);
  if (op.options?.role && !["cost", "mandatoryCost"].includes(op.options.role)) reasons.push(`${action} role ${op.options.role}`);
  if (!Number.isInteger(op.amount ?? 1) || (op.amount ?? 1) < 1) reasons.push(`${action} amount`);
  if (!["self", undefined].includes(op.target) && !byTargetController) reasons.push(`${action} target ${op.target}`);
}

// eventAttackFirstStrike: the first strike of the scene event's Attack (a Location's bonus, held for that Attack).
const STRIKE_SCOPES = { currentAttackFirstStrike: "strike", nextAttackFirstStrikeThisYell: "nextAttack", incomingStrike: "strike", boundIncomingStrike: "strike", eventAttackFirstStrike: "eventAttack" };
/** "Checked at the final combat calculation": a strike's own effects are judged as its numbers are worked out (the
 * Reaction Window before it changes no equipment and no Boss Guard). */
const FINAL_CHECK = "finalCombatCalculation";
function strikeModifier(op, reasons, action) {
  // eventAttack: the Attack whose declaration this source heard (its first strike), held for that Attack.
  // maximumFromSource: "at most +N from this rule per strike" (the source adds its amount once per strike).
  // duration whileSourceIsFaceUpBossGuard: the host runs a Boss Guard's passive only while it is face up.
  const extra = only(op.options, ["strike", "strikeOrdinals", "nativeEffect", "lockAtDeclaration", "scope", "consumeOnNextAttackEvenIfIneligible", "minimum", "floorFinalPower", "component", "check", "eventAttack", "maximumFromSource", "duration"]);
  if (extra.length) reasons.push(`${action} option ${extra.join(", ")}`);
  const options = op.options ?? {};
  // A strike's effect lands on every strike it runs for: "each" names that, "first" the only strike of a one-strike Attack.
  if (options.strike && !["first", "each"].includes(options.strike)) reasons.push(`${action} strike ${options.strike}`);
  if (options.check !== undefined && options.check !== FINAL_CHECK) reasons.push(`${action} check ${options.check}`);
  if (options.eventAttack !== undefined && (options.eventAttack !== true || op.target !== "opponent" || options.strike !== "first")) reasons.push(`${action} eventAttack shape`);
  if (options.maximumFromSource !== undefined && !(Number.isInteger(options.maximumFromSource) && Math.abs(op.amount) <= options.maximumFromSource)) reasons.push(`${action} maximumFromSource`);
  if (options.duration !== undefined && options.duration !== "whileSourceIsFaceUpBossGuard") reasons.push(`${action} duration ${options.duration}`);
  if (options.strikeOrdinals && JSON.stringify(options.strikeOrdinals) !== "[1]") reasons.push(`${action} strike ordinals`);
  if (options.scope && !STRIKE_SCOPES[options.scope]) reasons.push(`${action} scope ${options.scope}`);
  if (options.component && options.component !== "AttackPower") reasons.push(`${action} component ${options.component}`);
  if (!Number.isInteger(op.amount)) reasons.push(`${action} amount`);
  if (!["self", "source", "opponent", undefined].includes(op.target)) reasons.push(`${action} target ${op.target}`);
}

/**
 * "Look at the top N; you may take one (of a type) into hand; bottom the rest" (resolver searchTop) is the plain inspect
 * with a pick, so it is read as one. Returns the operation unchanged when it is anything else, or null when its shape
 * is not that exact one.
 */
const SEARCH_TOP_TAKE = ["type", "max", "optional", "reveal", "to"];
function searchTopAsInspect(op) {
  const options = op.options ?? {};
  if (op.action !== "inspect" || options.resolver !== "searchTop") return op;
  const take = options.take ?? {};
  if (only(options, ["resolver", "from", "reshuffle", "take", "rest", "restOrder"]).length || only(take, SEARCH_TOP_TAKE).length) return null;
  if (options.reshuffle !== false || options.rest !== "deckBottom" || take.to !== "hand" || !Number.isInteger(take.max) || take.max < 1) return null;
  return { ...op, options: { from: options.from, choose: { max: take.max, min: take.optional ? 0 : take.max, ...(take.type ? { filter: { type: take.type } } : {}), destination: "hand", ...(take.reveal ? { reveal: true } : {}) }, remainder: { destination: "deckBottom", order: options.restOrder } } };
}

function inspectOp(op, reasons, { cost = false } = {}) {
  if (!op || typeof op !== "object") { reasons.push("malformed operation"); return; }
  if (op.options?.resolver === "searchTop") { const plain = searchTopAsInspect(op); if (!plain) { reasons.push("resolver searchTop shape"); return; } op = plain; }
  if (op.options?.nativeEffect !== undefined && op.options.nativeEffect === NATIVE_OF[op.action]) {
    const { nativeEffect: _label, ...options } = op.options;
    op = { ...op, options };
  }
  const extra = Object.keys(op).filter((field) => !OP_KEYS.has(field));
  if (extra.length) reasons.push(`operation field ${extra.join(", ")}`);
  if (op.trigger !== undefined && !TRIGGERS.has(op.trigger)) reasons.push(`trigger ${op.trigger}`);
  if (op.duration !== undefined && !OP_DURATIONS.has(op.duration)) reasons.push(`duration ${op.duration}`);
  if (op.duration === "afterThisStrike" && op.action !== "applyStatus") reasons.push(`duration afterThisStrike on ${op.action}`);
  if (DURATION_SHAPES[op.duration] && !DURATION_SHAPES[op.duration](op)) reasons.push(`duration ${op.duration} on ${op.action} ${op.target ?? "self"}`);
  if (op.nativeEffect !== undefined && !NATIVE.has(op.nativeEffect) && !NATIVE_LABEL[op.nativeEffect]?.includes(op.action)) reasons.push(`native effect ${op.nativeEffect}`);
  // A host procedure or host move names its native effect as part of its exact shape (checked there).
  const hostShape = Boolean(op.options?.procedure) || op.options?.sourceZone !== undefined;
  if (!hostShape && op.options?.nativeEffect !== undefined && typeof op.options.nativeEffect === "string" && !NATIVE.has(op.options.nativeEffect)) reasons.push(`native effect ${op.options.nativeEffect}`);
  if (op.options && !Array.isArray(op.options) && typeof op.options.resolver === "string" && op.action !== "choice" && op.action !== "conditional") {
    const validate = op.action === "inspect" ? CARD_RESOLVERS[op.options.resolver] : null;
    if (!validate) { reasons.push(`resolver ${op.options.resolver}`); return; }
    validate(op, reasons);
    for (const condition of op.conditions ?? []) inspectCondition(condition, reasons);
    const limit = normalizeLimit(op.limit);
    if (typeof limit === "string") reasons.push(limit);
    return;
  }
  for (const condition of op.conditions ?? []) inspectCondition(condition, reasons);
  const limit = normalizeLimit(op.limit);
  if (typeof limit === "string") reasons.push(limit);
  // A hand card set aside as a payment ("set aside 1 Attack from hand"), and a scene counter spent ("spend the puddle").
  const itemCost = op.action === "choice" && (["exhaustChosenEquipmentAsCost", "destroyRecordedBlockingDefense", "revealFromHand", "moveDiscardCard", "discardChosenEquipmentAsCost", "setHandCardAside"].includes(op.options?.operation) || op.options?.kind === "spendSceneCounter");
  const focusCost = op.action === "gainFocus" && op.amount < 0 && isFocusPayment(op);
  if (cost && !["discard", "exhaustSource", "loseHP", "modifyAttackPower", "destroyJunk", "removeStatus", "bottomDeck", "destroySource", "applyStatus"].includes(op.action) && !isCardResolver(op) && !itemCost && !focusCost) reasons.push(`cost ${op.action}`);
  // What a Learned Combo does with the cards, counts and statuses it chose (engine/combos/combo-programs.mjs).
  const bound = boundOperationReasons(op);
  const rule = ACTION_RULES[op.action];
  if (bound) reasons.push(...bound);
  else if (!rule) reasons.push(`action ${op.action}`);
  else rule(op, reasons);
  for (const branch of ["then", "else"]) for (const child of [].concat(op[branch] ?? [])) inspectOp(child, reasons);
}

/** Every reason a program cannot run yet (deduplicated, sorted). Empty: it runs. Known compositions are read as the
 * plain operations they stand for (engine/effects/effect-compositions.mjs). */
export function inspectProgram(printed) {
  if (!Array.isArray(printed) || !printed.length) return ["no effect program"];
  const program = plainProgram(printed);
  const reasons = [];
  for (const op of program) {
    if (!TRIGGERS.has(op?.trigger)) reasons.push(`trigger ${op?.trigger}`);
    inspectOp(op, reasons);
  }
  return [...new Set(reasons)].sort();
}

/** Every reason a card's program cannot run as printed on that card: inspectProgram, plus its keyword limits. */
export function inspectCardProgram(card, printed) {
  const reasons = inspectProgram(printed);
  if (!Array.isArray(printed) || !printed.length) return reasons;
  const combo = card?.designType === "Learned Combo" ? [...learnedComboReasons(card), ...comboProgramReasons(plainProgram(printed), card.combo?.activationWindow)] : [];
  return [...new Set([...reasons, ...combo, ...unsupportedLimitKeywords(printed, card?.tags ?? [])])].sort();
}

// ---------- Execution ----------

const opponentId = (run) => run.host.opponentId(run.actorId);
/** A status's canonical name ("Haste" is Rush Order), as snapshots record it. */
const statusNameOf = (run, name) => run.host.statusName?.(name) ?? name;
/** "Opponent": the fighter this resolution chose as its target (a Learned Combo's select), else the opponent. */
const targetId = (run, target) => target === "opponent" ? run.bindings?.fighters?.target ?? opponentId(run) : run.actorId;
/**
 * The fighter a "recorded attacker / defender" selector or condition names: the attacker or defender of the event the
 * effect hears, when the host records them (ctx.eventSeats); otherwise the effect's opponent (its recorded target).
 */
const RECORDED_SEATS = { recordedAttacker: "eventAttacker", recordedDefender: "eventDefender" };
const recordedFighterId = (run, selector) => run.ctx.eventSeats?.[RECORDED_SEATS[selector]] ?? targetId(run, "opponent");
/** An operation aimed at a recorded attacker or defender who is not the fighter on its side (the actor itself struck or
 * was struck): it reaches no one, rather than landing on the other fighter. */
const missesRecordedFighter = (run, op) => {
  const selector = op.options?.targetFighter;
  return Object.hasOwn(RECORDED_SEATS, selector ?? "") && recordedFighterId(run, selector) !== targetId(run, op.target);
};
/** Every fighter an operation lands on: each opposing active fighter for allOpponents, else the one target. */
const targetIds = (run, target) => target === ALL_OPPONENTS ? run.host.opponentIds(run.actorId) : [targetId(run, target)];
/** A starter card's kind comes from its stats and tags: Attack Power → Attack, Guard → Defense, the Kata and Junk tags. */
function starterKind(card) {
  if (card.subtype !== "Starter") return null;
  if (Number(card.stats?.["Attack Power"]) > 0) return "Attack";
  if (Number(card.stats?.Guard) > 0) return "Defense";
  return (card.tags ?? []).find((tag) => tag === "Kata" || tag === "Junk") ?? null;
}
/** A card's actual type: a starter by its playable function, any other card by its printed type. */
export const actualCardType = (card) => starterKind(card) ?? card.designType ?? card.subtype;
/** Picks in order, keeping only the first of each group when the request groups its cards (one per card type). */
function distinctPicks(ids, groups) {
  if (!groups) return ids;
  const seen = new Set();
  return ids.filter((id) => { const group = groups[id]; if (seen.has(group)) return false; seen.add(group); return true; });
}
const isType = (card, type) => card.designType === type || card.subtype === type || card.cardType === type || starterKind(card) === type;
const printedFocus = (card, fallback) => { const value = Number(card.focusValue); return Number.isFinite(value) ? value : fallback; };
function matchesFilter(card, filter) {
  if (filter?.type && !isType(card, filter.type)) return false;
  if (filter?.actualType && !isType(card, filter.actualType)) return false;
  if (!matchesActualFilter(card, filter ?? {})) return false;
  if (filter?.function && !isType(card, filter.function)) return false;
  if (filter?.typeIn && !filter.typeIn.some((type) => isType(card, type))) return false;
  const focusRule = filter?.numericPrintedFocus;
  if (focusRule && !compare(printedFocus(card, focusRule.nonnumericFallback ?? 0), { operator: focusRule.operator, value: focusRule.value })) return false;
  // "A Defense with numeric printed Guard 2 or more": the printed Guard, as a number.
  const guardRule = filter?.printedGuard;
  if (guardRule) { const guard = Number(card.stats?.Guard); if (!Number.isFinite(guard) || guard < (guardRule.minimum ?? 0)) return false; }
  return true;
}
/** An inspect's remainder: a destination word, or { destination, order, ... }. */
function remainderOf(value) { return value && typeof value === "object" ? { destination: value.destination, raw: value } : { destination: value ?? "deckTop", raw: {} }; }
/** Cards in hand a selection may take (never the card being played). */
const selectable = (run, options) => run.host.cards(run.actorId, "hand").filter((card) => card.instanceId !== run.sourceId && !run.host.isReserved(card.instanceId) && matchesFilter(card, options.filter));
/** The cards a card resolver can take now (never a reserved card, nor the source unless the source is what moves). */
function resolverCandidates(run, op) {
  const options = op.options;
  const owner = op.target === "opponent" ? opponentId(run) : run.actorId;
  if (options.resolver === "revealAndReserveHandCard") {
    const pool = run.host.cards(run.actorId, "hand").filter((card) => card.instanceId !== run.sourceId && !run.host.isReserved(card.instanceId));
    return options.exactTypes ? pool.filter((card) => options.exactTypes.some((type) => isType(card, type))) : pool.filter((card) => matchesFilter(card, options.filter));
  }
  if (options.from === "source") { const card = run.host.findCard(run.actorId, run.sourceId); return card ? [card] : []; }
  const zone = options.from === "hand" ? "hand" : options.from === "play" ? "played" : "discard";
  const equipped = new Set(options.from === "play" ? run.host.equipment(owner).map((card) => card.instanceId) : []);
  return run.host.cards(owner, zone).filter((card) => !equipped.has(card.instanceId)).filter((card) => (!options.filter?.other || card.instanceId !== run.sourceId) && !run.host.isReserved(card.instanceId) && matchesFilter(card, options.filter));
}

/** Short words for what a mode does, for the choice label ("Draw 2, discard 1"). */
function describeOps(ops) {
  const words = [].concat(ops ?? []).map((op) => {
    const n = op.amount === "all" ? "all" : op.amount ?? 1;
    const whose = op.target === "opponent" ? " to the opponent" : "";
    switch (op.action) {
      case "draw": return `draw ${n}`;
      case "discard": return `discard ${n}`;
      case "bottomDeck": return `bottom-deck ${n}`;
      case "gainFocus": return `gain ${n} Focus`;
      case "heal": return `recover ${n} HP`;
      case "loseHP": return `lose ${n} HP`;
      case "modifySpeed": return `${op.amount < 0 ? "" : "+"}${n} Speed this round`;
      case "applyStatus": return op.target === "opponent" ? `apply ${n} ${op.status}${whose}` : `gain ${n} ${op.status}`;
      case "removeStatus": return `remove ${n === "all" ? "all" : n} ${op.status}`;
      case "choice": return op.options?.kind === "restrictActions" ? `no ${op.options.actions.map((action) => ({ playAttack: "Attacks", playKata: "Katas", normalReversal: "Reversals" })[action]).join(" or ")} for a while` : "choose";
      default: return op.action;
    }
  });
  const text = words.join(", ");
  return text ? text[0].toUpperCase() + text.slice(1) : "Do nothing";
}

/** Junk a destroyJunk can take, from the pile or piles it names (hand by default). */
/** The piles a destroyJunk names: "personalDiscard" is your discard pile (never the shared Scrap). */
const junkPiles = (op) => [].concat(op.options?.fromIn ?? op.options?.from ?? "hand").map((zone) => zone === "personalDiscard" ? "discard" : zone);
function junkCandidates(run, op) {
  return junkPiles(op).flatMap((zone) => run.host.cards(run.actorId, zone)).filter((card) => isType(card, "Junk") && card.instanceId !== run.sourceId);
}

/** Defenses of yours in your discard that Blocked this opponent since your last Hide (recorded by the game). */
const recordedBlockers = (run) => run.host.cards(run.actorId, "discard").filter((card) => run.host.blockingDefenses(run.actorId).includes(card.instanceId));

/** The hand cards a reveal may show and, for one card per printed zone, the zone each belongs to (a card printed for
 * more than that one zone belongs to none); `picks` is how many cards it could reveal at most. */
function revealGroups(run, options) {
  const all = handOfType(run, options.type);
  if (!options.onlyZones) return { candidates: all, groups: null, picks: all.length };
  const zoneOf = (card) => { const zones = printedSpecificZones(card); return zones.length === 1 && options.onlyZones.includes(zones[0]) ? zones[0] : null; };
  const candidates = all.filter((card) => zoneOf(card));
  const groups = Object.fromEntries(candidates.map((card) => [card.instanceId, zoneOf(card)]));
  return { candidates, groups, picks: new Set(Object.values(groups)).size };
}

/** Cards of a type in hand, other than the card being played. */
const handOfType = (run, type) => run.host.cards(run.actorId, "hand").filter((card) => card.instanceId !== run.sourceId && !run.host.isReserved(card.instanceId) && isType(card, type));

function handCandidates(run, op) {
  const options = op.options ?? {};
  return run.host.cards(run.actorId, "hand").filter((card) => (!(options.otherThanSource || options.excludeSource) || card.instanceId !== run.sourceId) && !run.host.isReserved(card.instanceId) && matchesFilter(card, options.filter) && (!options.cardType || isType(card, options.cardType)));
}

/** Can a cost be paid right now? */
function payable(run, op) {
  const amount = op.amount ?? 1;
  switch (op.action) {
    case "discard": case "bottomDeck": return op.target === "source" ? run.host.sourceReady(run) || run.host.sourceInPlay(run) : handCandidates(run, op).length >= (op.options?.entireHand ? op.options.minimum : amount);
    case "exhaustSource": return run.host.sourceReady(run);
    // "Destroy this: ..." as an item's cost: the item is still equipped (or the resolving card is in play).
    case "destroySource": return run.host.sourceInPlay(run);
    case "loseHP": return run.host.hp(targetId(run, op.target)) > amount;
    case "destroyJunk": return junkCandidates(run, op).length >= (op.amount ?? 1);
    case "removeStatus": return run.host.statusStacks(targetId(run, op.target), op.status) >= (op.amount === "all" ? 1 : amount);
    case "modifyAttackPower": return Boolean(run.ctx.attackCard);
    // "Take a status" as a price: it must actually land (room under its cap, nothing refusing it).
    case "applyStatus": return run.host.canGainStatus(targetId(run, op.target), op.status);
    case "gainFocus": return op.amount >= 0 || run.host.focus(run.actorId) >= -op.amount;
    case "inspect": return isCardResolver(op) ? resolverCandidates(run, op).length >= (op.options.resolver === "revealAndReserveHandCard" ? op.amount : 1) && (!op.options.exactTypes || op.options.exactTypes.every((type, index) => resolverCandidates(run, op).filter((card) => isType(card, type)).length >= op.options.exactTypes.filter((other) => other === type).length)) : false;
    case "choice":
      if (op.options?.kind === "selectCards") return selectable(run, op.options).length >= Math.max(1, op.options.min ?? 1);
      if (op.options?.kind === "atomicCost") return op.options.costs.every((cost) => cost.action === "discard") ? op.options.costs.every((cost) => payable(run, { ...cost, options: { ...cost.options, excludeSource: true } })) : run.host.hasTempo(run.actorId);
      if (op.options?.operation === "topDeckHandAttackAsCost") return handOfType(run, "Attack").length >= op.options.amount;
      if (op.options?.operation === "exhaustChosenEquipmentAsCost") return run.host.readyItems(run.actorId, op.options.type, op.options.hands).length >= (op.amount ?? 1);
      if (op.options?.operation === "returnDiscardToHand") return returnCandidates(run, op.options).length >= (op.options.min ?? op.options.amount);
      if (op.options?.operation === "readyChosenEquipment") return run.host.exhaustedItems(run.actorId, op.options.type).length > 0;
      if (op.options?.operation === "destroyRecordedBlockingDefense") return recordedBlockers(run).length > 0;
      if (op.options?.operation === "revealFromHand") return revealGroups(run, op.options).picks >= op.options.amount;
      if (op.options?.operation === "moveDiscardCard") return run.host.cards(run.actorId, "discard").some((card) => isType(card, op.options.type));
      if (op.options?.operation === "discardChosenEquipmentAsCost") return run.host.readyItems(run.actorId, op.options.type).length > 0;
      if (op.options?.operation === "setHandCardAside") return run.host.cards(run.actorId, "hand").some((card) => card.instanceId !== run.sourceId && !run.host.isReserved(card.instanceId) && (!op.options.type || isType(card, op.options.type)));
      if (op.options?.kind === "spendSceneCounter") return run.host.sceneCounter(op.options.key) >= op.options.amount;
      return false;
    default: return false;
  }
}

/** Whether an equipped card's activation would do something now: an "activate" use whose window is open, whose limit
 * is unused, whose conditions hold and whose costs can be paid. Activations that do nothing are not offered. */
export function activationUsable(run, program) {
  return program.some((op) => {
    if (op.trigger !== "activate" || !conditionsPass(run, op.conditions) || !limitOpen(run, op)) return false;
    const costed = op.action === "choice" && (op.options?.handler === "paperfu.optionalCostedUse" || op.options?.resolver === "v3.optionalCostedUse" || op.options?.kind === "optionalGearUse");
    return !costed || (optionalUseOpen(run, op) && (op.options.costs ?? []).every((cost) => payable(run, cost)));
  });
}

/**
 * Whether a Learned Combo may be activated now (Combo policy: validate every target and mandatory payment before
 * spending): each fighter it must choose, each Attack it must play and each mandatory cost is available, and a deck it
 * looks at holds a card. A Combo that could not finish is never started.
 */
export function comboActivationReady(run, program) {
  const ops = program.filter((op) => op.trigger === "activate");
  let targets = run.host.targetableOpponents(run.actorId);
  return ops.length > 0 && ops.every((op, index) => {
    if (!conditionsPass(run, op.conditions) || !limitOpen(run, op)) return false;
    const later = ops.slice(index + 1);
    // The fighter chosen must leave every later choice about that fighter possible (an Armor of theirs to name).
    if (isTargetSelect(op.options)) { targets = targetCandidates(run, op.options, later); return targets.length > 0; }
    if (isOpposingEquipmentSelect(op.options)) return fighterChoices(run, op.options.owner, targets).some((id) => run.host.opposingEquipment(run, id, op.options.filter).length > 0);
    // Costs paid together (a discard of each printed type), and a return the Combo must make to finish.
    if (op.options?.kind === "atomicCost" || (op.options?.operation === "returnDiscardToHand" && !op.options.optional)) return payable(run, op);
    // A card the Combo replays must be one it can replay now.
    if (isBlockedAttackSelect(op.options)) return replayableAmong(run, run.host.whollyBlockedAttacksThisTurn(run.actorId), op.options.bind, later).length > 0;
    // Every card select of the Combo is judged together, by the first (with what the rest of the program needs).
    if (isCardSelect(op.options)) return ops.slice(0, index).some((earlier) => isCardSelect(earlier.options)) || selectionsPossible(run, ops.slice(index).filter((later) => isCardSelect(later.options)), boundIds(run), later);
    if (isStatusSelect(op.options)) return op.options.allowedStatuses.some((status) => run.host.statusStacks(run.actorId, status) > 0);
    if (isSnapshot(op.options) && !snapshotSource(op.options)) return snapshotFact(run, op.options) >= op.options.min;
    // The Attack is judged as it will be played: after the Combo's own earlier removal of your Stapled, if it prints one.
    const unstapled = ops.slice(0, index).some((earlier) => earlier.action === "removeStatus" && (earlier.target ?? "self") === "self" && earlier.status === "Stapled");
    if (isReplay(op.options)) return true; // judged with the select that chose the card (replayableAmong)
    if (op.options?.operation === "playPhysicalAttack" && isReversalPlay(op.options)) {
      // The Reversal this Combo makes: after a Defense of the printed tag, against the attacker it Blocked.
      const tag = op.options.requiresEnablingDefenseTag;
      if (tag && !run.ctx.defenseCard?.tags?.includes(tag)) return false;
      const attacker = run.bindings?.fighters?.[op.options.targetBind];
      return attacker !== undefined && run.host.comboAttackCandidates(run, op.options.filter ?? {}, attacker, { reversal: true }).length > 0;
    }
    if (op.options?.operation === "playPhysicalAttack") return targets.some((target) => run.host.comboAttackCandidates(run, op.options.filter ?? {}, target, { ignoreStapled: unstapled, anyZone: grantsAnyZone(op.options.program) }).length > 0);
    // The Defense this Combo commits: a legal one for the strike that asks for it (and Tempo it may spend, where printed).
    if (isDefenseCommit(op.options)) return run.host.comboDefenseCandidates(run, op.options).length > 0;
    if (op.options?.operation === "procurementSwap") return true; // judged with the selects that chose both Weapons
    // A cost, and anything the Combo must be able to do to finish (ready one of your exhausted items), is checked first.
    if (["cost", "mandatoryCost"].includes(op.options?.role) || ["exhaustChosenEquipmentAsCost", "readyChosenEquipment"].includes(op.options?.operation)) return payable(run, op);
    if (op.action === "inspect") return run.host.cards(run.actorId, "deck").length > 0;
    return true;
  });
}

/** The fighters a choice about a named fighter may concern: the recorded attacker, or the targets still possible. */
const fighterChoices = (run, name, targets) => run.bindings?.fighters?.[name] !== undefined ? [run.bindings.fighters[name]] : name === "target" ? targets : [];

/** What a snapshot of a fact counts now ("per free Hand"). */
function snapshotFact(run, options) {
  if (options.formula === "freeHands(self)") return run.host.freeHands(run.actorId);
  return 0;
}

/** Cards a select may bind for a later replay of that card: only those the replay could legally play now. */
function replayableAmong(run, cards, bind, later) {
  const replay = later.find((op) => isReplay(op.options) && op.options.sourceBind === bind);
  return replay ? cards.filter((card) => run.host.replayZones(run, card.instanceId, replay.options).length > 0) : cards;
}

/**
 * Whether a scene event would do something now (the manual action of the current Location is offered only then): an
 * operation whose conditions hold, whose limit is unused and, for a labelled choice, with an option that can be taken.
 */
export function eventActionUsable(run, program) {
  return program.some((op) => conditionsPass(run, op.conditions) && limitOpen(run, op) && (!labelledOptions(op) || choiceOptions(run, op).length > 0));
}

/** Whether a use already offered could still be paid: its limit unused and every cost payable (the window was judged
 * when it was offered). */
export function offeredUseStillPayable(run, op) {
  return limitOpen(run, op) && (op.options?.costs ?? []).every((cost) => payable(run, cost));
}

/** Whether an optional costed use could be taken now: conditions, limit, window, eligibility and every cost. */
export function costedUseOpen(run, op) {
  return conditionsPass(run, op.conditions) && limitOpen(run, op) && optionalUseOpen(run, op) && (op.options?.costs ?? []).every((cost) => payable(run, cost));
}

/** The options of a labelled choice that can be taken now: their conditions hold, their costs can be paid and, for a
 * wash-off, the fighter has the status to wash off. */
export function choiceOptions(run, op) {
  const labelled = labelledOptions(op);
  if (!labelled) return [];
  return labelled.map((option, index) => ({ index, option })).filter(({ option }) => conditionsPass(run, option.conditions) && (option.costs ?? []).every((cost) => payable(run, cost)) && !washesOffMissingStatus(run, option));
}

/** "Remove X from yourself" offered as a choice: only statuses the fighter actually has are offered (owner ruling,
 * decision 226, for players and bots alike). An option that only removes the actor's own statuses is a wash-off. */
function washesOffMissingStatus(run, option) {
  const effects = option.effects ?? [];
  const washOff = effects.length > 0 && effects.every((effect) => effect.action === "removeStatus" && (effect.target ?? "self") === "self" && typeof effect.status === "string");
  return washOff && effects.some((effect) => run.host.statusStacks(run.actorId, effect.status) <= 0);
}

/** Mandatory costs a play needs before it may be played (Kata preflight): every cost in its onPlay costs. */
export function preflightPasses(run, program) { return preflightFailure(run, program) === null; }

/**
 * Why a play fails its preflight (the same checks as preflightPasses): "cost" when a mandatory cost cannot be paid,
 * "condition" when a "play only if" requirement does not hold, or null when the play may go ahead. Read-only.
 */
export function preflightFailure(run, program) {
  const costs = [];
  const collect = (op) => {
    if (op.trigger !== undefined && op.trigger !== run.trigger) return;
    if (op.action === "conditional" && (op.options?.preflightMandatoryCosts || op.options?.preflightMandatoryCostsAndSelections) && conditionsPass(run, op.conditions)) {
      for (const condition of op.options.requiredPlayConditions ?? []) required.push(condition);
      [].concat(op.then ?? []).forEach((child) => collect({ ...child, trigger: run.trigger }));
    }
    const optional = op.options?.optional === true || op.options?.failure === "skipBranch";
    if (["discard", "destroyJunk", "bottomDeck"].includes(op.action) && ["cost", "mandatoryCost"].includes(op.options?.role) && !optional) costs.push(op);
    // "Do X: Y" with X printed as a cost: a play that cannot pay it is not a legal play.
    if (["discard", "destroyJunk", "bottomDeck", "removeStatus", "loseHP"].includes(op.action) && op.options?.cost === true && op.target !== "source" && !optional) costs.push(op);
    if (op.action === "choice" && op.options?.kind === "selectCards" && op.options.role === "cost" && op.options.mandatory) costs.push(op);
    if (op.action === "choice" && op.options?.kind === "atomicCost" && op.options.mandatory) costs.push(op);
    if (op.action === "choice" && ["topDeckHandAttackAsCost", "exhaustChosenEquipmentAsCost"].includes(op.options?.operation)) costs.push(op);
    // "Play only if ...": the conditional's conditions must hold for the card to be played.
    if (op.action === "conditional" && op.options?.playRequirement) required.push({ conditions: op.conditions });
    // "Apply X" that must be a legal application before the card may be played (Laminate's reapplication lock).
    if (op.action === "applyStatus" && op.options?.requireLegalApplicationAtPreflight) required.push({ status: op });
    for (const child of [].concat(op.then ?? [])) if (["discard", "bottomDeck", "destroyJunk"].includes(op.action)) collect({ ...child, trigger: run.trigger });
  };
  const required = [];
  program.forEach(collect);
  if (!costs.every((op) => payable(run, op))) return "cost";
  const holds = (condition) => condition.conditions ? conditionsPass(run, condition.conditions) : condition.status ? run.host.statusApplicable(targetId(run, condition.status.target), condition.status.status) : run.host.yellFact(run.actorId, condition.kind);
  return required.every(holds) ? null : "condition";
}

function cardRequest(run, op, candidates, count, prompt) {
  return { kind: "cards", actorId: run.actorId, prompt, min: op.options?.upToAvailable || op.options?.ifAble ? Math.min(count, candidates.length) : count, max: count, cards: candidates.map((card) => card.instanceId) };
}

/**
 * Runs the operations of `program` whose trigger is `trigger`. Returns { done: true } or { done: false, continuation }
 * when a choice is waiting; pass the continuation and the answer to resume().
 * run: { host, actorId, sourceId, catalogId, ctx, actionKey }
 */
export function runTrigger(base, program, trigger) {
  const run = { bindings: {}, ...base, trigger };
  const queue = program.filter((op) => op.trigger === trigger).map((op) => ({ t: "op", op }));
  return drain(run, queue);
}

/** Continue a suspended run with the chosen answer (an option index, or a list of card instance IDs). */
export function resume(base, continuation, answer) {
  const run = { ...base, bindings: continuation.bindings, trigger: continuation.trigger, actionKey: continuation.actionKey, sourceId: continuation.sourceId, catalogId: continuation.catalogId, actorId: continuation.actorId };
  const queue = continuation.queue.map((task) => ({ ...task }));
  queue[0] = { ...queue[0], answer };
  return drain(run, queue);
}

/** Run a list of operations as they stand (an effect registered for later fires its stored operations). */
export function runOps(base, ops) {
  const run = { bindings: {}, ...base };
  return drain(run, [].concat(ops ?? []).map((op) => ({ t: "op", op })));
}

function drain(run, queue) {
  while (queue.length) {
    const task = queue.shift();
    const outcome = step(run, task, queue);
    if (outcome === PENDING) {
      // The strike's facts (zone, damage, role) travel with a waiting choice, so its effects still know the strike; so do
      // a scene event's (which event, how many Junk), so a Location's later effects still answer the same event.
      // (A Learned Combo answering a strike's Defense window keeps that window: the Defense it commits answers it.)
      const strike = Object.fromEntries(["zone", "damage", "role", "blocked", "locationEvent", "junkCount", "defenseWindow"].filter((key) => run.ctx?.[key] !== undefined).map((key) => [key, run.ctx[key]]));
      // Which Attack it answers (a change to that strike still lands once the choice is answered), the cards of the event
      // it answers (the resolved Attack, the Defense that Blocked) and the card of a scene event (the card just bought),
      // by instance; a run resumed from an earlier answer already holds them by instance, and a second question keeps them.
      for (const field of ["attackCard", "resolvedCard", "defenseCard", "eventCard"]) {
        const id = run.ctx?.[field]?.instanceId ?? run.ctx?.[`${field}Id`];
        if (id) strike[`${field}Id`] = id;
      }
      return { done: false, performed: run.performed ?? 0, continuation: structuredClone({ queue: [task, ...queue], bindings: run.bindings, trigger: run.trigger, actionKey: run.actionKey, sourceId: run.sourceId, catalogId: run.catalogId, actorId: run.actorId, request: task.request, strike }) };
    }
  }
  // `performed`: how many of the program's operations (other than a conditional's test) passed their conditions and
  // limits and happened in this run.
  return { done: true, performed: run.performed ?? 0 };
}

/** Remember what a cost paid, by name, for what the card reads next (this run, and the host for later in the strike). */
function remember(run, name, cards) {
  const paid = cards.map((card) => ({ catalogId: card.catalogId, designType: card.designType, subtype: card.subtype, cardType: card.cardType, tags: card.tags, stats: card.stats }));
  run.bindings.paid = { ...(run.bindings.paid ?? {}), [name]: paid };
  run.host.rememberPaid?.(run, name, paid);
}

/** Ask the host; a waiting answer marks the task so the run suspends on it. */
function ask(run, task, request) {
  if (task.answer !== undefined) { const answer = task.answer; delete task.answer; return answer; }
  const answer = run.host.choose(run, request);
  if (answer === PENDING) { task.request = request; return PENDING; }
  return answer;
}

/** selectAndMove / revealAndReserveHandCard. As a chosen option's cost the move is required; on its own it is "you may". */
function cardResolverStep(run, task, op) {
  const { host } = run;
  const options = op.options;
  const required = Boolean(task.cost);
  const candidates = resolverCandidates(run, op);
  if (options.resolver === "revealAndReserveHandCard") {
    // One pick per printed type (Attack, then Defense), else the printed count from the filtered cards.
    const slots = options.exactTypes ?? Array.from({ length: op.amount }, () => null);
    task.revealed ??= [];
    while (task.revealed.length < slots.length) {
      const type = slots[task.revealed.length];
      const pool = candidates.filter((card) => !task.revealed.includes(card.instanceId) && (!type || isType(card, type)));
      if (!pool.length) return false;
      const answer = pool.length === 1 && required ? [pool[0].instanceId] : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: type ? `Reveal ${type === "Attack" ? "an" : "a"} ${type}` : "Reveal", min: required ? 1 : 0, max: 1, cards: pool.map((card) => card.instanceId) });
      if (answer === PENDING) return PENDING;
      const picked = [].concat(answer).find((id) => pool.some((card) => card.instanceId === id));
      if (!picked) return false;
      task.revealed.push(picked);
    }
    host.reserve(run, task.revealed);
    return true;
  }
  if (!candidates.length) return false;
  const owner = op.target === "opponent" ? opponentId(run) : run.actorId;
  const answer = options.from === "source" ? [candidates[0].instanceId]
    : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: options.to === "sourceEscrow" ? "Set aside until after this turn's Hide draw" : options.to === "deckBottom" ? "Put on the bottom of the deck" : "Put on top of the deck", min: required ? 1 : 0, max: 1, cards: candidates.map((card) => card.instanceId) });
  if (answer === PENDING) return PENDING;
  const picked = [].concat(answer).filter((id) => candidates.some((card) => card.instanceId === id)).slice(0, 1);
  if (!picked.length) return false;
  host.moveCard(run, owner, picked[0], options.from, options.to);
  return true;
}

// ---------- Learned Combo choices (engine/combos/combo-programs.mjs) ----------

/** The fighters a target select may choose: conscious, legally targetable opponents with every status it prints, able to
 * take the status it names (Laminate's reapplication lock included). */
function targetCandidates(run, options, later = []) {
  const { withStatuses = [], canTakeStatus } = options?.filter ?? {};
  // A later choice of one of this fighter's equipped cards ("1 of the target's Armor protecting Mid") must be possible.
  const theirs = later.filter((op) => isOpposingEquipmentSelect(op.options) && op.options.owner === options.bind);
  return run.host.targetableOpponents(run.actorId).filter((id) => withStatuses.every((name) => run.host.statusStacks(id, name) > 0)
    && (!canTakeStatus || (run.host.statusApplicable(id, canTakeStatus) && run.host.canGainStatus(id, canTakeStatus)))
    && theirs.every((op) => run.host.opposingEquipment(run, id, op.options.filter).length > 0));
}

/** "Choose a conscious, legally targetable opposing active fighter": bound by name for what follows. */
function selectTarget(run, task, op, queue = []) {
  const candidates = targetCandidates(run, op.options, queue.filter((next) => next.t === "op").map((next) => next.op));
  if (!candidates.length) return null;
  const picked = candidates.length === 1 ? 0 : ask(run, task, { kind: "option", actorId: run.actorId, prompt: "Choose the fighter", options: candidates.map((id, index) => ({ index, label: run.host.fighterName(id) })) });
  if (picked === PENDING) return PENDING;
  run.bindings.fighters = { ...(run.bindings.fighters ?? {}), [op.options.bind]: candidates[picked] ?? candidates[0] };
  return null;
}

/** Choose one of these cards, bound by name for what follows (a move of "that card"). */
function selectCards(run, task, op, candidates) {
  if (!candidates.length) return null;
  const answer = candidates.length === 1 ? [candidates[0].instanceId] : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: "Choose 1", min: 1, max: 1, cards: candidates.map((card) => card.instanceId) });
  if (answer === PENDING) return PENDING;
  const picked = candidates.find((card) => [].concat(answer).includes(card.instanceId)) ?? candidates[0];
  run.bindings.cards = { ...(run.bindings.cards ?? {}), [op.options.bind]: [picked.instanceId] };
  return null;
}

/** The cards of a type a return may take from your discard pile (never the card resolving; an exact numeric printed
 * Power, or at most a printed Power, where the card prints one). */
function returnCandidates(run, options) {
  const power = (card) => Number(card.stats?.["Attack Power"]);
  return run.host.cards(run.actorId, "discard").filter((card) => isType(card, options.cardType) && (!options.otherThanSource || card.instanceId !== run.sourceId)
    && (options.printedPower === undefined || power(card) === options.printedPower) && (options.printedPowerAtMost === undefined || (Number.isFinite(power(card)) && power(card) <= options.printedPowerAtMost)));
}

/** The cards a select of this run bound under a name, in the order chosen. */
const boundCards = (run, name) => run.bindings.cards?.[name] ?? [];
/** A count bound earlier: a snapshot, or the stacks a removal actually removed. */
const boundCount = (run, name) => run.bindings.counts?.[name] ?? run.bindings.removedCounts?.[name] ?? 0;

/** Every card a select of this run has already bound (a later select never takes the same instance). */
const boundIds = (run) => new Set(Object.values(run.bindings.cards ?? {}).flat());
/**
 * Whether these card selects can all be made together, each taking its printed minimum of distinct cards not already
 * taken (a card tagged both Hand and Kick fills one of "1 Hand Attack and 1 different Kick", never both), leaving what
 * the rest of the program (`later`) needs: an Attack to play from what stays in hand, a card it can replay, a swap it
 * can legally make.
 */
function selectionsPossible(run, selects, taken = boundIds(run), later = [], chosen = { ...(run.bindings.cards ?? {}) }) {
  if (!selects.length) return laterStillPossible(run, later, taken, chosen);
  const [first, ...rest] = selects;
  const pool = replayableAmong(run, run.host.selectableCards(run, first.options).filter((card) => !taken.has(card.instanceId)), first.options.bind, later);
  const pick = (cards) => selectionsPossible(run, rest, new Set([...taken, ...cards.map((card) => card.instanceId)]), later, { ...chosen, [first.options.bind]: cards.map((card) => card.instanceId) });
  if (first.options.min > 1) return pool.length >= first.options.min && pick(pool.slice(0, first.options.min));
  return pool.some((card) => pick([card]));
}
/** What the operations after a Combo's choices still need once those cards are taken. */
function laterStillPossible(run, later, taken, chosen) {
  return later.every((op) => {
    const options = op.options ?? {};
    if (options.operation === "procurementSwap") return Boolean(chosen[options.oldBind]?.[0] && chosen[options.boughtBind]?.[0]) && run.host.procurementLegal(run, chosen[options.oldBind][0], chosen[options.boughtBind][0]);
    if (options.operation !== "playPhysicalAttack" || isReplay(options) || options.from !== "hand") return true;
    const reversal = isReversalPlay(options);
    const bound = run.bindings.fighters?.[options.targetBind];
    const fighters = bound !== undefined ? [bound] : run.host.targetableOpponents(run.actorId);
    return fighters.some((target) => run.host.comboAttackCandidates(run, options.filter ?? {}, target, { anyZone: grantsAnyZone(options.program), reversal, excluding: [...taken] }).length > 0);
  });
}

/** "Choose 1 (to 3) of your own cards": the player picks within the printed minimum and maximum, among the cards that
 * leave every later choice of the same Combo, and what it then does with them, still possible. */
function selectOwnCards(run, task, op, queue) {
  const { min, max } = op.options;
  const laterOps = queue.filter((next) => next.t === "op").map((next) => next.op);
  const later = laterOps.filter((next) => isCardSelect(next.options));
  const taken = boundIds(run);
  const candidates = replayableAmong(run, run.host.selectableCards(run, op.options), op.options.bind, laterOps)
    .filter((card) => !taken.has(card.instanceId) && selectionsPossible(run, later, new Set([...taken, card.instanceId]), laterOps, { ...(run.bindings.cards ?? {}), [op.options.bind]: [card.instanceId] }));
  if (candidates.length < min) return null;
  const most = Math.min(max, candidates.length);
  const answer = candidates.length === min ? candidates.map((card) => card.instanceId) : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: min === most ? `Choose ${min}` : `Choose ${min} to ${most}`, min, max: most, cards: candidates.map((card) => card.instanceId), prefer: "max" });
  if (answer === PENDING) return PENDING;
  const picked = [].concat(answer).filter((id) => candidates.some((card) => card.instanceId === id)).slice(0, most);
  run.bindings.cards = { ...(run.bindings.cards ?? {}), [op.options.bind]: picked.length >= min ? picked : candidates.slice(0, min).map((card) => card.instanceId) };
  return null;
}

/** "1 chosen negative status from your fighter": only statuses the fighter has are offered (decision 226). */
function selectOwnStatus(run, task, op) {
  const present = op.options.allowedStatuses.filter((status) => run.host.statusStacks(run.actorId, status) > 0);
  if (!present.length) return null;
  const picked = present.length === 1 ? 0 : ask(run, task, { kind: "option", actorId: run.actorId, prompt: "Remove which status?", options: present.map((status, index) => ({ index, label: `Remove ${status}` })) });
  if (picked === PENDING) return PENDING;
  run.bindings.statuses = { ...(run.bindings.statuses ?? {}), [op.options.bind]: present[picked] ?? present[0] };
  return null;
}

/** "That many" (cards a select bound), "their summed printed Power" or "per free Hand", within the printed minimum and
 * maximum. */
function snapshotCount(run, options) {
  const bound = () => boundCards(run, snapshotSource(options)).map((id) => run.host.findCard(run.actorId, id)).filter(Boolean);
  const value = { count: () => bound().length, printedPower: () => bound().reduce((total, card) => total + (Number(card.stats?.["Attack Power"]) || 0), 0) }[snapshotKind(options)]?.() ?? snapshotFact(run, options);
  run.bindings.counts = { ...(run.bindings.counts ?? {}), [options.bind]: Math.min(options.max, Math.max(options.min, value)) };
}

/** "Choose 1 of the target's equipped Armor protecting Mid": one card that named fighter has equipped, chosen by the
 * Combo's player and bound for what follows. */
function selectOpposingEquipment(run, task, op) {
  const owner = run.bindings.fighters?.[op.options.owner];
  const candidates = owner === undefined ? [] : run.host.opposingEquipment(run, owner, op.options.filter);
  if (!candidates.length) return null;
  const answer = candidates.length === 1 ? [candidates[0].instanceId] : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: `Choose 1 of ${run.host.fighterName(owner)}'s equipped cards`, min: 1, max: 1, cards: candidates.map((card) => card.instanceId) });
  if (answer === PENDING) return PENDING;
  const picked = candidates.find((card) => [].concat(answer).includes(card.instanceId)) ?? candidates[0];
  run.bindings.cards = { ...(run.bindings.cards ?? {}), [op.options.bind]: [picked.instanceId] };
  return null;
}

/** "Discard 1 of your equipped Armor covering that zone, of your choice" (the struck fighter, as themselves). */
function discardOwnEquipped(run, task, op) {
  const candidates = run.host.ownEquipmentCovering(run.actorId, op.options.filter, run.ctx.zone);
  const count = Math.min(op.options.amount, candidates.length);
  if (!count) return null;
  const answer = candidates.length === count ? candidates.map((card) => card.instanceId) : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: `Discard ${count} of your equipped cards`, min: count, max: count, cards: candidates.map((card) => card.instanceId) });
  if (answer === PENDING) return PENDING;
  const picked = [].concat(answer).filter((id) => candidates.some((card) => card.instanceId === id)).slice(0, count);
  run.host.discardOpposingEquipment(run, run.actorId, picked.length ? picked : candidates.slice(0, count).map((card) => card.instanceId));
  return null;
}

/** What a Combo does with what it chose (engine/combos/combo-programs.mjs, boundOperationReasons). */
const BOUND_DESTINATIONS = { bottomDeck: "deckBottom", discard: "discard" };
function runBoundOperation(run, op) {
  const { host } = run;
  const options = op.options;
  if (op.action === "destroyJunk") { host.destroyJunk(run.actorId, boundCards(run, options.bind)); return; }
  if (BOUND_DESTINATIONS[op.action]) { host.moveBoundCards(run, boundCards(run, options.bind), BOUND_DESTINATIONS[op.action]); return; }
  if (op.action === "exhaustSource") { for (const id of boundCards(run, options.bind)) host.exhaustItem(run, id, options.naturalWear); return; }
  if (op.action === "draw") { host.draw(run.actorId, formulaAmount(run, options)); return; }
  if (op.action === "applyStatus") {
    const stacks = Math.min(options.maxApplied, boundCount(run, options.amountFrom));
    if (stacks > 0) host.applyStatus(run, targetId(run, op.target), op.status, stacks, {});
    return;
  }
  if (op.action === "removeStatus") { const status = run.bindings.statuses?.[options.statusFrom]; if (status) host.removeStatus(run, run.actorId, status, "all"); }
}

/** Play one actual Attack from hand against the bound fighter; its riders change that Attack only. */
function playPhysicalAttack(run, task, op) {
  const options = op.options;
  const target = run.bindings.fighters?.[options.targetBind];
  if (target === undefined) return null;
  const reversal = isReversalPlay(options);
  const candidates = run.host.comboAttackCandidates(run, options.filter ?? {}, target, { anyZone: grantsAnyZone(options.program), reversal });
  if (!candidates.length) return null;
  const answer = candidates.length === 1 ? [candidates[0].instanceId] : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: reversal ? "Reverse with which Attack?" : "Play which Attack?", min: 1, max: 1, cards: candidates.map((card) => card.instanceId) });
  if (answer === PENDING) return PENDING;
  const card = candidates.find((entry) => [].concat(answer).includes(entry.instanceId)) ?? candidates[0];
  run.host.playComboAttack(run, card.instanceId, { targetId: target, zone: options.declaredZone ?? null, riders: options.program ?? [], bindings: { removedCounts: run.bindings.removedCounts ?? {}, counts: run.bindings.counts ?? {}, fighters: run.bindings.fighters, cards: run.bindings.cards }, reversal });
  return null;
}

/** Replay the card a select bound, from the play area, at the fighter its recorded Attack targeted when declared, in its
 * recorded zone (or, where printed, another legal zone the player chooses as it is declared). */
function replayAttack(run, task, op) {
  const [cardId] = boundCards(run, op.options.sourceBind);
  if (!cardId || !run.host.replayZones(run, cardId, op.options).length) return null;
  run.host.replayComboAttack(run, cardId, { options: op.options, riders: op.options.program ?? [], bindings: { removedCounts: run.bindings.removedCounts ?? {}, counts: run.bindings.counts ?? {}, fighters: run.bindings.fighters, cards: run.bindings.cards } });
  return null;
}

/** Commit one legal Defense from hand for the strike asking for it, with the Combo's riders on that Defense. */
function commitDefense(run, task, op) {
  const candidates = run.host.comboDefenseCandidates(run, op.options);
  if (!candidates.length) return null;
  const answer = candidates.length === 1 ? [candidates[0].instanceId] : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: "Defend with which card?", min: 1, max: 1, cards: candidates.map((card) => card.instanceId) });
  if (answer === PENDING) return PENDING;
  const card = candidates.find((entry) => [].concat(answer).includes(entry.instanceId)) ?? candidates[0];
  run.host.commitComboDefense(run, card.instanceId, { riders: op.options.program ?? [], bindings: { counts: run.bindings.counts ?? {}, fighters: run.bindings.fighters, cards: run.bindings.cards } });
  return null;
}

/** "N + a count bound earlier", within its printed minimum and maximum. */
function formulaAmount(run, options) {
  const { base, bound } = formulaParts(options.amountFormula);
  return Math.min(options.max, Math.max(options.min, base + boundCount(run, bound)));
}

/**
 * Every printed operation the interpreter has carried out, as "catalogId|operation" (for the card trials' audit of
 * effects that never happen). Keyed by content, so an operation resumed from a saved continuation still counts.
 */
export const executedOps = new Set();
export const operationKey = (catalogId, op) => `${catalogId}|${JSON.stringify(op)}`;

/** A change printed for some strikes of its Attack ("only the second strike"; a first-strike benefit never repeats)
 * applies on those strikes only; the strike is the event's (1 for a single-strike Attack). */
const onPrintedStrike = (run, op) => !Array.isArray(op.options?.strikeOrdinals) || op.options.strikeOrdinals.includes(run.ctx.strike ?? 1);

function step(run, task, queue) {
  if (task.t === "spend") { spendLimit(run, task.op); return null; }
  const op = task.op;
  // "Draw after combat" with a condition or a limit: both are judged once the strike is over (Blocked? Hit?).
  if (task.t === "op" && !task.checked && op.duration === "afterCombat" && ["draw", "gainFocus"].includes(op.action) && run.ctx.attackCard && (op.conditions?.length || op.limit)) {
    run.host.afterStrike(run, () => {
      const later = { ...run, ctx: { ...run.ctx, ...run.host.strikeOutcome() } };
      if (!conditionsPass(later, op.conditions) || !limitOpen(later, op)) return;
      executedOps.add(operationKey(run.catalogId, op));
      if (op.action === "draw") run.host.draw(run.actorId, op.amount ?? 1); else run.host.gainFocus(run, op.amount, { printed: false });
      spendLimit(later, op);
    });
    return null;
  }
  if (task.t === "op" && !task.checked) {
    // A conditional's conditions pick its branch; on any other operation they decide whether it happens at all.
    if (op.action === "conditional") task.branchPass = conditionsPass(run, op.conditions);
    else if (!conditionsPass(run, op.conditions)) return null;
    if (!limitOpen(run, op)) return null;
    task.checked = true;
  }
  if (task.t === "op") {
    executedOps.add(operationKey(run.catalogId, op));
    if (op.action !== "conditional") run.performed = (run.performed ?? 0) + 1;
  }
  const { host } = run;
  const amount = op.amount ?? 1;
  const after = (tasks) => queue.unshift(...tasks);
  if (op.action !== "choice" && boundOperationReasons(op)) {
    runBoundOperation(run, op);
    after([].concat(op.then ?? []).map((child) => ({ t: "op", op: child })));
    if (task.t === "op" && op.limit) spendLimit(run, op);
    return null;
  }
  switch (op.action) {
    case "conditional": {
      if (op.options?.procedure === "forgoNormalReversalFromThisBlock") { host.forgoBlockReversal(run); return null; }
      // A host procedure (a strike procedure, or a Boss host's): the host performs it (one the Boss host's own loops
      // already perform needs nothing more).
      if (op.options?.procedure) { host.performProcedure?.(run, op.options); return null; }
      const branch = [].concat((task.branchPass ?? true) ? op.then ?? [] : op.else ?? []);
      after([...branch.map((child) => ({ t: "op", op: child })), ...(op.limit && branch.length ? [{ t: "spend", op }] : [])]);
      return null;
    }
    case "choice": {
      if (op.options?.operation === "returnSourceToSupply") { host.returnSourceToSupply(run); break; }
      if (isTargetSelect(op.options)) { if (selectTarget(run, task, op, queue) === PENDING) return PENDING; break; }
      // "Whose every strike was Blocked": no actual HP loss from it (decision 226), not only a Defense card's Block.
      if (isBlockedAttackSelect(op.options)) { if (selectCards(run, task, op, replayableAmong(run, host.whollyBlockedAttacksThisTurn(run.actorId), op.options.bind, queue.filter((next) => next.t === "op").map((next) => next.op))) === PENDING) return PENDING; break; }
      if (isCardSelect(op.options)) { if (selectOwnCards(run, task, op, queue) === PENDING) return PENDING; break; }
      if (isOpposingEquipmentSelect(op.options)) { if (selectOpposingEquipment(run, task, op) === PENDING) return PENDING; break; }
      if (isStatusSelect(op.options)) { if (selectOwnStatus(run, task, op) === PENDING) return PENDING; break; }
      if (isSnapshot(op.options)) { snapshotCount(run, op.options); break; }
      if (isOpposingEquipmentReturn(op.options)) { host.returnOpposingEquipment(run, run.bindings.fighters?.[equipmentOwnerName(op.options.from)], boundCards(run, op.options.bind)); break; }
      if (op.options?.operation === "moveCards" && op.options.bind !== undefined) { host.moveBoundCards(run, boundCards(run, op.options.bind), op.options.to); break; }
      if (isReplay(op.options)) { if (replayAttack(run, task, op) === PENDING) return PENDING; break; }
      if (op.options?.operation === "playPhysicalAttack") { if (playPhysicalAttack(run, task, op) === PENDING) return PENDING; break; }
      if (isDefenseCommit(op.options)) { if (commitDefense(run, task, op) === PENDING) return PENDING; break; }
      // Riders on the Combo's own Attack that act on its side: no Weapon ATK of its own, one named Armor ignored.
      if (selfRiderOperation(op) === "suppressOwnWeaponAttackBonus") { host.adjustStrike(run, { noOwnWeaponAttack: true }); break; }
      if (selfRiderOperation(op) === "ignoreChosenArmor") { host.adjustStrike(run, { ignoreArmor: boundCards(run, op.options.armorBind) }); break; }
      // "If that strike Hits, discard that same Armor if still equipped" (on the fighter that strike hit).
      if (op.options?.operation === "discardChosenArmorOnFirstHit") { host.discardOpposingEquipment(run, run.bindings.fighters?.target ?? targetId(run, "opponent"), boundCards(run, op.options.armorBind)); break; }
      // "The defender discards 1 of their equipped Armor covering that zone, of their choice": they choose, as themselves.
      if (op.options?.operation === "defenderDiscardsEquipped") { host.actAsFighter(run, targetId(run, "opponent"), [{ trigger: op.trigger, action: "choice", target: "self", options: { operation: "discardOwnEquipped", filter: op.options.filter, amount: op.options.amount } }]); break; }
      if (op.options?.operation === "discardOwnEquipped") { if (discardOwnEquipped(run, task, op) === PENDING) return PENDING; break; }
      if (op.options?.operation === "procurementSwap") { host.procurementSwap(run, boundCards(run, op.options.oldBind)[0], boundCards(run, op.options.boughtBind)[0]); break; }
      if (op.options?.operation === "revealAndReserve") { host.reserve(run, boundCards(run, op.options.bind)); break; }
      if (op.options?.operation === "endAttacks") { host.restrictActions(run, { actions: ["playAttack"], expires: "thisTurnEnd" }); break; }
      if (op.options?.kind === "revealHand") {
        const hand = host.cards(run.actorId, "hand").filter((card) => card.instanceId !== run.sourceId);
        run.bindings.snapshots = { ...(run.bindings.snapshots ?? {}), [op.options.bindSnapshot]: hand.map((card) => ({ catalogId: card.catalogId, designType: card.designType, subtype: card.subtype, cardType: card.cardType, tags: card.tags, stats: card.stats })) };
        host.revealHand(run, hand.map((card) => card.instanceId));
        break;
      }
      if (op.options?.operation === "chooseMode") {
        // "Choose one", each mode a list of effects; what follows (op.then) runs after the chosen mode.
        const modes = op.options.modes.map((mode, index) => ({ index, mode }));
        const picked = ask(run, task, { kind: "option", actorId: run.actorId, prompt: "Choose one", options: modes.map(({ index, mode }) => ({ index, label: describeOps(mode.effects) })) });
        if (picked === PENDING) return PENDING;
        const chosen = modes.find(({ index }) => index === picked) ?? modes[0];
        after([...chosen.mode.effects.map((child) => ({ t: "op", op: child })), ...[].concat(op.then ?? []).map((child) => ({ t: "op", op: child }))]);
        break;
      }
      if (op.options?.operation === "returnDiscardToHand") {
        const options = op.options;
        // otherThanSource: never the card resolving; printedPower: an Attack printing exactly that numeric Power.
        const candidates = returnCandidates(run, options);
        const count = Math.min(options.amount, candidates.length);
        if (!count) return null;
        const least = options.optional ? 0 : Math.min(options.min ?? count, count);
        const answer = ask(run, task, { kind: "cards", actorId: run.actorId, prompt: least === count ? `Return ${count} ${options.cardType} to your hand` : `Return up to ${count} ${options.cardType} to your hand`, min: least, max: count, cards: candidates.map((card) => card.instanceId), prefer: "max" });
        if (answer === PENDING) return PENDING;
        const picked = [].concat(answer).filter((id) => candidates.some((card) => card.instanceId === id)).slice(0, count);
        if (!picked.length) return null;
        host.returnToHand(run.actorId, picked);
        break;
      }
      if (op.options?.operation === "moveHandCard") {
        const candidates = host.cards(run.actorId, "hand").filter((card) => card.instanceId !== run.sourceId && !host.isReserved(card.instanceId));
        // The card is picked once; a resumed run asking where it goes keeps that pick.
        if (!task.picked) {
          if (!candidates.length) return null;
          const answer = candidates.length === 1 ? [candidates[0].instanceId] : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: "Put 1 card from your hand on your deck", min: 1, max: 1, cards: candidates.map((card) => card.instanceId) });
          if (answer === PENDING) return PENDING;
          task.picked = [].concat(answer).filter((id) => candidates.some((card) => card.instanceId === id)).slice(0, 1);
        }
        const places = op.options.destinations;
        const place = places.length === 1 ? 0 : ask(run, task, { kind: "option", actorId: run.actorId, prompt: "Where does it go?", options: places.map((where, index) => ({ index, label: where === "deckTop" ? "On top of your deck" : "On the bottom of your deck" })) });
        if (place === PENDING) return PENDING;
        if (task.picked.length) host.moveFromHand(run.actorId, task.picked, places[place] ?? places[0]);
        break;
      }
      if (op.options?.operation === "optionalCost") {
        // "You may pay X to Y": the cost is asked with "none" allowed, and Y follows only when it is paid.
        const cost = op.options.cost;
        after([{ t: "op", op: { ...cost, options: { ...cost.options, optional: true }, then: [...[].concat(cost.then ?? []), ...[].concat(op.then ?? [])] } }]);
        break;
      }
      if (op.options?.operation === "nextKataBonus") { host.nextKataBonus(run, op.options.focus); break; }
      // "Ignore up to N Character DEF for this strike" / "cap this strike's damage at N before Barrier".
      if (op.options?.kind === "ignoreCharacterDefense") { if (!host.adjustStrike(run, { ignoreCharacterDefense: op.options.amount })) return null; break; }
      if (op.options?.kind === "capStrikeDamage") { if (!host.adjustStrike(run, { cap: op.options.cap })) return null; break; }
      // "Ignore up to 2 positive Weapon ATK from one attacking Weapon" / "up to 3 total Weapon ATK" for that strike.
      if (op.options?.kind === "ignoreWeaponAtk") {
        if (op.options.total !== undefined) { if (!host.adjustStrike(run, { ignoreWeaponTotal: op.options.total })) return null; break; }
        const weapons = host.positiveWeapons(opponentId(run), run.actorId);
        if (!weapons.length) return null;
        const answer = weapons.length === 1 ? [weapons[0].instanceId] : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: "Ignore which Weapon?", min: 1, max: 1, cards: weapons.map((card) => card.instanceId) });
        if (answer === PENDING) return PENDING;
        const picked = weapons.find((card) => [].concat(answer).includes(card.instanceId));
        if (!picked || !host.adjustStrike(run, { ignoreWeapon: { id: picked.instanceId, amount: op.options.perWeapon } })) return null;
        break;
      }
      // "Choose 1 contributing Weapon; it gives no ATK bonus against your fighter for the rest of this turn."
      if (op.options?.kind === "suppressWeaponAgainstSelf") {
        const given = host.strikeWeaponBonus(run);
        if (!given.length) return null;
        const answer = given.length === 1 ? [given[0]] : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: "Which Weapon gives you no ATK this turn?", min: 1, max: 1, cards: given });
        if (answer === PENDING) return PENDING;
        const picked = given.find((id) => [].concat(answer).includes(id));
        if (!picked) return null;
        host.suppressWeapon(run, picked);
        break;
      }
      // "Replace your Character ATK with the target's printed Character ATK (maximum N); your Weapons add nothing."
      if (op.options?.kind === "borrowCharacterAttack") { if (!host.borrowCharacterAttack(run, op.options.cap)) return null; break; }
      if (op.options?.operation === "takeDeckBottom") { if (!host.takeDeckBottom(run)) return null; break; }
      // "Return that Punch / that Defense from play or discard": the card of the event this use answers.
      if (op.options?.operation === "moveEventCard") {
        const id = op.options.event === "resolved" ? run.ctx.resolvedCard?.instanceId ?? run.ctx.resolvedCardId : run.ctx.defenseCard?.instanceId ?? run.ctx.defenseCardId;
        const card = id && ["played", "discard"].flatMap((zone) => host.cards(run.actorId, zone)).find((entry) => entry.instanceId === id && !host.equipment(run.actorId).includes(entry));
        if (!card || (op.options.tag && !card.tags?.includes(op.options.tag))) return null;
        host.moveOwnCard(run, card.instanceId, op.options.destination);
        break;
      }
      // "After this strike, ...": the follow-up waits for the strike and reads its outcome (Hit? Blocked?).
      if (op.options?.kind === "afterThisStrike") { host.runAfterStrike(run, [].concat(op.then ?? [])); break; }
      if (op.options?.kind === "powerFromPriorZones") {
        const zones = new Set(host.attackFacts(run.actorId).map((fact) => fact.zone)).size;
        const bonus = Math.min(op.options.max, zones);
        if (bonus > 0) host.modifyAttackPower(run, { target: "source" }, bonus, "strike");
        break;
      }
      if (op.options?.kind === "powerFromPaidWeapon") {
        const [weapon] = run.bindings?.paid?.[op.options.binding] ?? [];
        const bonus = Math.min(op.options.cap, Math.max(0, weapon ? host.printedWeaponBonus(weapon.catalogId) : 0));
        if (bonus > 0) host.modifyAttackPower(run, { target: "source" }, bonus, "strike");
        break;
      }
      // A rider the player's next Attack this Yell takes as it is declared (consumed by that Attack whatever it is).
      if (op.options?.operation === "nextAttackRider") {
        const options = op.options;
        host.addNextAttackRider(run, { power: options.power ?? 0, flow: Boolean(options.flow), unlessZone: options.unlessZone ?? null, exceptZone: options.anyZoneExceptThis ? run.ctx.zone ?? null : undefined,
          requiredZone: options.requiredZone ?? null, requiredTag: options.requiredTag ?? null, alsoZone: options.alsoZone, changedZonePower: options.changedZonePower ?? 0, binding: options.binding ?? null, ...(options.comboRoot ? { comboRoot: true, catalogId: run.catalogId } : {}) });
        break;
      }
      if (op.options?.operation === "nextDefenseRider") { host.addNextDefenseGuard(run, op.options.guard); break; }
      if (op.options?.operation === "reserveBoundCards") { const reserved = boundCards(run, op.options.bind); if (!reserved.length) return null; host.reserveGroup(run, reserved, op.options.release, op.options.keep); break; }
      if (op.options?.operation === "routeBoundCards") {
        const routed = boundCards(run, op.options.bind);
        if (!routed.length) return null;
        const kept = routed.length === 1 ? routed : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: "Keep which one until after your Hide draw? (the others go to the bottom of your deck)", min: 1, max: 1, cards: routed });
        if (kept === PENDING) return PENDING;
        const reserved = [].concat(kept).find((id) => routed.includes(id)) ?? routed[0];
        host.setAside(run, reserved, op.options.release);
        host.moveBoundCards(run, routed.filter((id) => id !== reserved), "deckBottom");
        break;
      }
      if (op.options?.kind === "spendTempoForGuard") {
        const extra = host.spendTempoForGuard(run, op.options.guard);
        if (extra > 0) after([{ t: "op", op: { action: "modifyGuard", target: "source", amount: extra, options: { duration: "currentStrike" } } }]);
        break;
      }
      if (op.options?.operation === "spendReversal") { host.spendReversal(run.actorId); break; }
      if (op.options?.operation === "guardStamp") { if (!run.ctx.zone) return null; host.guardStamp(run, run.ctx.zone, op.options.guard); break; }
      if (op.options?.kind === "inspectDestroyJunk") {
        if (!task.looked) task.looked = host.lookAtTop(run.actorId, op.options.count);
        const seen = task.looked;
        const junk = seen.filter((card) => isType(card, "Junk"));
        const answer = junk.length ? ask(run, task, { kind: "cards", actorId: run.actorId, prompt: "You may destroy 1 Junk", min: 0, max: 1, cards: junk.map((card) => card.instanceId), prefer: "max" }) : [];
        if (answer === PENDING) return PENDING;
        const picked = [].concat(answer).filter((id) => junk.some((card) => card.instanceId === id)).slice(0, 1);
        // The rest go back on top in their original order; a destroyed Junk passes through the hand to be destroyed.
        host.settleLook(run.actorId, seen.map((card) => card.instanceId), picked, "deckTop");
        if (!picked.length) break;
        host.destroyJunk(run.actorId, picked);
        after([].concat(op.then ?? []).map((child) => ({ t: "op", op: child })));
        break;
      }
      if (op.options?.operation === "moveSourceTo") { if (!host.moveSourceTo(run, op.options.destination)) return null; break; }
      // The follow-up waits for the strike this answers (its Block, or its end); it runs with the strike's outcome then.
      if (op.options?.kind === "deferToStrike") { if (!host.deferToStrike(run, op.options.event, [].concat(op.then ?? []))) return null; break; }
      if (op.options?.kind === "directDamageFromAttackPower") {
        const power = Number(run.ctx.attackCard?.stats?.["Attack Power"]);
        if (Number.isFinite(power) && power > 0) host.loseHP(run, opponentId(run), Math.min(op.options.cap, power));
        break;
      }
      if (op.options?.kind === "reflectStrikeLoss") {
        const lost = Number(run.ctx.damage) || 0;
        if (run.ctx.role === "defender" && op.options.values.includes(lost)) host.loseHP(run, opponentId(run), lost);
        break;
      }
      if (op.options?.kind === "preventExactStrikeDamage") { host.preventExactStrikeDamage(run, op.options.exact); break; }
      if (op.options?.kind === "revealTopCostForGuard") {
        const [top] = host.lookAtTop(run.actorId, 1);
        if (!top) break; // an empty deck reveals nothing and is not reshuffled
        host.revealCards(run, [top.instanceId]);
        const price = Number(top.fpCost), power = Number(run.ctx.attackCard?.stats?.["Attack Power"]);
        host.settleLook(run.actorId, [top.instanceId], [], "deckBottom");
        if (Number.isFinite(price) && Number.isFinite(power) && price >= power) after([{ t: "op", op: { action: "modifyGuard", target: "source", amount: op.options.guard, options: { duration: "currentStrike" } } }]);
        break;
      }
      if (op.options?.kind === "resolveTopPrintedFocus") {
        const [top] = host.lookAtTop(run.actorId, 1);
        if (!top) break;
        host.revealCards(run, [top.instanceId]);
        const value = Number(top.focusValue);
        if (Number.isFinite(value) && value === 0) { host.settleLook(run.actorId, [top.instanceId], [top.instanceId], "deckTop"); break; }
        host.settleLook(run.actorId, [top.instanceId], [], "deckBottom");
        const bonus = Math.min(2, Number.isFinite(value) ? value : 0);
        if (bonus > 0) host.gainFocus(run, bonus, { printed: false });
        break;
      }
      if (op.options?.operation === "setSourceAside") { if (!host.setAside(run, run.sourceId, op.options.release, 0, op.options.onReturn)) return null; break; }
      if (op.options?.operation === "discardSource") { host.discardSource(run); break; }
      if (op.options?.operation === "returnWeaponForGuard") {
        const weapons = host.equipment(run.actorId).filter((card) => isType(card, "Weapon"));
        if (!weapons.length) return null;
        const answer = weapons.length === 1 ? [weapons[0].instanceId] : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: "Take which Weapon back?", min: 1, max: 1, cards: weapons.map((card) => card.instanceId) });
        if (answer === PENDING) return PENDING;
        const weapon = weapons.find((card) => [].concat(answer).includes(card.instanceId));
        if (!weapon) return null;
        const hands = host.returnWeaponToHand(run, weapon.instanceId);
        after([{ t: "op", op: { action: "modifyGuard", target: "source", amount: Math.min(op.options.cap, hands * op.options.guardPerHand), options: { duration: "currentStrike" } } }]);
        break;
      }
      if (op.options?.operation === "topdeckFromDiscard") {
        const candidates = host.cards(run.actorId, "discard").filter((card) => card.instanceId !== run.sourceId);
        if (!candidates.length) return null;
        const answer = ask(run, task, { kind: "cards", actorId: run.actorId, prompt: "Put which card on top of your deck?", min: 1, max: 1, cards: candidates.map((card) => card.instanceId) });
        if (answer === PENDING) return PENDING;
        const picked = candidates.find((card) => [].concat(answer).includes(card.instanceId));
        if (!picked) return null;
        host.moveCard(run, run.actorId, picked.instanceId, "discard", "deckTop");
        if (Number(picked.focusValue) === op.options.drawIfPrintedFocus && Number.isFinite(Number(picked.focusValue))) host.draw(run.actorId, 1);
        break;
      }
      if (op.options?.operation === "setHandCardAside") {
        const candidates = host.cards(run.actorId, "hand").filter((card) => card.instanceId !== run.sourceId && !host.isReserved(card.instanceId) && (!op.options.type || isType(card, op.options.type)));
        if (!candidates.length) return null;
        const answer = candidates.length === 1 ? [candidates[0].instanceId] : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: "Set aside which card?", min: 1, max: 1, cards: candidates.map((card) => card.instanceId) });
        if (answer === PENDING) return PENDING;
        const picked = candidates.find((card) => [].concat(answer).includes(card.instanceId));
        if (!picked || !host.setAside(run, picked.instanceId, op.options.release, op.options.bonusFocus)) return null;
        break;
      }
      if (op.options?.operation === "returnBlockedAttack") {
        const excluded = new Set(op.options.excludeCatalogIds);
        const candidates = host.blockedAttacksThisTurn(run.actorId).filter((card) => card.instanceId !== run.sourceId && !excluded.has(card.catalogId));
        if (!candidates.length) return null;
        const answer = ask(run, task, { kind: "cards", actorId: run.actorId, prompt: "Return a Blocked Attack to your hand", min: 0, max: 1, cards: candidates.map((card) => card.instanceId), prefer: "max" });
        if (answer === PENDING) return PENDING;
        const picked = [].concat(answer).filter((id) => candidates.some((card) => card.instanceId === id)).slice(0, 1);
        if (!picked.length) return null;
        host.returnPlayedToHand(run.actorId, picked);
        break;
      }
      if (op.options?.operation === "destroyRecordedBlockingDefense") {
        const candidates = recordedBlockers(run);
        if (!candidates.length) return null;
        const answer = candidates.length === 1 ? [candidates[0].instanceId] : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: "Destroy which Defense?", min: 1, max: 1, cards: candidates.map((card) => card.instanceId) });
        if (answer === PENDING) return PENDING;
        const picked = [].concat(answer).filter((id) => candidates.some((card) => card.instanceId === id)).slice(0, 1);
        if (!picked.length) return null;
        host.destroyJunk(run.actorId, picked); // destroys the chosen card wherever it is (the helper is not Junk-specific)
        after([].concat(op.then ?? []).map((child) => ({ t: "op", op: child })));
        break;
      }
      if (op.options?.operation === "registerMarketDiscount") { host.registerDiscount(run, { amount: op.options.amount, equipmentAmount: op.options.equipmentAmount, floor: op.options.floor, notStacking: Boolean(op.options.notStacking), ...(op.options.topdeckOption ? { topdeckOption: true } : {}) }); break; }
      if (op.options?.operation === "registerPurchaseDiscount") { host.registerDiscount(run, { amount: op.options.reduction, floor: op.options.minimumFinalCost, notStacking: false }); break; }
      if (op.options?.operation === "readyChosenEquipment") {
        const items = host.exhaustedItems(run.actorId, op.options.type);
        if (!items.length) return null;
        // "You may ready": the player may pick none.
        const answer = items.length === 1 && !op.options.optional ? [items[0].instanceId] : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: `Ready which ${op.options.type ?? "item"}?`, min: op.options.optional ? 0 : 1, max: 1, cards: items.map((card) => card.instanceId) });
        if (answer === PENDING) return PENDING;
        const picked = items.find((card) => [].concat(answer).includes(card.instanceId));
        if (!picked) return null;
        host.readyItem(run.actorId, picked.instanceId);
        after([].concat(op.then ?? []).map((child) => ({ t: "op", op: child })));
        break;
      }
      if (op.options?.operation === "returnEquipmentToHand") {
        const items = host.equipment(run.actorId).filter((card) => isType(card, op.options.type));
        if (!items.length) return null;
        const mandatory = Boolean(op.options.mandatory);
        const answer = mandatory && items.length === 1 ? [items[0].instanceId] : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: mandatory ? `Return which equipped ${op.options.type} to your hand?` : `Return an equipped ${op.options.type} to your hand?`, min: mandatory ? 1 : 0, max: 1, cards: items.map((card) => card.instanceId) });
        if (answer === PENDING) return PENDING;
        const picked = items.find((card) => [].concat(answer).includes(card.instanceId));
        if (!picked) return null;
        host.returnEquipmentToHand(run, picked.instanceId);
        // What follows an actual return ("Scene Change: after Gear returns this way").
        after([].concat(op.then ?? []).map((child) => ({ t: "op", op: child })));
        break;
      }
      if (op.options?.operation === "equipFromHand") { if (equipFromHand(run, task, op.options) === PENDING) return PENDING; break; }
      if (op.options?.operation === "replaceMarketCard") {
        const market = host.marketCards();
        if (!market.length) return null;
        const answer = ask(run, task, { kind: "cards", actorId: run.actorId, prompt: "Discard a face-up Market card and refill its slot?", min: 0, max: 1, cards: market.map((card) => card.instanceId) });
        if (answer === PENDING) return PENDING;
        const picked = market.find((card) => [].concat(answer).includes(card.instanceId));
        if (picked) host.replaceMarketCard(run, picked.instanceId);
        break;
      }
      if (op.options?.operation === "moveDiscardCard") {
        const candidates = host.cards(run.actorId, "discard").filter((card) => isType(card, op.options.type));
        if (!candidates.length) return null;
        const answer = candidates.length === 1 ? [candidates[0].instanceId] : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: `Move which ${op.options.type} from your discard pile to the ${op.options.to === "deckTop" ? "top" : "bottom"} of your deck?`, min: 1, max: 1, cards: candidates.map((card) => card.instanceId) });
        if (answer === PENDING) return PENDING;
        const picked = candidates.find((card) => [].concat(answer).includes(card.instanceId));
        if (!picked) return null;
        host.revealCards(run, [picked.instanceId]);
        host.moveCard(run, run.actorId, picked.instanceId, "discard", op.options.to);
        after([].concat(op.then ?? []).map((child) => ({ t: "op", op: child })));
        break;
      }
      if (op.options?.operation === "discardChosenEquipmentAsCost") {
        const items = host.readyItems(run.actorId, op.options.type);
        if (!items.length) return null;
        const answer = items.length === 1 ? [items[0].instanceId] : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: `Discard which ${op.options.type}?`, min: 1, max: 1, cards: items.map((card) => card.instanceId) });
        if (answer === PENDING) return PENDING;
        const picked = items.find((card) => [].concat(answer).includes(card.instanceId));
        if (!picked) return null;
        host.discardEquipment(run, picked.instanceId);
        after([].concat(op.then ?? []).map((child) => ({ t: "op", op: child })));
        break;
      }
      if (op.options?.operation === "exhaustChosenEquipmentAsCost") {
        // One item, or exactly the printed number of distinct items ("exhaust 2 ready one-Hand Weapons").
        const count = op.amount ?? 1;
        const items = host.readyItems(run.actorId, op.options.type, op.options.hands);
        if (items.length < count) return null;
        const answer = items.length === count ? items.map((card) => card.instanceId) : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: count === 1 ? "Exhaust which item?" : `Exhaust which ${count} items?`, min: count, max: count, cards: items.map((card) => card.instanceId) });
        if (answer === PENDING) return PENDING;
        const picked = items.filter((card) => [].concat(answer).includes(card.instanceId)).slice(0, count);
        if (picked.length < count || !picked.every((card) => host.exhaustItem(run, card.instanceId, op.options.naturalWear))) return null;
        if (op.options.rememberAs) remember(run, op.options.rememberAs, picked);
        after([].concat(op.then ?? []).map((child) => ({ t: "op", op: child })));
        break;
      }
      if (op.options?.operation === "topDeckHandAttackAsCost") {
        const candidates = handOfType(run, "Attack");
        if (candidates.length < op.options.amount) return null;
        const answer = candidates.length === 1 ? [candidates[0].instanceId] : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: "Put an Attack from your hand on top of your deck", min: 1, max: 1, cards: candidates.map((card) => card.instanceId) });
        if (answer === PENDING) return PENDING;
        const picked = [].concat(answer).filter((id) => candidates.some((card) => card.instanceId === id)).slice(0, 1);
        if (!picked.length) return null;
        host.moveFromHand(run.actorId, picked, "deckTop");
        after([].concat(op.then ?? []).map((child) => ({ t: "op", op: child })));
        break;
      }
      if (op.options?.handler === "paperfu.optionalCostedUse" || op.options?.resolver === "v3.optionalCostedUse" || op.options?.kind === "optionalGearUse") {
        const costs = op.options.costs ?? [];
        // The window is judged when the use is offered; a resumed answer keeps that judgement (task.opened).
        if (!task.opened && !optionalUseOpen(run, op)) return null;
        task.opened = true;
        if (!costs.every((cost) => payable(run, cost))) return null;
        // An activation is already the decision; any other window asks first.
        if (run.trigger !== "activate") {
          const picked = ask(run, task, { kind: "option", actorId: run.actorId, prompt: "Use it?", options: [{ index: 0, label: "Use it" }, { index: 1, label: "Not now" }] });
          if (picked === PENDING) return PENDING;
          if (picked !== 0) return null;
          // A use answered later (its question was queued behind another) is judged again: an earlier use may have
          // spent the shared limit or what it needed to pay.
          if (!limitOpen(run, op) || !costs.every((cost) => payable(run, cost))) return null;
        }
        // "If you had none before paying": what the actor held when the use was committed, before any cost.
        run.bindings.beforePayment = { ...(run.bindings.beforePayment ?? {}), [run.actorId]: host.statusSnapshot(run.actorId), [opponentId(run)]: host.statusSnapshot(opponentId(run)) };
        after([...costs.map((cost) => ({ t: "op", op: cost, checked: true, cost: true })), ...[].concat(op.then ?? []).map((child) => ({ t: "op", op: child })), ...(op.limit ? [{ t: "spend", op }] : [])]);
        return null;
      }
      const kind = op.options?.kind;
      if (kind === "restrictActions") { host.restrictActions(run, op.options); break; }
      if (kind === "registerFiniteEffect") { host.registerFiniteEffect(run, op.options, [].concat(op.then ?? [])); break; }
      if (kind === "atomicCost" && op.options.costs.every((cost) => cost.action === "discard")) {
        const costs = op.options.costs.map((cost) => ({ ...cost, options: { ...cost.options, excludeSource: true } }));
        if (!costs.every((cost) => payable(run, cost))) return null;
        // Each discard runs the rest when it is paid: the last one carries the effects.
        const chain = costs.reduceRight((rest, cost) => [{ ...cost, then: rest }], [].concat(op.then ?? []));
        after(chain.map((child) => ({ t: "op", op: child, checked: true, cost: true })));
        break;
      }
      if (kind === "atomicCost") {
        if (!host.hasTempo(run.actorId)) return null;
        host.spendTempo(run.actorId);
        after([].concat(op.then ?? []).map((child) => ({ t: "op", op: child })));
        break;
      }
      if (kind === "modes") {
        const modes = op.options.modes.map((mode, index) => ({ index, mode })).filter(({ mode }) => !mode.requiresLivingOpponent || host.hp(opponentId(run)) > 0);
        if (!modes.length) return null;
        const picked = modes.length === 1 ? modes[0].index : ask(run, task, { kind: "option", actorId: run.actorId, prompt: "Choose one", options: modes.map(({ index, mode }) => ({ index, label: describeOps(mode.then) })) });
        if (picked === PENDING) return PENDING;
        const chosen = modes.find(({ index }) => index === picked) ?? modes[0];
        after([].concat(chosen.mode.then ?? []).map((child) => ({ t: "op", op: child })));
        break;
      }
      if (kind === "selectCards") {
        const options = op.options;
        const candidates = selectable(run, options);
        const max = Math.min(options.max, candidates.length);
        const min = Math.min(options.min ?? 0, max);
        if (!max || candidates.length < (options.min ?? 0)) return null;
        const answer = ask(run, task, { kind: "cards", actorId: run.actorId, prompt: { Destroyed: "Destroy", deckTop: "Put on top of your deck", deckBottom: "Put on the bottom of your deck", discard: "Discard" }[options.destination], min, max, cards: candidates.map((card) => card.instanceId) });
        if (answer === PENDING) return PENDING;
        const picked = [].concat(answer).filter((id) => candidates.some((card) => card.instanceId === id)).slice(0, max);
        if (picked.length < Math.max(1, min)) return null;
        host.moveFromHand(run.actorId, picked, options.destination);
        after([].concat(op.then ?? []).map((child) => ({ t: "op", op: child })));
        break;
      }
      if (op.options?.kind === "sceneCount") {
        const amount = op.options.amountFrom === "eventJunkCount" ? Number(run.ctx.junkCount) || 0 : op.options.amount;
        // A count of each player's own for their current turn is kept apart per player and turn.
        const key = op.options.perPlayerTurn ? `${op.options.key}|${run.actorId}|${host.periodKey("turn")}` : op.options.key;
        if (amount > 0) host.countSceneEvent(run, key, amount, op.options.threshold);
        break;
      }
      if (op.options?.kind === "sceneChange") { host.requestSceneChange(run); break; }
      if (SCENE_CHOICES[op.options?.kind]) {
        const done = sceneChoiceStep(run, op, task);
        if (done === PENDING) return PENDING;
        if (done === null) return null; // nothing happened: its limit is not spent
        if (done && op.then) after([].concat(op.then).map((child) => ({ t: "op", op: child })));
        break;
      }
      if (op.options?.operation === "revealFromHand") {
        const { candidates, groups, picks } = revealGroups(run, op.options);
        if (picks < op.options.amount) return null;
        const zones = op.options.onlyZones ? ` (${op.options.onlyZones.map((zone) => `${zone}-only`).join(" and ")})` : "";
        const answer = candidates.length === op.options.amount ? candidates.map((card) => card.instanceId) : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: `Reveal ${plural(op.options.amount, op.options.type)}${zones} (they stay in your hand)`, min: op.options.amount, max: op.options.amount, cards: candidates.map((card) => card.instanceId), ...(groups ? { groups } : {}) });
        if (answer === PENDING) return PENDING;
        const picked = distinctPicks([].concat(answer).filter((id) => candidates.some((card) => card.instanceId === id)), groups).slice(0, op.options.amount);
        if (picked.length < op.options.amount) return null;
        host.revealCards(run, picked);
        break;
      }
      // The follow-up is run once for each player, each as its own actor (the host visits them in turn order).
      if (op.options?.kind === "forEachPlayer") { host.forEachPlayer(run, [].concat(op.then ?? [])); return null; }
      if (op.options?.operation === "moveCards") {
        const { from, to } = op.options;
        const card = from === "discardTop" ? host.cards(run.actorId, "discard").at(-1) : host.cards(run.actorId, "discard").find((entry) => entry.instanceId === (run.ctx.eventCard?.instanceId ?? run.ctx.eventCardId));
        if (!card) return null;
        host.moveCard(run, run.actorId, card.instanceId, "discard", to);
        break;
      }
      const labelled = labelledOptions(op);
      if (!labelled) { host.contribution(run, op); return null; }
      if (op.options.actingController === ACTING_TARGET_CONTROLLER) { host.actAsFighter(run, targetId(run, "opponent"), [actedByThem(op, "actingController")]); break; }
      // The options on offer are fixed when the choice is asked, so a resumed answer means the same option.
      const available = task.offered ? task.offered.map((index) => ({ index, option: labelled[index] })) : choiceOptions(run, op);
      task.offered = available.map(({ index }) => index);
      if (!available.length) return null;
      const picked = available.length === 1 ? 0 : ask(run, task, { kind: "option", actorId: run.actorId, prompt: "Choose one", options: available.map(({ index, option }) => ({ index, label: option.label })) });
      if (picked === PENDING) return PENDING;
      const chosen = available.find(({ index }) => index === picked) ?? available[picked] ?? available[0];
      // Costs were judged payable when the option was offered; each effect judges its own conditions (a conditional
      // among them picks its branch now).
      const work = [...(chosen.option.costs ?? []).map((child) => ({ t: "op", op: child, checked: true, cost: true })), ...(chosen.option.effects ?? []).map((child) => ({ t: "op", op: child }))];
      // "Spend the limit only on a paid exchange": a free option leaves the enclosing limit (queued after this
      // choice by its conditional) unspent.
      if (op.options?.spendLimitOnlyOnPaidExchange && !(chosen.option.costs ?? []).length) {
        const spend = queue.findIndex((queued) => queued.t === "spend");
        if (spend >= 0) queue.splice(spend, 1);
      }
      after([...work, ...(op.limit && work.length ? [{ t: "spend", op }] : [])]);
      return null;
    }
    case "applyStatus": {
      if (missesRecordedFighter(run, op)) return null;
      if (op.options?.optional) {
        const picked = ask(run, task, { kind: "option", actorId: run.actorId, prompt: `Apply ${op.status}?`, options: [{ index: 0, label: `Apply ${op.status}` }, { index: 1, label: "Not now" }] });
        if (picked === PENDING) return PENDING;
        if (picked !== 0) return null;
      }
      // "Recording the triggering strike's zone": the zone of the strike this runs in.
      const named = op.options?.recordedZone;
      const recorded = named === "eventStrikeZone" ? run.ctx.zone ?? null : ZONES.includes(named) ? named : run.bindings.zones?.[named] ?? null;
      const zone = ZONES.includes(op.options?.zone) ? op.options.zone : recorded;
      if (op.status === "Stapled" && !zone) return null; // no zone was recorded: nothing to staple
      const apply = () => host.applyStatus(run, targetId(run, op.target), op.status, amount, { zone });
      // "After this strike": during an Attack the status waits for the strike to resolve.
      if (op.duration === "afterThisStrike" && run.ctx.attackCard) host.afterStrike(run, apply); else apply();
      break;
    }
    case "removeStatus": {
      if (missesRecordedFighter(run, op) || !wholeAttackOnce(run, op)) return null;
      const subject = targetId(run, op.target);
      run.bindings.removed = { ...(run.bindings.removed ?? {}), [subject]: { ...(run.bindings.removed?.[subject] ?? {}), [op.status]: host.statusStacks(subject, op.status) } };
      const had = host.statusStacks(subject, op.status);
      host.removeStatus(run, subject, op.status, op.amount ?? "all");
      const bound = op.options?.bindRemovedCount ?? op.options?.bindActualRemoved;
      if (bound) run.bindings.removedCounts = { ...(run.bindings.removedCounts ?? {}), [bound]: (run.bindings.removedCounts?.[bound] ?? 0) + had - host.statusStacks(subject, op.status) };
      // "Remove X: Y" and "remove X, then Y": the follow-up needs something removed, unless it reads the bound count itself.
      if (op.then && (had > 0 || bound)) after([].concat(op.then).map((child) => ({ t: "op", op: child })));
      break;
    }
    case "shuffleDeck": host.shuffleDeck(targetId(run, op.target), { includeDiscard: op.options?.includeDiscard === true }); break;
    case "draw": if (op.duration === "afterCombat" && run.ctx.attackCard) host.afterStrike(run, () => host.draw(run.actorId, amount)); else host.draw(run.actorId, amount); break;
    case "gainFocus": if (amount > 0 && op.duration === "afterCombat" && run.ctx.attackCard) host.afterStrike(run, () => host.gainFocus(run, amount, { printed: false })); else if (amount < 0) { if (!host.spendFocus(run.actorId, -amount)) return null; } else host.gainFocus(run, amount, { printed: Boolean(op.options?.printed) }); break;
    case "heal": {
      // "Recover N HP on one conscious active or benched fighter you control": asked only when there is more than one.
      if (op.options?.chooseFrom === "ownConsciousActiveOrBench") {
        const fighters = host.ownConsciousFighters(run.actorId);
        if (!fighters.length) return null;
        const picked = fighters.length === 1 ? 0 : ask(run, task, { kind: "option", actorId: run.actorId, prompt: `Recover ${amount} HP on which fighter?`, options: fighters.map((fighter, index) => ({ index, label: fighter.name })) });
        if (picked === PENDING) return PENDING;
        host.healOwnFighter(run.actorId, (fighters[picked] ?? fighters[0]).key, amount);
        break;
      }
      if (host.hp(run.actorId) > 0 || !(op.options?.cannotRevive || op.options?.revive === false || op.options?.consciousOriginalSourceOnly)) host.heal(run.actorId, amount);
      break;
    }
    case "loseHP": {
      if (missesRecordedFighter(run, op) || !wholeAttackOnce(run, op)) return null;
      // Each opponent in turn; once a hit ends the match, the rest of the list is not touched.
      for (const id of targetIds(run, op.target)) { if (host.isOver?.()) break; host.loseHP(run, id, amount, { noKoCredit: op.options?.koCredit === "none" }); }
      break;
    }
    case "modifyAttackPower": {
      // Held on the fighter until their next Attack, whichever turn it comes in: no strike needed now.
      if (op.duration === "nextAttack") { host.holdNextAttackPower(run, targetId(run, op.target), amount); break; }
      if (!onPrintedStrike(run, op)) break;
      if (op.options?.amountFormula !== undefined) { host.modifyAttackPower(run, op, formulaAmount(run, op.options), "strike"); break; }
      // "+1 per item exhausted this way, maximum +3": a count a Combo bound before playing the Attack.
      if (op.options?.amountFrom !== undefined) { const bonus = Math.min(op.options.max, boundCount(run, op.options.amountFrom) * (op.options.per ?? 1)); if (bonus > 0) host.modifyAttackPower(run, op, bonus, "strike"); break; }
      // "May use their summed printed Power (capped) instead of its own": the higher is used, so only a gain is added.
      if (op.options?.replacePrintedPowerFrom !== undefined) {
        const own = Number(run.ctx.attackCard?.stats?.["Attack Power"]) || 0;
        const gain = Math.min(op.options.max, boundCount(run, op.options.replacePrintedPowerFrom)) - own;
        if (gain > 0) host.modifyAttackPower(run, op, gain, "strike");
        break;
      }
      if (op.options?.eventAttack) { host.modifyAttackPower(run, op, amount, "heardAttack"); break; }
      if (op.duration === "nextAttackThisTurnFirstStrike") { host.modifyAttackPower(run, op, amount, "nextAttackThisTurn"); break; }
      // A Reaction's change to the Attack it answers: nothing to change outside that Attack.
      if (op.duration === "boundPendingAttackFirstStrike" && !run.ctx.attackCard) break;
      host.modifyAttackPower(run, op, amount, STRIKE_SCOPES[op.options?.scope] ?? "strike");
      break;
    }
    case "modifyGuard": host.modifyGuard(run, op, amount); break;
    case "modifySpeed": host.modifySpeed(run, targetId(run, op.target), amount); break;
    case "piercing": if (onPrintedStrike(run, op)) host.piercing(run, amount, STRIKE_SCOPES[op.options?.scope]); break;
    // "Repeat its strike exactly once": the host reads the rider as the Attack is played (its strikes follow then).
    case "repeatStrike": break;
    case "grantFlow": host.grantFlow(run, op.options?.scope); break;
    case "exhaustSource": if (!host.exhaustSource(run)) return null; break;
    case "destroySource": host.destroySource(run); break;
    case "discard": case "bottomDeck": {
      if (op.action === "discard" && op.target === "source") { host.discardSource(run); break; }
      if (op.options?.owner === ACTING_TARGET_CONTROLLER) { host.actAsFighter(run, targetId(run, "opponent"), [actedByThem(op, "owner")]); break; }
      // A move from a host zone: what follows needs the card to have moved.
      if (op.options?.sourceZone !== undefined) { if (!host.moveHostCard?.(run, op.options)) return null; after([].concat(op.then ?? []).map((child) => ({ t: "op", op: child }))); break; }
      const candidates = handCandidates(run, op);
      // The entire remaining hand: every card, and only when there are at least the printed minimum.
      if (op.options?.entireHand) {
        if (candidates.length < op.options.minimum) return null;
        host.discard(run.actorId, candidates.map((card) => card.instanceId));
        after([].concat(op.then ?? []).map((child) => ({ t: "op", op: child })));
        break;
      }
      const count = Math.min(amount, candidates.length);
      // An optional cost ("you may ... If you do") is asked with "none" allowed; its follow-up waits on it being paid.
      const optional = op.options?.optional === true || op.options?.failure === "skipBranch";
      if (!count) return null;
      const request = { ...cardRequest(run, op, candidates, count, op.action === "discard" ? `Discard ${count}` : `Put ${count} on the bottom of your deck`), ...(optional ? { min: 0 } : {}) };
      const chosen = count === candidates.length && !op.options?.controllerChooses && !optional ? candidates.map((card) => card.instanceId) : ask(run, task, request);
      if (chosen === PENDING) return PENDING;
      const picked = [].concat(chosen).filter((id) => candidates.some((card) => card.instanceId === id)).slice(0, count);
      if (!picked.length) return null;
      // "rememberAs": the cards paid, kept by name for what the card reads next ("if a discarded card was Junk").
      if (op.options?.rememberAs) remember(run, op.options.rememberAs, candidates.filter((card) => picked.includes(card.instanceId)));
      if (op.action === "discard") host.discard(run.actorId, picked); else host.bottomDeck(run.actorId, picked);
      after([].concat(op.then ?? []).map((child) => ({ t: "op", op: child })));
      break;
    }
    case "destroyJunk": {
      const junk = junkCandidates(run, op);
      if (!junk.length) return null;
      // From one pile the Junk is the same card either way; from hand or discard, the player picks which.
      const count = Math.min(amount, junk.length);
      const piles = new Set(junk.map((card) => host.cards(run.actorId, "hand").includes(card) ? "hand" : "discard"));
      const optional = op.options?.optional === true || op.options?.failure === "skipBranch";
      const chosen = optional ? ask(run, task, { kind: "cards", actorId: run.actorId, prompt: `You may destroy ${count} Junk`, min: 0, max: count, cards: junk.map((card) => card.instanceId) })
        : piles.size > 1 ? ask(run, task, { kind: "cards", actorId: run.actorId, prompt: `Destroy ${count} Junk`, min: count, max: count, cards: junk.map((card) => card.instanceId) }) : junk.slice(0, count).map((card) => card.instanceId);
      if (chosen === PENDING) return PENDING;
      const picked = [].concat(chosen).filter((id) => junk.some((card) => card.instanceId === id)).slice(0, count);
      if (!picked.length) return null;
      host.destroyJunk(run.actorId, picked);
      after([].concat(op.then ?? []).map((child) => ({ t: "op", op: child })));
      break;
    }
    case "inspect": {
      if (op.options?.resolver === "searchTop") { after([{ t: "op", op: searchTopAsInspect(op), checked: true }]); return null; }
      if (isCardResolver(op)) {
        const moved = cardResolverStep(run, task, op);
        if (moved === PENDING) return PENDING;
        if (!moved) return null; // declined or nothing to take: the allowance is not used
        break;
      }
      const options = op.options ?? {};
      if (!task.looked) { task.looked = host.lookAtTop(run.actorId, amount); }
      const seen = task.looked;
      if (options.chooseTop) {
        if (!seen.length) break;
        const keep = options.chooseTop === 1 ? { min: 1, max: 1 } : options.chooseTop;
        const top = seen.length === 1 && keep.min === 1 ? [seen[0].instanceId] : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: keep.min ? "Put 1 back on top (the rest go to the bottom)" : "You may put 1 back on top (the rest go to the bottom)", min: keep.min, max: keep.max, cards: seen.map((card) => card.instanceId) });
        if (top === PENDING) return PENDING;
        host.settleLook(run.actorId, seen.map((card) => card.instanceId), [], { destination: "splitTopBottom", top: [].concat(top).slice(0, 1) });
        break;
      }
      const choose = options.choose;
      const eligible = choose ? seen.filter((card) => matchesFilter(card, choose.filter)) : [];
      // The pick is asked once; a resumed run that already made it (a later question is pending) keeps it.
      if (!task.taken) {
        let picked = [];
        if (eligible.length && choose.max > 0) {
          // Taking into hand is the benefit, so an answer that cannot wait (mid-strike) takes as many as allowed.
          const groups = choose.distinctBy ? Object.fromEntries(eligible.map((card) => [card.instanceId, actualCardType(card)])) : null;
          const most = groups ? new Set(Object.values(groups)).size : eligible.length;
          const answer = ask(run, task, { kind: "cards", actorId: run.actorId, prompt: groups ? `Take up to ${choose.max}, each of a different card type` : `Take up to ${choose.max}`, min: Math.min(options.chooseExactlyOneIfAvailable ? 1 : choose.min ?? 0, most), max: Math.min(choose.max, most), cards: eligible.map((card) => card.instanceId), prefer: "max", ...(groups ? { groups } : {}) });
          if (answer === PENDING) return PENDING;
          picked = distinctPicks([].concat(answer).filter((id) => eligible.some((card) => card.instanceId === id)), groups).slice(0, choose.max);
        }
        task.taken = picked;
      }
      const taken = task.taken;
      const remainder = remainderOf(options.remainder);
      if (remainder.destination !== "splitTopBottom") { host.settleLook(run.actorId, seen.map((card) => card.instanceId), taken, remainder.destination); break; }
      // Split: the controller keeps any of the rest on top; the others go to the bottom (each pile in the order seen).
      const rest = seen.filter((card) => !taken.includes(card.instanceId));
      const top = rest.length ? ask(run, task, { kind: "cards", actorId: run.actorId, prompt: "Keep on top of your deck (the rest go to the bottom)", min: 0, max: rest.length, cards: rest.map((card) => card.instanceId) }) : [];
      if (top === PENDING) return PENDING;
      host.settleLook(run.actorId, seen.map((card) => card.instanceId), taken, { destination: "splitTopBottom", top: [].concat(top) });
      break;
    }
    case "chooseZone": {
      if (op.target === "source") break; // asked with the Attack's declaration
      const zones = op.options.zones;
      const picked = zones.length === 1 ? 0 : ask(run, task, { kind: "option", actorId: run.actorId, prompt: "Choose a zone", options: zones.map((zone, index) => ({ index, label: zone })) });
      if (picked === PENDING) return PENDING;
      run.bindings.zones = { ...(run.bindings.zones ?? {}), [op.options.bind]: zones[picked] ?? zones[0] };
      break;
    }
    case "repair": { const before = host.repair(run, amount, op.options ?? {}); if (before !== undefined) run.bindings.repairedFrom = before; break; }
    default: throw new Error(`Unsupported action ${op.action}`);
  }
  // "Do X, then Y" on a simple action: Y follows once X has happened (actions that pay or choose queue their own).
  if (FOLLOWS_THROUGH.has(op.action) && op.then) after([].concat(op.then).map((child) => ({ t: "op", op: child })));
  if (task.t === "op" && op.limit) spendLimit(run, op);
  return null;
}

/** The operation as the struck fighter's controller performs it (they are "self"), without the field that handed it to
 * them, or the conditions and limit this run already judged. */
function actedByThem(op, field) {
  const { [field]: _handedOver, ...options } = op.options;
  return { ...op, target: op.target === "opponent" ? "self" : op.target, conditions: undefined, limit: undefined, options };
}

const plural = (count, word) => `${count} ${word}${count === 1 ? "" : "s"}`;

/**
 * "Discard N other hand cards to legally Equip 1 Gear from hand": the card to equip is chosen first, then the other
 * cards are discarded, then it is equipped as a normal hand equip (the host checks slots, Hands and replacement).
 */
function equipFromHand(run, task, options) {
  const { host } = run;
  const legal = () => host.cards(run.actorId, "hand").filter((card) => isType(card, options.type) && host.canEquipFromHand(run.actorId, card.instanceId));
  if (!task.equipCard) {
    const candidates = legal();
    if (!candidates.length || host.cards(run.actorId, "hand").length <= options.discard) return null;
    const answer = candidates.length === 1 ? [candidates[0].instanceId] : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: `Equip which ${options.type}?`, min: 1, max: 1, cards: candidates.map((card) => card.instanceId) });
    if (answer === PENDING) return PENDING;
    task.equipCard = candidates.find((card) => [].concat(answer).includes(card.instanceId))?.instanceId ?? candidates[0].instanceId;
  }
  if (options.discard > 0 && !task.paid) {
    const others = host.cards(run.actorId, "hand").filter((card) => card.instanceId !== task.equipCard);
    if (others.length < options.discard) return null;
    const answer = others.length === options.discard ? others.map((card) => card.instanceId) : ask(run, task, { kind: "cards", actorId: run.actorId, prompt: `Discard ${plural(options.discard, "other card")} to pay for it`, min: options.discard, max: options.discard, cards: others.map((card) => card.instanceId) });
    if (answer === PENDING) return PENDING;
    host.discard(run.actorId, [].concat(answer).filter((id) => others.some((card) => card.instanceId === id)).slice(0, options.discard));
    task.paid = true;
  }
  // When the Hands are full, the player picks which equipped cards it replaces (any legal set).
  const ways = host.equipWays(run.actorId, task.equipCard);
  if (!ways.length) return null;
  const picked = ways.length === 1 ? 0 : ask(run, task, { kind: "option", actorId: run.actorId, prompt: "Replace which equipment?", options: ways.map((way, index) => ({ index, label: way.replace.length ? `Replace ${way.names.join(" and ")}` : "Keep everything equipped" })) });
  if (picked === PENDING) return PENDING;
  host.equipFromHand(run, task.equipCard, (ways[picked] ?? ways[0]).replace);
  return null;
}

/**
 * The Market discounts a program gives this purchase as its price is worked out (the purchasePrice event), read
 * without spending anything: each purchaseDiscount the program would reach, through conditionals whose conditions
 * hold and whose limits are open, for a card of its type. The completed purchase hears the event again and spends them.
 */
export function scenePurchaseDiscounts(run, program, card) {
  const reach = (ops) => [].concat(ops ?? []).flatMap((op) => {
    if (!op || !conditionsPass(run, op.conditions) || !limitOpen(run, op)) return [];
    if (op.action === "conditional" && !op.options?.procedure) return reach(op.then);
    if (op.action === "choice" && op.options?.kind === "purchaseDiscount" && (!op.options.type || isType(card, op.options.type))) return [{ amount: op.options.amount, floor: op.options.floor, bind: op.options.bind ?? null }];
    // A price paid partly with a discarded hand card: offered with the purchase, never taken on its own.
    // `payers`: the hand cards that could be discarded for it.
    if (op.action === "choice" && op.options?.kind === "costedPurchaseDiscount") return [{ amount: op.options.amount, floor: op.options.floor, bind: op.options.bind, discard: { ...op.options.discard }, payers: handOfType(run, op.options.discard.type) }];
    return [];
  });
  return reach(program);
}

/** The zones the current Location lets this Attack be declared in ("may use High, Mid or Low"), as the program would hear
 * its declaration now (`run` is that "attack" event): its conditions and the opportunity's limit still open. */
export function sceneAttackZones(run, program) {
  const reach = (ops) => [].concat(ops ?? []).flatMap((op) => {
    if (!op || !conditionsPass(run, op.conditions) || !limitOpen(run, op)) return [];
    if (op.action === "conditional" && !op.options?.procedure) return reach(op.then);
    return op.action === "choice" && op.options?.kind === "sceneAttackZones" ? op.options.zones : [];
  });
  return [...new Set(reach(program))];
}

/** A scene choice (SCENE_CHOICES): true when its follow-up (`then`) runs now, false when it does not (or the host runs it
 * later), null when nothing happened (its limit is not spent), PENDING while it waits for an answer. */
function sceneChoiceStep(run, op, task) {
  const { host } = run;
  const options = op.options;
  switch (options.kind) {
    case "markEventAttack": return host.markEventAttack(run, options.key);
    case "attackSequence": {
      const sequence = host.recordAttackSequence(run, options.key, options.match.length);
      // Only the Attack card that completes the printed sequence (null: past the first `match.length`).
      const complete = Boolean(sequence) && sequence.length === options.match.length && sequence.every((zone, index) => zone === options.match[index]);
      return complete && host.markEventAttack(run, options.mark);
    }
    case "sceneState": host.setSceneState(run, options.key, options.value); return true;
    // The follow-up waits until the enclosing action is over (the host runs it then).
    case "afterEnclosingAction": return host.afterEnclosingAction(run, [].concat(op.then)) ? false : null;
    case "keepHighestArmor": return host.adjustStrike(run, { keepHighestArmor: options.coverage }) ? true : null;
    // The zones were offered with the Attack's zone choice (sceneAttackZones): its declaration already used them.
    case "sceneAttackZones": return true;
    case "replaceEventPrintedFocus": return host.replaceEventPrintedFocus(run) ? true : null;
    // The struck fighter's controller answers the follow-up (never a Boss).
    case "asEventTarget": host.actAsFighter(run, eventTargetId(run), [].concat(op.then)); return false;
    case "tempoPowerChange": run.ctx.tempoPowerChange = (run.ctx.tempoPowerChange ?? 0) + options.amount; return true;
    case "skipEventKata": return host.skipEventKata(run) ? true : null;
    case "markHandBet": {
      const attacks = handOfType(run, options.type);
      if (!attacks.length) return null;
      const answer = ask(run, task, { kind: "cards", actorId: run.actorId, prompt: `Reveal and mark 1 ${options.type} in your hand as a bet?`, min: 0, max: 1, cards: attacks.map((card) => card.instanceId) });
      if (answer === PENDING) return PENDING;
      const picked = attacks.find((card) => [].concat(answer).includes(card.instanceId));
      return picked && host.markHandBet(run, picked.instanceId) ? true : null;
    }
    case "settleHandBet": return host.settleHandBet(run, run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId) ? true : null;
    case "sceneDefenseMark": return host.markNextDefenseGuard(run, options.guard) ? true : null;
    case "spendSceneCounter": return host.spendSceneCounter(run, options.key, options.amount);
    case "playerSceneZone": {
      const picked = ask(run, task, { kind: "option", actorId: run.actorId, prompt: "Secretly choose a zone (revealed once everyone has chosen)", options: options.zones.map((zone, index) => ({ index, label: zone })) });
      if (picked === PENDING) return PENDING;
      host.setPlayerSceneValue(run, options.key, options.zones[picked] ?? options.zones[0]);
      return true;
    }
    case "collectSceneZone": host.collectSceneZone(run, options.key, options.required); return true;
    case "ignoreStrikeArmor": return host.adjustStrike(run, { ignoreAllArmor: true }) ? true : null;
    // The follow-up waits for the event's Consumable use to resolve (the host runs it then).
    case "afterEventConsumable": return host.afterEventConsumable(run, [].concat(op.then)) ? false : null;
    // The follow-up waits for the actual top-deck (the host runs it then).
    case "replaceDefenseDiscard": return host.offerDefenseTopdeck(run, [].concat(op.then)) ? false : null;
    // Heard again by the completed purchase: spent only when that purchase used it (its price was worked out with it).
    case "costedPurchaseDiscount": return (run.ctx.sceneDiscounts ?? []).includes(options.bind) ? true : null;
    case "advanceSceneCycle": host.advanceSceneCycle(run, options.key, options.cycle); return true;
    case "claimZoneMarker": return host.claimZoneMarker(run, options.key);
    case "sceneSpeed": host.sceneSpeed(run, options.amount); return true;
    // Heard again once the purchase is complete and paid: the discount it used is named on that purchase.
    case "purchaseDiscount": host.notePurchaseDiscount(run, options); return true;
    default: return false;
  }
}

/** Simple actions whose printed "then" runs right after them (the others queue their follow-ups as they resolve). */
const FOLLOWS_THROUGH = new Set(["draw", "heal", "gainFocus", "applyStatus", "loseHP", "modifyAttackPower", "modifyGuard", "piercing", "grantFlow", "chooseZone", "repair", "exhaustSource", "destroySource"]);
