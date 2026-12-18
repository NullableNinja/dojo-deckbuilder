// Boss host conditions (docs/second-printing-bosses-plan.md, step 2, group B): the facts a Boss card's program may ask
// about the Boss seat and the event its Boss Rule hears. The interpreter (engine/effects/effect-program.mjs) accepts a Boss
// condition in exactly the fields listed here and asks the host for its value (`host.bossFact(run, kind, condition)`), then
// compares it with the condition's operator and value like any other condition. A host that seats no Boss answers
// nothing, so outside a Boss fight a Boss condition never holds. Nothing here knows a card's name or ID.
//
// "The event" is what the Boss's ongoing sources (its Profile and its Boss Guard) are hearing: a strike, an Attack
// declared, a Boss Guard placed, a Market purchase. "The source" is the card whose program asks.

const FACT = ["operator", "value"];

/** Each Boss condition and the fields it may print. */
export const BOSS_CONDITION_FIELDS = /* @__PURE__ */ Object.freeze({
  // The Boss seat.
  hasFaceUpBossGuard: FACT,
  faceUpBossGuardZone: FACT,
  previousBossAttackDeclaredZoneThisBossTurn: FACT,
  // Plan question 2: until answered, "Enraged" is the Stage card's Enrage rule.
  soloFinalBossEnragedAtReveal: FACT,
  // The source as Boss Guard.
  sourceIsFaceUpBossGuard: FACT,
  sourceIsMatchingBossGuardForEventAttack: FACT,
  sourceReplacedAsFaceUpBossGuardByNewBossDefense: FACT,
  eventIsAttackConsumingSourceBossGuard: FACT,
  // Who struck whom in the event.
  eventTargetIsSourceBoss: FACT,
  eventIsBossAttack: FACT,
  eventIsPlayerAttackAgainstBoss: FACT,
  eventAttackHasFlow: FACT,
  // Counts this round (the event's own Attack or Guard counted).
  eventPlayerAttackOrdinalAgainstBossThisRound: FACT,
  teamAttackCardOrdinalAgainstBossThisRound: FACT,
  declaredZoneMatchesEventPlayerFirstAttack: FACT,
  eventIsBossGuardReplacement: FACT,
  firstBossGuardReplacementThisRound: FACT,
  firstBossAttackBlockThisRound: FACT,
  // The card an event is about and who played it ("after each player's first Kata play each round resolves").
  eventCardType: FACT,
  eventControllerSide: FACT,
  firstKataPlayByEventPlayerThisRound: FACT,
  // Market purchases, and the flags a Boss Rule leaves on a player until Honor (flagEventPlayerUntilHonor): any named
  // flag, and the "large Market payment" one as a named instance of it.
  eventIsCompletedPlayerMarketPurchase: FACT,
  actualFocusPaidForEventPurchase: FACT,
  targetControllerHasFlag: ["flag", ...FACT],
  targetControllerHasLargeMarketPaymentFlag: FACT,
  // The boss-memo family (docs/bosses-v3.md §16.3), for any card: the opposing Boss's memo and Composure (revision 3).
  targetIsBoss: FACT,
  bossMemoShows: ["what", "zone", ...FACT],
  targetFlustered: FACT,
  strikeAimedAtPart: FACT,
});

/** What a memo can show (`bossMemoShows` `what`). */
export const MEMO_KINDS = /* @__PURE__ */ Object.freeze(["strike", "windup", "guard", "deadline", "part", "status"]);

export const BOSS_CONDITIONS = /* @__PURE__ */ Object.freeze(Object.keys(BOSS_CONDITION_FIELDS));
const KNOWN = new Set(BOSS_CONDITIONS);
export const isBossCondition = (kind) => KNOWN.has(kind);

/** Why a Boss condition is printed in a shape the host cannot answer (its fields are checked with every condition's). */
export function bossConditionReasons(condition) {
  if (condition.kind === "targetControllerHasFlag" && !(typeof condition.flag === "string" && condition.flag.trim())) return ["condition targetControllerHasFlag flag"];
  if (condition.kind === "bossMemoShows") return memoReasons(condition);
  return [];
}

function memoReasons(condition) {
  const reasons = [];
  if (!Array.isArray(condition.what) || !condition.what.length || !condition.what.every((kind) => MEMO_KINDS.includes(kind))) reasons.push("condition bossMemoShows what");
  if (condition.zone !== undefined && !["High", "Mid", "Low"].includes(condition.zone)) reasons.push("condition bossMemoShows zone");
  return reasons;
}
