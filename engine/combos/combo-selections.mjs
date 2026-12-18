// What a Learned Combo may choose (engine/combos/combo-programs.mjs checks whole programs): the Combo windows, the card
// facts its choice operations filter on, and the exact printed shapes of its select, snapshot and bound moveCards
// operations. Framework-free and pure: no state, no randomness, no card names or IDs. Its helpers (only, same, isCount,
// pilesKnown, ZONES...) are exported for combo-programs.mjs alone; everything else imports the Combo surface from there.

export const ZONES = /* @__PURE__ */ Object.freeze(["High", "Mid", "Low"]);
export const only = (options, allowed) => Object.keys(options ?? {}).filter((field) => !allowed.includes(field));
/** Deep equality of plain JSON values, whatever the order of their keys (undefined fields are absent). */
const canonical = (value) => Array.isArray(value) ? value.map(canonical) : value && typeof value === "object" ? Object.fromEntries(Object.keys(value).filter((key) => value[key] !== undefined).sort().map((key) => [key, canonical(value[key])])) : value;
export const same = (left, right) => JSON.stringify(canonical(left)) === JSON.stringify(canonical(right));

/** The Combo policy's default window: its player's own Yell. */
export const OWN_YELL_WINDOW = "Own Yell, between completely resolved actions";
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
export const pilesKnown = (from) => {
  const piles = selectPiles(from);
  return piles.length > 0 && piles.every((pile) => SELECT_ZONES[pile]) && (piles.length === 1 || piles.every((pile) => ["hand", "playArea"].includes(pile)));
};
export const isCount = (value) => Number.isInteger(value) && value >= 1;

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
export const isBoundMove = (options) => typeof options?.bind === "string" && options.operation === "moveCards" && pilesKnown(options.from) && MOVE_DESTINATIONS.includes(options.to)
  && !only(options, ["operation", "bind", "from", "to", "mandatoryPayment", "preserveCondition"]).length
  && [options.mandatoryPayment, options.preserveCondition].every((flag) => flag === undefined || flag === true);
