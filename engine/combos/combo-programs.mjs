// Learned Combos as equipped ultimates (combat-v3 Combo policy, `comboMode` on each card): what the interpreter accepts
// of their choice operations, and the card facts it reads. Framework-free and pure: no state, no randomness.
//
// A Learned Combo's program runs under the "activate" trigger. Its choice operations, each in exactly the shape the
// cards print (every other shape keeps its card blocked under a named reason):
//   select              bind one conscious, legally targetable opposing active fighter ("target"; with the statuses
//                       it must have, where printed), one Attack you played this Yell that is still in your play area
//                       and was wholly Blocked, 1 to 3 of your own cards from your hand, play area, discard pile or
//                       Equipment (by actual type and tag, ready, unbroken, permanent, bought this Ascend, the Defense
//                       that opened this Reversal window), or one status you have
//   snapshot            "that many": how many cards a select bound, within a printed minimum and maximum
//   moveCards           move the cards a select bound to Destroyed, your hand or the top of the deck
//   playPhysicalAttack  play one actual Attack from hand against the bound fighter, with riders that change that
//                       Attack only (+N, "N + a bound count" or "+1 per bound card" first-strike Power, Piercing, any
//                       legal zone, an on-Hit and an after-resolve effect); in a Reversal window, that Attack is the
//                       normal Reversal against the attacker the Block recorded
//   endAttacks          "you cannot play more Attacks this Yell"
//   (card unlocks wave 4)
//   select              also one card a named fighter has equipped (the target's Armor protecting Mid, the attacker's
//                       Weapon or Gear), and an Attack you played earlier this Yell still in your play area
//   moveCards           that named card back to its owner's hand
//   playPhysicalAttack  mode "replay": the selected card again, from the play area, at recordedOriginalTarget (the
//                       fighter its Attack targeted when declared) in its recorded zone or any other legal zone; riders
//                       that ignore a named Armor's DEF, take away your own Weapon ATK, give Flow, "+N per free Hand",
//                       "their summed printed Power instead of its own" (always the higher, decision 243), and on a Hit
//                       discard the named Armor or have the defender discard an Armor covering the strike's zone
//   commitDefense       in a strike's Defense window: one legal Defense from hand as that strike's Defense, with +N
//                       Guard, an on-Block and an after-strike effect (spending your legal unused Tempo, where printed)
//   procurementSwap     discard an equipped Weapon, equip one bought this Ascend from your discard pile
//   revealAndReserve    the cards a select bound stay in hand, revealed and unusable until the Attack is over
// and the plain actions it takes on what it chose (boundOperationReasons): bottom-deck, discard or destroy the bound
// cards, exhaust the bound Equipment, draw "N + a count", gain a count of a status, wash off the chosen status.
// A Combo runs only in a window the engine offers (its own Yell or Ascend, right after its Defense Blocks, or the
// Reversal window that Block opened) and only when its authors call its program complete. Its Attack goes through the
// normal pipeline: costs, Stapled, Reactions, Defenses, Barrier, Reversal windows.

const ZONES = ["High", "Mid", "Low"];
const only = (options, allowed) => Object.keys(options ?? {}).filter((field) => !allowed.includes(field));
/** Deep equality of plain JSON values, whatever the order of their keys (undefined fields are absent). */
const canonical = (value) => Array.isArray(value) ? value.map(canonical) : value && typeof value === "object" ? Object.fromEntries(Object.keys(value).filter((key) => value[key] !== undefined).sort().map((key) => [key, canonical(value[key])])) : value;
const same = (left, right) => JSON.stringify(canonical(left)) === JSON.stringify(canonical(right));

/** The Combo policy's default window: its player's own Yell. */
const OWN_YELL_WINDOW = "Own Yell, between completely resolved actions";
/**
 * The activation windows the engine offers a Learned Combo in, by their printed text:
 *   ownYell     its player's own Yell, between completely resolved actions (a legal action)
 *   afterBlock  right after its player's played Defense Blocks (of a printed tag, where the card names one), before
 *               any after-Block Reaction and the Reversal window; the Combo is offered as a question then
 */
const COMBO_WINDOWS = /* @__PURE__ */ Object.freeze({
  [OWN_YELL_WINDOW]: { kind: "ownYell" },
  "Reaction immediately after your played Defense Blocks": { kind: "afterBlock" },
  "Reaction immediately after your played Defense Blocks, before its normal Reversal window": { kind: "afterBlock" },
  "Reaction immediately after your played Dodge Defense Blocks": { kind: "afterBlock", defenseTag: "Dodge" },
  // reversal: offered in the Reversal window its player's played Defense opened (a Low Block, where printed), as a
  // way to make that normal Reversal; the Combo's Attack is the Reversal and spends the once-a-round allowance.
  // ownAscend: its player's own Ascend, between completely resolved purchases (a legal action, like the Yell's).
  "Own Ascend, between completely resolved purchases": { kind: "ownAscend" },
  "Own Ascend before purchase": { kind: "ownAscend" },
  "Declaration of your already-legal unused normal Reversal, before its Reaction Window": { kind: "reversal" },
  // defenseCommit: offered beside the Defense cards when a strike asks its player for a Defense; the Combo commits one
  // legal Defense from hand for that strike (its riders change that Defense only).
  "Incoming strike Reaction Window, immediately before committing one legal Defense": { kind: "defenseCommit" },
  "Normal Reversal window after your played Defense Blocks Low": { kind: "reversal", blockZone: "Low" },
});
/** A Learned Combo's window, or null when it prints one the engine does not offer. */
export const comboWindow = (activationWindow) => COMBO_WINDOWS[activationWindow] ?? null;
/** The authors' own disclosure of a program that leaves part of the printed payoff out. */
const COMPLETE_PROGRAM = "complete-proposed";

/** Reasons a Learned Combo cannot run as printed beyond its operations: its window, and an incomplete program. */
export function learnedComboReasons(card) {
  if (card?.designType !== "Learned Combo") return [];
  const reasons = [];
  const window = card.combo?.activationWindow;
  if (!comboWindow(window)) reasons.push(`combo window ${window}`);
  if (card.programCoverage !== undefined && card.programCoverage !== COMPLETE_PROGRAM) reasons.push(`combo program ${card.programCoverage}`);
  return reasons;
}

// ---------- Card facts the choice operations filter on ----------

/** A card's printed zones; "Any" names no specific zone (Combo policy: "A printed Any is not a printed specific zone"). */
export const printedSpecificZones = (card) => String(card?.zone ?? "").split(/\s*[,/]\s*/).filter((zone) => ZONES.includes(zone));
const hasTag = (card, tag) => Boolean(card?.tags?.includes(tag));

/** Card-filter fields for actual tags and printed zones (read with the interpreter's type filter). */
export const ACTUAL_FILTER_FIELDS = ["actualType", "actualTag", "actualTagIncludesAny", "printedZoneIncludes", "anyDoesNotMatch"];
export function matchesActualFilter(card, filter = {}) {
  if (filter.actualTag !== undefined && !hasTag(card, filter.actualTag)) return false;
  if (filter.actualTagIncludesAny !== undefined && !filter.actualTagIncludesAny.some((tag) => hasTag(card, tag))) return false;
  if (filter.printedZoneIncludes !== undefined && !printedSpecificZones(card).includes(filter.printedZoneIncludes)) return false;
  return true;
}
export function actualFilterReasons(filter = {}) {
  const reasons = [];
  if (filter.actualTagIncludesAny !== undefined && (!Array.isArray(filter.actualTagIncludesAny) || !filter.actualTagIncludesAny.length)) reasons.push("filter actualTagIncludesAny");
  if (filter.printedZoneIncludes !== undefined && !ZONES.includes(filter.printedZoneIncludes)) reasons.push(`filter printedZoneIncludes ${filter.printedZoneIncludes}`);
  // "The inspected cards need not contain one": a reminder that the pick may be empty, nothing more.
  if (filter.anyDoesNotMatch !== undefined && filter.anyDoesNotMatch !== true) reasons.push("filter anyDoesNotMatch");
  return reasons;
}

// ---------- select ----------

/** "Choose a conscious, legally targetable opposing active fighter", bound for what follows. */
const TARGET_SELECT = { operation: "select", owner: "opponent", from: "activeFighters", min: 1, max: 1, filter: { conscious: true, legallyTargetable: true }, distinctInstances: true };
const STATUSES = ["Ink Blot", "Scorch", "Laminate", "Stapled", "Denied", "Paper Cut", "Wet Floor", "Crumpled", "Barrier", "Rush Order"];
/** "... with Wet Floor (and Scorch) who can take Laminate": the statuses the fighter must have, and one it must be able to
 * take now (Laminate's reapplication lock), where the card prints them. */
const targetStatusFilterKnown = ({ conscious: _c, legallyTargetable: _l, withStatuses, canTakeStatus, ...rest } = {}) => !Object.keys(rest).length
  && (withStatuses === undefined || (Array.isArray(withStatuses) && withStatuses.length > 0 && withStatuses.every((name) => STATUSES.includes(name))))
  && (canTakeStatus === undefined || STATUSES.includes(canTakeStatus));
export const isTargetSelect = (options) => typeof options?.bind === "string" && targetStatusFilterKnown(options.filter)
  && same({ ...options, bind: undefined, filter: { ...options.filter, withStatuses: undefined, canTakeStatus: undefined } }, { ...TARGET_SELECT, bind: undefined });
/** "Choose an Attack you played earlier this Yell, still in your play area, whose every strike was Blocked". */
const BLOCKED_ATTACK_SELECT = { operation: "select", owner: "self", from: "playArea", min: 1, max: 1, filter: { actualType: "Attack", playedThisYell: true, completeAction: true, allStrikesBlocked: true, movable: true }, distinctInstances: true };
// (Printed with or without "movable": the card is replayed or moved from the play area either way.)
export const isBlockedAttackSelect = (options) => typeof options?.bind === "string"
  && [BLOCKED_ATTACK_SELECT, { ...BLOCKED_ATTACK_SELECT, filter: { ...BLOCKED_ATTACK_SELECT.filter, movable: undefined } }].some((shape) => same({ ...options, bind: undefined }, { ...shape, bind: undefined }));

// ---------- Bound selections: your own cards and statuses a Combo chooses, and what it then does with them ----------

/** The piles a Combo may choose your own cards from, by the name the cards print (the play area excludes Equipment). */
export const SELECT_ZONES = /* @__PURE__ */ Object.freeze({ hand: "hand", playArea: "played", personalDiscard: "discard", ownEquipped: "equipment" });
const CARD_TYPES = ["Attack", "Defense", "Kata", "Consumable", "Weapon", "Armor", "Gear", "Junk"];
/** Yes/no facts a card select may print, each with the one value it may print. */
// exactEnablingDefenseOfCurrentNormalReversal: the very Defense whose Block opened this Reversal window.
// paidOrdinaryMarketPurchaseThisAscend: a card its player bought, paying Focus, from the ordinary Market this Ascend.
// playedThisYell: an Attack its player played earlier this Yell (still in the play area). numericPrintedPower: a card
// printing a number as its Attack Power. distinctFromSelectedAttack: never the Attack the Combo then plays (every pick
// of a hand card already leaves that Attack possible; see comboActivationReady).
const SELECT_FLAGS = /* @__PURE__ */ Object.freeze({ movable: true, destroyable: true, permanent: true, ready: true, unbroken: true, ongoing: false, finalUseReserved: false, exactEnablingDefenseOfCurrentNormalReversal: true, paidOrdinaryMarketPurchaseThisAscend: true, playedThisYell: true, numericPrintedPower: true, distinctFromSelectedAttack: true });
/** The printed piles of a select or a move ("hand", or "hand" and "playArea" together). */
export const selectPiles = (from) => [].concat(from ?? []);
const pilesKnown = (from) => {
  const piles = selectPiles(from);
  return piles.length > 0 && piles.every((pile) => SELECT_ZONES[pile]) && (piles.length === 1 || piles.every((pile) => ["hand", "playArea"].includes(pile)));
};
const isCount = (value) => Number.isInteger(value) && value >= 1;

/** "Choose 1 (to 3) of your own cards from a pile": bound by name for what follows. `hands` (a composition's) names
 * the Hands a chosen Weapon occupies. */
export function isCardSelect(options) {
  if (options?.operation !== "select" || typeof options.bind !== "string" || options.owner !== "self" || !pilesKnown(options.from)) return false;
  if (only(options, ["operation", "bind", "owner", "from", "filter", "min", "max", "distinctInstances"]).length || options.distinctInstances !== true) return false;
  if (!isCount(options.min) || !isCount(options.max) || options.min > options.max) return false;
  const filter = options.filter ?? {};
  if (only(filter, ["actualType", "actualTag", "hands", ...Object.keys(SELECT_FLAGS)]).length || (filter.actualTag !== undefined && typeof filter.actualTag !== "string")) return false;
  if (filter.actualType !== undefined && !CARD_TYPES.includes(filter.actualType)) return false;
  if (filter.hands !== undefined && !isCount(filter.hands)) return false;
  return Object.entries(SELECT_FLAGS).every(([flag, value]) => filter[flag] === undefined || filter[flag] === value);
}
/** The facts a card select filters on, as the host knows them about one card. */
export function cardSelectAccepts(card, filter = {}, facts = {}) {
  if (filter.actualType !== undefined && facts.actualType !== filter.actualType) return false;
  if (filter.actualTag !== undefined && !hasTag(card, filter.actualTag)) return false;
  if (filter.hands !== undefined && facts.hands !== filter.hands) return false;
  if (filter.permanent && !facts.permanent) return false;
  if (filter.ready && !facts.ready) return false;
  if (filter.unbroken && facts.broken) return false;
  if (filter.exactEnablingDefenseOfCurrentNormalReversal && !facts.enablingDefense) return false;
  if (filter.paidOrdinaryMarketPurchaseThisAscend && !facts.boughtThisAscend) return false;
  if (filter.playedThisYell && !facts.playedThisYell) return false;
  if (filter.numericPrintedPower && !Number.isFinite(Number(card?.stats?.["Attack Power"]))) return false;
  // "Ongoing Katas are ineligible"; an item whose final use is reserved for an action in progress is not free to choose.
  if (filter.ongoing === false && facts.ongoing) return false;
  if (filter.finalUseReserved === false && facts.reserved) return false;
  return !(filter.movable || filter.destroyable) || !facts.reserved;
}

/** "Remove all stacks of 1 chosen negative status from your fighter": a status you actually have (decision 226). */
export const isStatusSelect = (options) => typeof options?.bind === "string" && Array.isArray(options.allowedStatuses) && options.allowedStatuses.length > 0
  && same({ ...options, bind: undefined, allowedStatuses: undefined }, { operation: "select", from: "selfStatuses", min: 1, max: 1, requirePositiveStacks: true });

// ---------- Opposing Equipment: a fighter's equipped card the Combo names ----------

/** The facts a choice of an opposing fighter's equipped card may print, each with the one value it may print:
 * returnable (it can go back to its owner's hand), selectable (it can be named), protectsZone (an Armor covering it). */
const OPPOSING_EQUIPMENT_TYPES = ["Weapon", "Armor", "Gear"];
const opposingEquipmentFilterKnown = ({ actualType, returnable, selectable, protectsZone, ...rest } = {}) => !Object.keys(rest).length
  && OPPOSING_EQUIPMENT_TYPES.includes(actualType) && [returnable, selectable].every((flag) => flag === undefined || flag === true)
  && (protectsZone === undefined || (actualType === "Armor" && ZONES.includes(protectsZone)));
/** A fighter bound earlier by name (the target a select chose, or the attacker a Block recorded), never "self". */
const isFighterName = (name) => typeof name === "string" && !["self", "opponent"].includes(name);
/** "Choose 1 of the target's (the attacker's) equipped Armor protecting Mid": one card that fighter has equipped, named by
 * the Combo's player and bound for what follows. */
export const isOpposingEquipmentSelect = (options) => options?.operation === "select" && typeof options.bind === "string" && isFighterName(options.owner) && options.from === "equipped"
  && opposingEquipmentFilterKnown(options.filter) && same({ ...options, bind: undefined, owner: undefined, filter: undefined }, { operation: "select", from: "equipped", min: 1, max: 1, distinctInstances: true });
/** "Return that card to its owner's hand": the opposing equipped card a select bound (from "<fighter>Equipment"). */
const OWNER_EQUIPMENT = /^([A-Za-z]\w*)Equipment$/;
export const equipmentOwnerName = (from) => OWNER_EQUIPMENT.exec(String(from ?? ""))?.[1] ?? null;
export const isOpposingEquipmentReturn = (options) => options?.operation === "moveCards" && typeof options.bind === "string" && isFighterName(equipmentOwnerName(options.from))
  && same({ ...options, bind: undefined, from: undefined }, { operation: "moveCards", to: "ownerHand", mandatoryPayment: true, preserveCondition: true });

// ---------- snapshot ----------

/** "That many" (how many cards a select bound), "their summed printed Power" (of the cards a select bound) and "per
 * free Hand" (the Hands no equipped card occupies, counted as the Combo is used), within a printed minimum and maximum. */
const SNAPSHOT_FORMULAS = [/^count\(([A-Za-z]\w*)\)$/, /^printedPower\(([A-Za-z]\w*)\)$/];
const FACT_FORMULAS = ["freeHands(self)"];
export const snapshotSource = (options) => SNAPSHOT_FORMULAS.map((formula) => formula.exec(String(options?.formula ?? ""))?.[1]).find(Boolean) ?? null;
/** What a snapshot counts: "count" or "printedPower" of a bound selection, or a fact about its player ("freeHands"). */
export const snapshotKind = (options) => String(options?.formula ?? "").split("(")[0];
export const isSnapshot = (options) => options?.operation === "snapshot" && typeof options.bind === "string" && (Boolean(snapshotSource(options)) || FACT_FORMULAS.includes(options.formula))
  && !only(options, ["operation", "bind", "formula", "min", "max"]).length && Number.isInteger(options.min) && options.min >= 0 && isCount(options.max) && options.min <= options.max;

/** Move the cards a select bound: to Destroyed, your hand, or the top of your deck. */
const MOVE_DESTINATIONS = ["destroyed", "hand", "deckTop"];
const isBoundMove = (options) => typeof options?.bind === "string" && options.operation === "moveCards" && pilesKnown(options.from) && MOVE_DESTINATIONS.includes(options.to)
  && !only(options, ["operation", "bind", "from", "to", "mandatoryPayment", "preserveCondition"]).length
  && [options.mandatoryPayment, options.preserveCondition].every((flag) => flag === undefined || flag === true);

/**
 * The plain actions a Combo prints on what it chose (each in exactly this shape), or null for any other operation:
 *   bottomDeck / discard / destroyJunk  the bound cards, from their pile, to the bottom of the deck / the discard pile /
 *                                       Destroyed (a mandatory payment)
 *   exhaustSource                       the bound Equipment (no wear: "exhausting keeps passive stats")
 *   draw                                "N + a bound count" cards, within its printed minimum and maximum
 *   applyStatus                         a bound count of stacks, at most the printed maximum
 *   removeStatus                        every stack of the status a select bound
 */
const BOUND_MOVES = { bottomDeck: "deckBottom", discard: "personalDiscard", destroyJunk: "destroyed" };
export function boundOperationReasons(op) {
  const options = op.options ?? {};
  const self = (op.target ?? "self") === "self";
  const label = (detail) => [`${op.action} ${detail}`];
  if (BOUND_MOVES[op.action] && typeof options.bind === "string") {
    const exact = self && op.amount === undefined && pilesKnown(options.from) && options.to === BOUND_MOVES[op.action] && options.mandatoryPayment === true
      && !only(options, ["bind", "from", "to", "mandatoryPayment", "order", "preserveCondition"]).length && [undefined, "controller"].includes(options.order) && [undefined, true].includes(options.preserveCondition);
    return exact ? [] : label("option bind, to, mandatoryPayment");
  }
  if (op.action === "exhaustSource" && typeof options.bind === "string") {
    const exact = op.target === "chosenEquipment" && same(options, { bind: options.bind, mandatoryPayment: true, ignorePassiveStats: false, naturalWear: false });
    return exact ? [] : label("option bind, mandatoryPayment, ignorePassiveStats, naturalWear");
  }
  if (op.action === "draw" && options.amountFormula !== undefined) {
    const exact = self && op.amount === undefined && formulaParts(options.amountFormula) && !only(options, ["amountFormula", "min", "max"]).length && isCount(options.min) && isCount(options.max) && options.min <= options.max;
    return exact ? [] : label("option amountFormula, min, max");
  }
  if (op.action === "applyStatus" && options.amountFrom !== undefined) {
    const exact = self && typeof options.amountFrom === "string" && isCount(options.maxApplied) && !only(options, ["amountFrom", "maxApplied", "definition"]).length && typeof op.status === "string";
    return exact ? [] : label("option amountFrom, maxApplied");
  }
  if (op.action === "removeStatus" && options.statusFrom !== undefined) {
    const exact = self && op.status === undefined && op.amount === undefined && same(options, { statusFrom: options.statusFrom, allStacks: true, explicitRemoval: true, noTearDamage: true, preserveLaminateReapplicationLock: true }) && typeof options.statusFrom === "string";
    return exact ? [] : label("option statusFrom, allStacks, preserveLaminateReapplicationLock");
  }
  return null;
}
/** The names an operation reads from earlier choices of its program (bound cards, counts, statuses). */
function namesRead(op) {
  const options = op.options ?? {};
  const names = [];
  if (typeof options.bind === "string" && (BOUND_MOVES[op.action] || op.action === "exhaustSource" || (options.operation === "moveCards" && options.bind !== undefined))) names.push(options.bind);
  if (options.operation === "snapshot") names.push(snapshotSource(options));
  if (options.operation === "revealAndReserve") names.push(options.bind);
  if (op.action === "draw" && options.amountFormula) names.push(formulaParts(options.amountFormula)?.bound);
  for (const field of ["amountFrom", "statusFrom", "sourceBind", "oldBind", "boughtBind"]) if (typeof options[field] === "string") names.push(options[field]);
  // What the riders of a played Attack or a committed Defense read (a count, a named Armor, a named Gear).
  if (["playPhysicalAttack", "commitDefense"].includes(options.operation)) names.push(...riderNamesRead(options.program ?? []));
  return names.filter(Boolean);
}
function riderNamesRead(riders) {
  return riders.flatMap((rider) => {
    const options = rider.options ?? {};
    const own = ["amountFrom", "replacePrintedPowerFrom", "armorBind"].map((field) => options[field]).filter((name) => typeof name === "string");
    if (options.operation === "moveCards" && typeof options.bind === "string") own.push(options.bind);
    return [...own, ...riderNamesRead([].concat(rider.then ?? []))];
  });
}
/** The names an operation binds for what follows. */
const namesBound = (op) => {
  const options = op.options ?? {};
  if (op.options?.operation === "select" || isSnapshot(options)) return [options.bind];
  return typeof options.bindActualRemoved === "string" ? [options.bindActualRemoved] : [];
};

// ---------- playPhysicalAttack ----------

const PLAY_ATTACK = { from: "hand", owner: "self", min: 1, max: 1, mode: "play", bind: "attack", mandatoryCostPreflight: true, provenance: "comboRoot" };
const PLAY_ATTACK_FIELDS = ["operation", ...Object.keys(PLAY_ATTACK), "filter", "targetBind", "program", "declaredZone", "commitNormalAllowance", "requiresEnablingDefenseTag"];
/** "Make your legal normal Reversal" with the Combo: against the attacker whose Attack your Defense Blocked, spending the
 * once-a-round allowance (after a Defense of a printed tag, where the card names one). */
export const isReversalPlay = (options) => options?.mode === "normalReversal";
const reversalPlayReasons = (options) => options.targetBind === "recordedAttacker" && options.commitNormalAllowance === true
  && (options.requiresEnablingDefenseTag === undefined || typeof options.requiresEnablingDefenseTag === "string") ? [] : ["playPhysicalAttack reversal shape"];
const ATTACK_FILTER_FIELDS = ["actualTag", "actualTagIncludesAny", "legalDeclaredZone", "printedStrikeCount", "printedRepeat", "nestedAttackPermission"];
/** "A single-strike Attack whose printed action has no repeat or nested Attack permission": exactly these values. */
const SINGLE_STRIKE = { printedStrikeCount: 1, printedRepeat: false, nestedAttackPermission: false };
const STRIKE_FILTER_FIELDS = Object.keys(SINGLE_STRIKE);
const singleStrikeFilterReasons = (filter) => STRIKE_FILTER_FIELDS.some((field) => filter[field] !== undefined) && !STRIKE_FILTER_FIELDS.every((field) => filter[field] === SINGLE_STRIKE[field])
  ? [`playPhysicalAttack filter ${STRIKE_FILTER_FIELDS.join(", ")}`] : [];
/** What an Attack card prints about its own strikes, read from its program: one strike, plus one for each repeat it
 * prints; whether it prints a repeat; whether it lets its player play another Attack. */
export function printedStrikeFacts(program = []) {
  const ops = [];
  const walk = (node) => { if (Array.isArray(node)) node.forEach(walk); else if (node && typeof node === "object") { if (node.action) ops.push(node); Object.values(node).forEach(walk); } };
  walk(program);
  const repeats = ops.filter((op) => op.action === "repeatStrike").reduce((total, op) => total + (Number.isInteger(op.amount) ? op.amount : 1), 0);
  return { printedStrikeCount: 1 + repeats, printedRepeat: repeats > 0, nestedAttackPermission: ops.some((op) => op.options?.operation === "playPhysicalAttack") };
}
const ANY_ZONE = { zones: ZONES, chooseBeforeReactions: true, respectProhibitions: true };
const ACTION_LIMIT = { per: "action", max: 1 };
const FIRST_STRIKE = { strikeOrdinals: [1] };
/** "N + bound" (or "bound + N"), a computed amount: the constant and the name of a count bound earlier ("2 + sleeves"). */
const FORMULA = /^(\d+) \+ ([A-Za-z]\w*)$/;
const FORMULA_NAME_FIRST = /^([A-Za-z]\w*) \+ (\d+)$/;
export function formulaParts(formula) {
  const text = String(formula ?? "");
  const match = FORMULA.exec(text);
  if (match) return { base: Number(match[1]), bound: match[2] };
  const named = FORMULA_NAME_FIRST.exec(text);
  return named ? { base: Number(named[2]), bound: named[1] } : null;
}

const conditionsAre = (op, ...allowed) => allowed.some((conditions) => same(op.conditions ?? [], conditions));
const HIT = [{ kind: "attackHit", value: true }];
const FIRST_STRIKE_HIT = [...HIT, { kind: "strikeOrdinal", value: 1 }];
const FINISHED = [{ kind: "selectedActionFinished", value: true }];

/** Riders a played Attack prints that act on its own side (target "self"): its own Weapons add no ATK to it ("your
 * Weapons add no ATK bonus to any of its strikes"), and the strike ignores the Armor DEF of the Armor a select named. */
const SELF_RIDERS = {
  suppressOwnWeaponAttackBonus: (op, options) => op.trigger === "activate" && same(options, { operation: "suppressOwnWeaponAttackBonus", allStrikes: true }),
  ignoreChosenArmor: (op, options) => op.trigger === "onAttackDeclared" && typeof options.armorBind === "string" && same(options, { operation: "ignoreChosenArmor", armorBind: options.armorBind, strikeOrdinal: 1 }),
};
export const selfRiderOperation = (op) => op?.action === "choice" && op.target === "self" && SELF_RIDERS[op.options?.operation]?.(op, plainOptions(op)) ? op.options.operation : null;
const plainOptions = (op) => { const { nativeEffect: _label, ...options } = op.options ?? {}; return options; };

/** A rider on the played Attack, in one of the exact shapes the cards print. */
function riderReasons(op, inspectOp, strikes = 1) {
  const reasons = [];
  const named = `playPhysicalAttack rider ${op.trigger} ${op.action}`;
  const options = plainOptions(op);
  if (selfRiderOperation(op)) return [];
  if (op.target !== "source") return [named];
  if (boundedRepeat(op)) return [];
  if (op.trigger === "onAttackDeclared" && op.action === "modifyAttackPower") {
    // "Only the second strike gets +2 Power": a fixed change to one later strike the Attack actually makes.
    const laterStrike = strikes > 1 && Number.isInteger(op.amount) && Array.isArray(options.strikeOrdinals) && options.strikeOrdinals.length === 1
      && Number.isInteger(options.strikeOrdinals[0]) && options.strikeOrdinals[0] > 1 && options.strikeOrdinals[0] <= strikes && same(options, { strikeOrdinals: options.strikeOrdinals });
    if (laterStrike) return [];
    const formula = options.amountFormula !== undefined && formulaParts(options.amountFormula);
    const fixed = Number.isInteger(op.amount) && same(options, FIRST_STRIKE);
    const computed = formula && op.amount === undefined && same(only(options, ["amountFormula", "min", "max"]).sort(), ["strikeOrdinals"]) && same(options.strikeOrdinals, [1]) && Number.isInteger(options.min) && Number.isInteger(options.max) && options.min <= options.max;
    // "+1 per item exhausted this way, maximum +3" (or "+2 per free Hand, maximum +4"): a count bound earlier, capped.
    const counted = op.amount === undefined && typeof options.amountFrom === "string" && isCount(options.max) && (options.per === undefined || isCount(options.per))
      && same(options, { strikeOrdinals: [1], amountFrom: options.amountFrom, max: options.max, per: options.per });
    // "Its first strike may use their summed printed Power, capped at 6, instead of its own": always the higher (decision
    // 243), so the strike gains the difference when the bound sum (capped) beats the Attack's own printed Power.
    const replaced = op.amount === undefined && typeof options.replacePrintedPowerFrom === "string" && isCount(options.max)
      && same(options, { strikeOrdinals: [1], replacePrintedPowerFrom: options.replacePrintedPowerFrom, max: options.max });
    return fixed || computed || counted || replaced ? [] : [named];
  }
  if (op.trigger === "onAttackDeclared" && op.action === "piercing") return Number.isInteger(op.amount) && op.amount > 0 && same(options, { ...FIRST_STRIKE, matchingArmorOnly: true }) ? [] : [named];
  if (op.trigger === "onAttackDeclared" && op.action === "chooseZone") return same(options, ANY_ZONE) ? [] : [named];
  // "The Attack gains Flow" (the normal first-Flow draw limit applies; a Reversal never draws from Flow, decision 243).
  if (op.trigger === "onAttackDeclared" && op.action === "grantFlow") return op.amount === undefined && same(options, { normalFirstFlowPerTurnDrawLimit: true }) ? [] : [named];
  if (op.action === "conditional" && same(op.limit, ACTION_LIMIT) && !Object.keys(options).length && !op.else) {
    const shaped = (op.trigger === "onHit" && conditionsAre(op, HIT, FIRST_STRIKE_HIT)) || (op.trigger === "afterResolve" && conditionsAre(op, FINISHED));
    if (!shaped) return [named];
    for (const child of [].concat(op.then ?? [])) inspectOp(child, reasons);
    return reasons;
  }
  return [named];
}

/** "Replay it against the same fighter": the selected card, from the play area, at the fighter its recorded Attack
 * targeted when declared, in its recorded zone (or, where printed, in any other legal zone). */
const RECORDED_TARGET = "recordedOriginalTarget";
const RECORDED_ZONE = "recordedOriginalZone";
const REPLAY_FIELDS = ["operation", "sourceBind", "mode", "target", "zone", "zoneMustDifferFrom", "provenance", "mandatoryCostPreflight", "program"];
export const isReplay = (options) => options?.operation === "playPhysicalAttack" && options.mode === "replay";
function replayReasons(options, inspectOp) {
  const reasons = [];
  const zoned = (options.zone === RECORDED_ZONE) !== (options.zoneMustDifferFrom === RECORDED_ZONE);
  if (only(options, REPLAY_FIELDS).length || typeof options.sourceBind !== "string" || options.target !== RECORDED_TARGET || !zoned || options.provenance !== "comboRoot" || options.mandatoryCostPreflight !== true) reasons.push("playPhysicalAttack replay shape");
  // Another zone: the replay's riders must let it choose one.
  if (options.zoneMustDifferFrom === RECORDED_ZONE && !grantsAnyZone(options.program)) reasons.push("playPhysicalAttack replay zone");
  if (!Array.isArray(options.program)) reasons.push("playPhysicalAttack program");
  for (const rider of options.program ?? []) reasons.push(...riderReasons(rider, inspectOp));
  return reasons;
}

function playAttackReasons(options, inspectOp) {
  if (isReplay(options)) return replayReasons(options, inspectOp);
  const reasons = [];
  const reversal = isReversalPlay(options);
  if (only(options, PLAY_ATTACK_FIELDS).length || Object.entries(PLAY_ATTACK).some(([key, value]) => options[key] !== (key === "mode" && reversal ? "normalReversal" : value))) reasons.push("playPhysicalAttack shape");
  if (reversal) reasons.push(...reversalPlayReasons(options));
  else if (options.targetBind !== "target" || options.commitNormalAllowance !== undefined || options.requiresEnablingDefenseTag !== undefined) reasons.push(`playPhysicalAttack target ${options.targetBind}`);
  const filter = options.filter ?? {};
  if (only(filter, ATTACK_FILTER_FIELDS).length) reasons.push(`playPhysicalAttack filter ${only(filter, ATTACK_FILTER_FIELDS).join(", ")}`);
  reasons.push(...actualFilterReasons(filter), ...singleStrikeFilterReasons(filter));
  // "Play a High Attack": the zone it must be legally declared in is the zone it is declared in.
  if ((filter.legalDeclaredZone !== undefined || options.declaredZone !== undefined) && (!ZONES.includes(filter.legalDeclaredZone) || filter.legalDeclaredZone !== options.declaredZone)) reasons.push("playPhysicalAttack declared zone");
  if (!Array.isArray(options.program)) reasons.push("playPhysicalAttack program");
  const strikes = boundedRepeatOf(options.program ?? []);
  // A bounded repeat ("repeat its strike exactly once") needs a single-strike Attack, so the cap is exact.
  if (strikes > 1 && !STRIKE_FILTER_FIELDS.every((field) => filter[field] === SINGLE_STRIKE[field])) reasons.push("playPhysicalAttack repeat of a multi-strike Attack");
  for (const rider of options.program ?? []) reasons.push(...riderReasons(rider, inspectOp, strikes));
  return reasons;
}

/**
 * "Repeat its strike exactly once against the same fighter in the same zone" (one Attack-card play, not two; it copies
 * no play text and stops once the target is K.O.'d): the rider in exactly that shape. Its strikes are the Attack's total.
 */
const BOUNDED_REPEAT = { sameTarget: true, sameZone: true, clonePlay: false, duplicateOnPlayText: false, stopOnKO: true };
export function boundedRepeat(rider) {
  const options = plainOptions(rider);
  const shaped = rider?.trigger === "onAttackDeclared" && rider.action === "repeatStrike" && rider.target === "source" && rider.amount === 1
    && Number.isInteger(options.totalStrikeCap) && options.totalStrikeCap === 1 + rider.amount && same(options, { ...BOUNDED_REPEAT, totalStrikeCap: options.totalStrikeCap });
  return shaped ? { strikes: options.totalStrikeCap } : null;
}
/** How many strikes the played Attack makes: 1, or the total a bounded repeat rider gives it. */
const boundedRepeatOf = (riders) => riders.map(boundedRepeat).find(Boolean)?.strikes ?? 1;

// ---------- commitDefense ----------

/** "Commit a legal Defense (with +N Guard for this strike)": one Defense from hand covering the incoming strike, played
 * as this strike's Defense (spending your legal unused Tempo on it, where printed); riders change that Defense only. */
const COMMIT_DEFENSE = { operation: "commitDefense", from: "hand", owner: "self", filter: {}, min: 1, max: 1, bind: "defense", mandatoryCostPreflight: true, provenance: "comboRoot" };
export const isDefenseCommit = (options) => options?.operation === "commitDefense";
const BLOCKED = [{ kind: "attackBlocked", value: true }];
function defenseRiderReasons(op, inspectOp) {
  const named = [`commitDefense rider ${op.trigger} ${op.action}`];
  const options = plainOptions(op);
  if (op.target !== "source") return named;
  if (op.trigger === "onDefenseDeclared" && op.action === "modifyGuard") return isCount(op.amount) && same(options, { duration: "thisStrike" }) ? [] : named;
  if (op.action === "conditional" && same(op.limit, ACTION_LIMIT) && !Object.keys(options).length && !op.else
    && ((op.trigger === "onBlock" && conditionsAre(op, BLOCKED)) || (op.trigger === "afterResolve" && conditionsAre(op, FINISHED)))) {
    const reasons = [];
    for (const child of [].concat(op.then ?? [])) inspectOp(child, reasons);
    return reasons;
  }
  return named;
}
function commitDefenseReasons(options, inspectOp) {
  const reasons = [];
  if (!same({ ...options, program: undefined, spendTempo: undefined }, COMMIT_DEFENSE) || ![undefined, true].includes(options.spendTempo)) reasons.push("commitDefense shape");
  if (!Array.isArray(options.program)) reasons.push("commitDefense program");
  for (const rider of options.program ?? []) reasons.push(...defenseRiderReasons(rider, inspectOp));
  return reasons;
}

// ---------- Equipment the Combo names and what happens to it ----------

/** "Discard that same Armor if still equipped" (on the first Hit, against the fighter the select named it on). */
const isChosenArmorDiscard = (options) => typeof options.armorBind === "string" && same(options, { operation: "discardChosenArmorOnFirstHit", armorBind: options.armorBind, originalTargetOnly: true });
/** "The defender discards 1 of their equipped Armor covering that zone, of their choice": the struck fighter's
 * controller chooses among the Armor covering the strike's zone (none: nothing happens). */
const DEFENDER_DISCARDS_ARMOR = { operation: "defenderDiscardsEquipped", filter: { actualType: "Armor", coversStrikeZone: true }, amount: 1, chooser: "defender" };
const isDefenderEquipmentDiscard = (options) => same(options, DEFENDER_DISCARDS_ARMOR);
/** "Discard 1 Weapon equipped to your fighter, then Equip the bought Weapon from discard, obeying all costs and slots. It
 * enters ready and grants no printed Equip Focus." */
const PROCUREMENT_SWAP = { operation: "procurementSwap", purchaseScope: "thisAscendOrdinaryMarket", obeyAllSlotsAndCosts: true, mandatoryPayment: true, suppressPrintedEquipFocus: true, preserveCondition: true };
const isProcurementSwap = (options) => typeof options?.oldBind === "string" && typeof options.boughtBind === "string" && same({ ...options, oldBind: undefined, boughtBind: undefined }, PROCUREMENT_SWAP);
/** "Reveal and reserve them": the cards a select bound stay in hand, revealed, and cannot be used until the action ends. */
const isRevealReserve = (options) => typeof options?.bind === "string" && same(options, { operation: "revealAndReserve", bind: options.bind, release: "afterAttack" });

/** Does this filter accept the Attack (its actual tags), and may it be declared in the zone the filter names? */
export function attackFilterAccepts(card, filter = {}, legalZones = [], strikeFacts = printedStrikeFacts()) {
  if (!matchesActualFilter(card, filter)) return false;
  if (STRIKE_FILTER_FIELDS.some((field) => filter[field] !== undefined && filter[field] !== strikeFacts[field])) return false;
  return filter.legalDeclaredZone === undefined || legalZones.includes(filter.legalDeclaredZone);
}
/** The rider that lets the played Attack use any legal zone. */
export const grantsAnyZone = (riders = []) => riders.some((rider) => rider.trigger === "onAttackDeclared" && rider.action === "chooseZone");

// ---------- endAttacks ----------

const END_ATTACKS = { operation: "endAttacks", expires: "thisYellEnd", subject: "originalSourceFighter" };

/**
 * Reasons a Learned Combo choice operation cannot run, or null when the operation is not one of these. `inspectOp`
 * is the interpreter's own inspector, for the effects a rider runs.
 */
export function comboChoiceReasons(op, inspectOp) {
  const options = op.options ?? {};
  if (selfRiderOperation(op)) return [];
  if (options.operation === "select") return isTargetSelect(options) || isBlockedAttackSelect(options) || isCardSelect(options) || isStatusSelect(options) || isOpposingEquipmentSelect(options) ? [] : [`choice operation select from ${options.from}`];
  if (options.operation === "snapshot") return isSnapshot(options) ? [] : ["choice operation snapshot"];
  // A move of cards bound earlier (a Location's own moves have no binding and are read by the interpreter).
  if (options.operation === "moveCards" && options.bind !== undefined) return isBoundMove(options) || isOpposingEquipmentReturn(options) ? [] : ["moveCards shape"];
  if (options.operation === "playPhysicalAttack") return playAttackReasons(options, inspectOp);
  if (options.operation === "commitDefense") return commitDefenseReasons(options, inspectOp);
  if (options.operation === "endAttacks") return same(options, END_ATTACKS) ? [] : ["endAttacks shape"];
  if (options.operation === "discardChosenArmorOnFirstHit") return isChosenArmorDiscard(plainOptions(op)) ? [] : ["choice operation discardChosenArmorOnFirstHit"];
  if (options.operation === "defenderDiscardsEquipped") return op.target === "opponent" && isDefenderEquipmentDiscard(plainOptions(op)) ? [] : ["choice operation defenderDiscardsEquipped"];
  if (options.operation === "procurementSwap") return isProcurementSwap(plainOptions(op)) ? [] : ["choice operation procurementSwap"];
  if (options.operation === "revealAndReserve") return isRevealReserve(plainOptions(op)) ? [] : ["choice operation revealAndReserve"];
  return null;
}

/**
 * A Learned Combo's whole program: the Attack it plays is the last thing it does (what follows the Attack belongs in
 * its after-resolve rider), and that Attack's target was chosen earlier in the same program.
 */
export function comboProgramReasons(program, activationWindow = OWN_YELL_WINDOW) {
  const reasons = [];
  // Outside its player's Yell a Combo plays no Attack of its own; in a Reversal window its Attack is that Reversal; in a
  // strike's Defense window it commits that strike's Defense, and nowhere else.
  const kind = comboWindow(activationWindow)?.kind;
  const plays = program.filter((op) => op.options?.operation === "playPhysicalAttack");
  const commits = program.filter((op) => isDefenseCommit(op.options));
  if ((kind === "afterBlock" || kind === "ownAscend" || kind === "defenseCommit") && plays.length) reasons.push(`combo window ${kind} with an Attack`);
  if (kind === "reversal" && (plays.length !== 1 || !isReversalPlay(plays[0].options))) reasons.push("combo window reversal without its Reversal");
  if (kind !== "reversal" && plays.some((op) => isReversalPlay(op.options))) reasons.push("playPhysicalAttack reversal outside a Reversal window");
  if (kind === "defenseCommit" && commits.length !== 1) reasons.push("combo window defenseCommit without its Defense");
  if (kind !== "defenseCommit" && commits.length) reasons.push("commitDefense outside a Defense window");
  // What an operation does with chosen cards, counts or statuses, an earlier choice of the same program chose.
  program.forEach((op, index) => {
    const bound = new Set(program.slice(0, index).flatMap(namesBound));
    for (const name of namesRead(op)) if (!bound.has(name)) reasons.push(`${op.options?.operation ?? op.action} without a selection`);
  });
  program.forEach((op, index) => {
    const finishing = op.options?.operation === "playPhysicalAttack" || isDefenseCommit(op.options);
    if (!finishing) return;
    if (index !== program.length - 1) reasons.push(`${op.options.operation} before other effects`);
    // A Reversal's target is the recorded attacker, a replay's the fighter its recorded Attack targeted, a Defense's the
    // attacker; any other Attack's was chosen earlier in the program.
    if (op.options.operation === "playPhysicalAttack" && !isReversalPlay(op.options) && !isReplay(op.options) && !program.slice(0, index).some((earlier) => earlier.options?.operation === "select" && earlier.options.bind === op.options.targetBind)) reasons.push("playPhysicalAttack without a chosen target");
  });
  return reasons;
}
