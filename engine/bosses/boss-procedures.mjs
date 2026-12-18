// Boss host procedures (docs/second-printing-bosses-plan.md, steps 1 and 2): the parts of a Boss card's program that the
// Boss host performs itself. A program names one with `options.procedure`; the interpreter (engine/effects/effect-program.mjs)
// accepts it only in exactly the shape checked here and hands it to the host (`host.performProcedure`), which does the
// work. The ones the host's own loops already perform (the stage, the reveal loop, Boss Guard) need nothing more.
//   retainedCoreBossStage                   a Stage card's numbers (HP, Attack bonus, Attacks, Enrage, KO XP, victory heal);
//   resumeScenarioArsenalReveal             a Boss Technique's "continue revealing" (the host's reveal loop goes on);
//   coreBossGuardDamageReduction            a Boss Defense's Boss Guard: "reduce damage from the next <zone> Attack by up to N";
//   discardFaceUpBossGuard                  the face-up Boss Guard goes to the Arsenal discard (no replacement event);
//   armNextBossAttackPower / ...Piercing    the next Boss Attack's first strike gets +N Power / Piercing N;
//   modifyBossProfileDEF                    the Boss's DEF changes until the next Honor (minimum 0);
//   twoSidedInspectionScreen                the Boss's DEF and every Boss Attack's Power change until the next Honor;
//   returnRouteBossAttackPower              every Boss Attack's Power changes until the next Honor, if the Guard moved;
//   markEachPlayerNextAttackAgainstBoss     each player's next Attack against the Boss is marked (a Power change);
//   removeBarrierFromEachActivePlayerFighter  Barrier comes off each active player fighter;
//   flagEventPlayerUntilHonor               the event's player carries a named flag until the next Honor;
//   crackBossComposure                      the opposing revision 3 Boss loses N Composure (any card may print it);
//   postponeBossDeadline                    its running deadline gets N more Boss Turns, using one of its delays;
//   bossV3Encounter                         a revision 3 Profile's encounter, run by the V3 host (the card describes it).
// "Until the next Honor", "replace the same card's marker" and "consumed by the next Boss Attack" are the host's marker
// ledger (engine/bosses/boss-marks.mjs). The readers below give the host its numbers from the card's own program. Nothing here
// knows a card's name or ID.

import { DESCRIPTIVE, describes, exactly, hasExactly, isText, isTextList, isWhole, sameJson } from "../effects/procedure-shapes.mjs";

const ZONES = ["High", "Mid", "Low"];

/**
 * Who a Boss Attack aims at: the only player fighter in solo; in co-op the conscious active fighter with the lowest
 * current HP first (ties by the game's seeded RNG), then a different player's fighter where possible. The one policy the
 * host runs; a Stage card naming another is not run.
 */
const BOSS_TARGET_POLICY = /* @__PURE__ */ Object.freeze({
  solo: "onlyEligibleActivePlayerFighter",
  coopFirst: "lowestCurrentHPConsciousActive",
  ties: "scenarioRandomSeededForReplay",
  coopSecond: "differentEligiblePlayerIfPossibleElseLowestCurrentHP",
});

const STAGE_STATS = ["hp", "coopHp", "attackBonus", "attacksPerTurn", "enrageThreshold", "enragedAttacksPerTurn", "coopAttacksPerRound"];
const STAGE_KEYS = ["procedure", "automatic", "descriptiveOnly", "stageStats", "koXpAward", "koXpReplacesNormalAward", "activeFighterVictoryHeal", "grantsBossAbilities", "enrageCheck", "targetPolicy", "globalScope", "governingRulings"];

function stageStatsValid(stats) {
  if (!hasExactly(stats, STAGE_STATS)) return false;
  const enrage = stats.enrageThreshold === null && stats.enragedAttacksPerTurn === null
    || isWhole(stats.enrageThreshold, 1) && isWhole(stats.enragedAttacksPerTurn, 1, 3);
  return isWhole(stats.hp, 1) && isWhole(stats.coopHp, 1) && isWhole(stats.attackBonus, -10, 10) && isWhole(stats.attacksPerTurn, 1, 3) && isWhole(stats.coopAttacksPerRound, 1, 3) && enrage;
}

/** A Stage card: its numbers, played by the host's stage loop; it never gives the Boss abilities of its own. */
function stageProcedure(op) {
  const options = op.options;
  return op.trigger === "passive" && hasExactly(options, STAGE_KEYS) && describes(options) && stageStatsValid(options.stageStats)
    && isWhole(options.koXpAward) && typeof options.koXpReplacesNormalAward === "boolean" && isWhole(options.activeFighterVictoryHeal)
    && options.grantsBossAbilities === false && options.enrageCheck === "currentHPBeforeEachNewRevealCycle"
    && sameJson(options.targetPolicy, BOSS_TARGET_POLICY) && isTextList(options.globalScope) && isTextList(options.governingRulings);
}

/** A Technique's "continue revealing": the host discards the Technique and its reveal loop goes on (no extra Attack). */
const RESUME_REVEAL = { procedure: "resumeScenarioArsenalReveal", ...DESCRIPTIVE, resumeExistingLoopOnce: true, consumesScheduledAttack: false, extraAttack: false, discardTechniqueBeforeResume: true };
const resumeProcedure = (op) => op.trigger === "afterResolve" && sameJson(Object.entries(op.options).sort(), Object.entries(RESUME_REVEAL).sort());

/** Boss Guard as decision 52 and DDB-RUL-117 print it: a reduction budget for the next matching Attack. */
const GUARD_RULES = {
  procedure: "coreBossGuardDamageReduction", ...DESCRIPTIVE, nativeEffect: "combat.preventDamage", budgetScope: "nextMatchingAttackCard", repeatStrikesShareBudget: true,
  afterAttackDefenseComparison: true, afterStrikeBonusesAndCaps: true, beforeBarrier: true, floor: 0, unmatchedAttack: "leaveInPlace",
  firstPlacement: "placeWithoutReplacementEvent", oldGuard: "discardThenResolveReplacementRidersThenPlaceSource", consume: "afterWholeMatchingAttackResolves",
  grantsDefensePlay: false, grantsBossReversal: false,
};
function guardProcedure(op) {
  const { reduction, zone, ...rules } = op.options;
  return op.trigger === "onPlay" && isWhole(reduction, 0, 10) && ZONES.includes(zone) && sameJson(Object.entries(rules).sort(), Object.entries(GUARD_RULES).sort());
}

const power = (value) => isWhole(Math.abs(value), 1, 5);
/** "This does not stack with itself": a new marker replaces the same card's old one. */
const OWN_MARKER = "replaceSameCatalogMarker";
/** "Until the next Honor", or for a Technique "this Boss Turn". */
const UNTIL = (value) => ["nextHonor", "currentBossTurnEnd"].includes(value);
const NEXT_BOSS_ATTACK = { stacking: OWN_MARKER, strike: "first", consume: "nextBossAttackDeclaration", expires: UNTIL };

const discardGuard = exactly({ reason: "directRemoval" }, { evenAtFullHP: true, ifPresent: true, beforeNormalReversal: true });
const armPower = exactly({ ...NEXT_BOSS_ATTACK, amount: power });
const armPiercing = exactly({ ...NEXT_BOSS_ATTACK, amount: (value) => isWhole(value, 1, 5), nativeEffect: "combat.piercing" });
const bossDefense = exactly({ stacking: OWN_MARKER, nativeEffect: "combat.modifyDefense", amount: power, floor: 0, expires: "nextHonor", beforeNormalReversal: true, affectsBossGuardReduction: false });
const playerMark = exactly({ stacking: OWN_MARKER, check: "numericPrintedPowerUsedAfterSubstitution", threshold: (value) => isWhole(value, 0, 10), powerDelta: power, strike: "first",
  consumeOnAnyAttackAgainstBoss: true, expires: "nextHonor", targetScope: "eachEligiblePlayerController" });
const barrierOff = exactly({ amount: (value) => isWhole(value, 1, 5), ifPresent: true, benchesExcluded: true, notDamage: true, opensDefenseWindow: false });
const inspectionScreen = exactly({ stacking: OWN_MARKER, defDelta: power, attackPowerDelta: power, attackStrikes: "each", expires: "nextHonor", components: ["BossProfileDEF", "BossAttackPower"], neverArmorOrBossGuard: true });
const returnRoute = exactly({ stacking: OWN_MARKER, amount: power, strike: "each", expires: "nextHonor", requireActualGuardMove: true });
const flagPlayer = exactly({ stacking: OWN_MARKER, flag: isText, expires: "nextHonor", scope: "player" });

/** The host procedures, each a check of the exact shape a card may print it in. */
export const BOSS_PROCEDURES = /* @__PURE__ */ Object.freeze({
  retainedCoreBossStage: stageProcedure,
  resumeScenarioArsenalReveal: resumeProcedure,
  coreBossGuardDamageReduction: guardProcedure,
  discardFaceUpBossGuard: discardGuard,
  armNextBossAttackPower: armPower,
  armNextBossAttackPiercing: armPiercing,
  modifyBossProfileDEF: bossDefense,
  markEachPlayerNextAttackAgainstBoss: playerMark,
  removeBarrierFromEachActivePlayerFighter: barrierOff,
  twoSidedInspectionScreen: inspectionScreen,
  returnRouteBossAttackPower: returnRoute,
  flagEventPlayerUntilHonor: flagPlayer,
  // The boss-memo family (docs/bosses-v3.md §16.3): any card may print these; outside a revision 3 Boss fight they do nothing.
  crackBossComposure: exactly({ amount: (value) => isWhole(value, 1, 2) }),
  // A revision 3 Profile: its encounter is the host's (engine/bosses/boss-v3-game.mjs); the card only describes it.
  bossV3Encounter: (op) => op.trigger === "passive" && exactly({})(op),
  postponeBossDeadline: exactly({ turns: 1 }),
});

/**
 * Card moves the host performs for a program ("put the face-up Boss Guard on the bottom of the Boss Arsenal"): a
 * bottomDeck whose options name a host zone, checked to the exact shape. The move is the host's; the then-branch reads
 * whether it happened.
 */
const GUARD_TO_ARSENAL_BOTTOM = { sourceZone: "faceUpBossGuard", destination: "scenarioArsenalBottom", cardInstance: "actualWaitingBossDefense", noShuffle: true, countsAsReplacement: false, nativeEffect: "core.moveCard" };
export function hostCardMoveReasons(op) {
  const exact = op.action === "bottomDeck" && (op.target ?? "self") === "self" && op.amount === 1 && sameJson(Object.entries(op.options).sort(), Object.entries(GUARD_TO_ARSENAL_BOTTOM).sort());
  return exact ? [] : [`${op.action} host move ${op.options.sourceZone}`];
}

/** The triggers the Second Printing Boss host runs for the Boss's ongoing sources, its Profile and its Boss Guard
 * (engine/bosses/boss-game.mjs): its own strikes' passive and declaration effects, every other Attack's declaration,
 * every resolved strike's onHit or onBlock, and afterResolve for every Boss seat event. */
const BOSS_PROFILE_TRIGGERS = /* @__PURE__ */ Object.freeze(["passive", "onAttackDeclared", "onHit", "onBlock", "afterResolve"]);

/** Of each Boss piece (Boss Attacks excepted: they strike like any Attack), the top-level operations the host runs. */
const HOST_RUNS = {
  "Boss Stage": (op) => op.options?.procedure === "retainedCoreBossStage",
  // Its Boss Guard when placed, and its riders as one of the Boss's ongoing sources.
  "Boss Defense": (op) => op.trigger === "onPlay" ? op.options?.procedure === "coreBossGuardDamageReduction" : BOSS_PROFILE_TRIGGERS.includes(op.trigger),
  "Boss Technique": (op) => op.trigger === "onPlay" || op.options?.procedure === "resumeScenarioArsenalReveal",
  "Boss Profile": (op) => BOSS_PROFILE_TRIGGERS.includes(op.trigger),
};

/**
 * Why the Boss host would leave part of a Boss piece's program unrun (empty when it runs all of it). A card is dealt
 * only when its whole program runs, so an operation the host never reaches keeps the card off the table and in
 * COVERAGE.md, instead of being dealt and silently skipped.
 */
export function bossHostReasons(card, program) {
  const runs = HOST_RUNS[card.subtype];
  if (!runs) return [];
  return [...new Set((program ?? []).filter((op) => !runs(op)).map((op) => `${card.subtype} ${op.trigger}: the Boss host does not run it yet`))];
}

const procedureOp = (program, name) => (program ?? []).find((op) => op.options?.procedure === name) ?? null;

/**
 * A Stage card's numbers in the host's terms, read from its program, or null when it prints none. `enrage` is the solo
 * Enrage (co-op never Enrages): { hpAtMost, attacksPerTurn }, or null.
 */
export function stageFromProgram(program) {
  const options = procedureOp(program, "retainedCoreBossStage")?.options;
  if (!options) return null;
  const stats = options.stageStats;
  return {
    hp: stats.hp, coopHp: stats.coopHp, attackBonus: stats.attackBonus, attacksPerTurn: stats.attacksPerTurn, coopAttacksPerTurn: stats.coopAttacksPerRound,
    enrage: stats.enrageThreshold === null ? null : { hpAtMost: stats.enrageThreshold, attacksPerTurn: stats.enragedAttacksPerTurn },
    koXp: options.koXpAward, victoryHeal: options.activeFighterVictoryHeal,
  };
}

/** A Boss Defense's Boss Guard, read from its program: { zone, reduction }, or null when it prints none. */
export function guardFromProgram(program) {
  const options = procedureOp(program, "coreBossGuardDamageReduction")?.options;
  return options ? { zone: options.zone, reduction: options.reduction } : null;
}
