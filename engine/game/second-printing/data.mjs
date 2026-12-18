// The Second Printing's data and card facts (docs/second-printing-plan.md): building the engine's data from the
// printing's pack (createSecondPrintingData: cards, programs, starters, Learned Combo learning), why a card's program
// cannot run (programReasons), the timing windows a card prints, and the card facts SecondPrintingGame
// (engine/game.mjs) reads. Pure: plain data in, plain data out; no game state, no randomness, no card names or IDs.
import { statusRules } from "../../effects/status-service.mjs";
import { bossHostReasons } from "../../bosses/boss-procedures.mjs";
import { comboWindow } from "../../combos/combo-programs.mjs";
import { inspectCardProgram } from "../../effects/effect-program.mjs";
import { breakthroughPatterns, comboLearningRules } from "../../combos/learned-combos.mjs";
import { tempoRuleProblems } from "../../tempo.mjs";
import { clone, ZONES } from "../../effects/host/shared.mjs";

export const PERMANENT = new Set(["Weapon", "Gear", "Defense Equipment"]);
const MARKET_SUBTYPES = new Set(["Attack", "Defense", "Kata", "Consumable", "Weapon", "Gear", "Defense Equipment", "Reaction Item"]);
/** Cards dealt to the shared Location deck, not the Market. */
export const LOCATION = "Location";
/** Equipped ultimates: never in the Market, a deck, a hand or a discard pile; a player's one Learned Combo slot. */
export const LEARNED_COMBO = "Learned Combo";
const COMBO_SLOT = "Learned Combo Slot";
/** The Reversal window's option for making the Reversal with a Learned Combo ("combo:" + the Combo's instance). */
export const REVERSAL_COMBO = "combo:";
/** The Combo windows that are its player's own phase: a Combo is then a legal action between completely resolved ones. */
export const OWN_TURN_WINDOWS = /* @__PURE__ */ Object.freeze({ Yell: "ownYell", Ascend: "ownAscend" });
/** The questions that teach a player a Combo (a draft sheet, or an older table's "which do you forget"). */
export const LEARNING_CHOICES = new Set(["combo-draft", "combo-forget"]);
/** The phases of their own turn in which a player may answer a standing Combo offer. */
export const OFFER_ANSWER_PHASES = new Set(["Initiate", "Yell", "Ascend"]);
/** The moments a Learned Combo's riders on the Attack it plays answer, and on the Defense it commits. */
export const RIDER_TRIGGERS = new Set(["onAttackDeclared", "onHit", "afterResolve"]);
/** The queued start of an Attack's next strike (a bounded repeat), behind the questions its last strike raised. */
export const REPEAT_STRIKE = "sp-repeat-strike";
export const DEFENSE_RIDER_TRIGGERS = new Set(["onDefenseDeclared", "onBlock", "afterResolve"]);
/** "Defend with <Combo>": a Learned Combo that commits this strike's Defense, offered beside the Defense cards (the same
 * "combo:" answer the mat shows for a Reversal made with a Combo). */
export const DEFENSE_COMBO = REVERSAL_COMBO;
const TECHNIQUES = new Set(["Attack", "Defense", "Kata"]);
/** Boss pieces: dealt to the Boss host's pool (engine/bosses/boss-game.mjs) by deck, never to the Market. */
const BOSS_ATTACK = "Boss Attack";
const BOSS_DECKS = { [BOSS_ATTACK]: "Boss Arsenal Deck", "Boss Defense": "Boss Arsenal Deck", "Boss Technique": "Boss Arsenal Deck", "Boss Profile": "Boss Profile Deck", "Boss Stage": "Boss Materials" };
/** Cards whose program answers the moments of the strike they make: Techniques, and the Attacks a Boss reveals. */
export const STRIKING = new Set([...TECHNIQUES, BOSS_ATTACK]);
/** Printed values the Boss host reads: a Profile's stats and a Boss Defense's Guard. */
const BOSS_STATS = { "Boss Profile": ["ATK", "DEF", "Speed"], "Boss Defense": ["Guard", "Reduce damage"] };
/** A player's own card zones a program choice can offer cards from (a looked-at card is still in the deck). */
export const PROGRAM_CARD_ZONES = /* @__PURE__ */ Object.freeze(["hand", "deck", "discard", "played", "equipment", "destroyed"]);
/** The zones a card prints ("Any" is every zone): where its Attack could be declared, before any table effect. */
export const printedAttackZones = (card) => { const printed = String(card?.zone ?? ""); return /any/i.test(printed) ? [...ZONES] : ZONES.filter((zone) => printed.split(",").map((entry) => entry.trim().toLowerCase()).includes(zone.toLowerCase())); };
/** Combo program operations that spend or ready the player's own Equipment (of `options.type` where printed). */
export const EQUIPMENT_NEEDS = new Set(["exhaustChosenEquipmentAsCost", "readyChosenEquipment", "discardChosenEquipmentAsCost"]);
const EQUIPMENT_KINDS = ["Weapon", "Gear", "Armor"];
/** An Equipment card, of `type` when given (its printed design type or subtype). */
export const isEquipmentOf = (card, type) => (type ? [type] : EQUIPMENT_KINDS).some((kind) => card?.designType === kind || card?.subtype === kind);
/** The piles an eliminated player's cards leave the game from (engine/game-base.mjs processKnockouts). */
export const ELIMINATED_ZONES = /* @__PURE__ */ Object.freeze(["hand", "deck", "discard", "played"]);

/** The engine's card for a Second Printing card: printed values only; equipment bonuses come from the program. */
function engineCard(card) {
  const stats = {};
  if (card.stats?.["Attack Power"] !== undefined) stats["Attack Power"] = String(card.stats["Attack Power"]);
  if (card.subtype === "Defense" && card.stats?.Guard !== undefined) stats.Guard = String(card.stats.Guard);
  if (card.stats?.Hands !== undefined) stats.Hands = String(card.stats.Hands);
  if (card.stats?.Slot !== undefined) stats.Slot = String(card.stats.Slot);
  // A Learned Combo's printed Momentum cost (its MOMENTUM rail).
  if (card.subtype === LEARNED_COMBO && card.stats?.Momentum !== undefined) stats.Momentum = String(card.stats.Momentum);
  // When a Learned Combo may be used (its printed window: its own Yell, or right after its player's Defense Blocks).
  const activation = card.subtype === LEARNED_COMBO ? comboWindow(card.combo?.activationWindow) : null;
  for (const name of BOSS_STATS[card.subtype] ?? []) if (card.stats?.[name] !== undefined) stats[name] = String(card.stats[name]);
  const zone = String(card.zone ?? "Any").split(/\s*[/,]\s*/).filter(Boolean).join(", ");
  return {
    catalogId: card.catalogId, id: card.id, name: card.name, cardType: card.cardType, subtype: card.subtype, designType: card.designType,
    deck: cardDeck(card), fpCost: card.fpCost ?? 0, focusValue: card.focusValue ?? 0,
    // The price a house rule sets instead (a Weapon's or Armor's Wear price under Durability; engine/table-options.mjs).
    ...(card.fpCostByHouseRule ? { fpCostByHouseRule: { ...card.fpCostByHouseRule } } : {}),
    // What an opening pack (the Care Package house rule) draws by: Common, Rare (engine/economy/opening-pack.mjs); a Boss Profile's Boss rules revision (engine/bosses/boss-seat.mjs dealsProfile).
    ...(card.rarity ? { rarity: card.rarity } : {}), ...(card.bossRevision ? { bossRevision: card.bossRevision } : {}),
    zone: zone || "Any", timing: card.timing, tags: [...(card.tags ?? [])], stats, rulesText: card.rulesText, flavorText: card.flavorText,
    quality: card.stats?.Quality ?? null, edition: "second-printing", ...(activation ? { comboWindow: activation } : {}),
    // Presentation only (the digital card face): no rule reads these.
    rail: card.rail ?? [], triggerLabel: card.triggerLabel ?? null, limitLabel: card.limitLabel ?? null, art: card.art ?? null,
  };
}

/** The deck a dealt card belongs to: the Market's two decks, the Location deck, a Combo slot or a Boss pool. */
function cardDeck(card) {
  if (TECHNIQUES.has(card.subtype)) return "Technique Deck";
  if (card.subtype === LOCATION) return "Location Deck";
  if (card.subtype === LEARNED_COMBO) return COMBO_SLOT;
  return BOSS_DECKS[card.subtype] ?? "Item Deck";
}

/** Cards dealt when their whole program runs: the Market's, the Location deck's, Learned Combos and the Boss pieces. */
const isDealt = (card) => MARKET_SUBTYPES.has(card.subtype) || card.subtype === LOCATION || card.subtype === LEARNED_COMBO || card.subtype in BOSS_DECKS;

/**
 * The Second Printing's Hand rule: Equipment whose printed Slot is "1 Hand" or "2 Hands" (glossary: Slot) occupies
 * those Hands, against the same limit and replacement rule as Weapons. The First Printing keeps Weapons-only Hands
 * until the owner decides whether its hand-slot Armor follows (the mat's app/equipment-hand-limit.ts counts Weapons).
 */
function withHandSlotEquipment(definition) {
  const weaponHands = definition.equipment?.weaponHands;
  if (weaponHands) weaponHands.slotStat = "Slot";
  return definition;
}

/**
 * Why a Second Printing card's program does not run (empty when it does): the interpreter's inspection, and for a Boss
 * piece, any operation the Boss host never reaches. Dealing and COVERAGE.md both decide by this.
 */
export const programReasons = (card, program, attackTags = null) => [...inspectCardProgram(card, program), ...bossHostReasons(card, program), ...unreachableTagReasons(program, attackTags)];

/** The tags the Attacks a Second Printing table can play carry: the edition's Attacks and the retained starters. */
export function editionAttackTags(cards) {
  return new Set(cards.filter((card) => card.subtype === "Attack" || card.subtype === "Starter" || card.designType === "Attack").flatMap((card) => card.tags ?? []));
}

/**
 * A program that waits for an Attack with a tag no Attack of the edition prints ("the first Push Attack here") could
 * never act, so it is not dealt: the reason names the tag. Without the edition's tags nothing is judged.
 */
function unreachableTagReasons(program, attackTags) {
  if (!attackTags) return [];
  const wanted = new Set();
  const walk = (node) => {
    if (Array.isArray(node)) { node.forEach(walk); return; }
    if (!node || typeof node !== "object") return;
    if (["attackTag", "attackHasTag"].includes(node.kind) && typeof node.value === "string") wanted.add(node.value);
    for (const value of Object.values(node)) walk(value);
  };
  walk(program);
  return [...wanted].filter((tag) => !attackTags.has(tag)).map((tag) => `no Attack of this edition prints ${tag}`);
}

/**
 * Game data for Second Printing: the canonical rules, fighters and starter deck, plus every Second Printing card whose
 * whole program runs. `pack` is { cards, programs, statuses, learnedCombos? } from content/editions/second-printing/
 * (learnedCombos: how Combos are learned and paid for; without it nothing is drafted or discovered).
 */
export function createSecondPrintingData(base, pack, { starters: starterRule = "second-printing" } = {}) {
  const rules = statusRules(pack.statuses);
  const starterIds = new Set(base.definition.starterDeck.map((entry) => entry.catalogId));
  const programs = new Map(), support = [], playable = [];
  const rewritten = starterRule === CANONICAL_STARTERS ? new Map() : starterOverlay(base, pack, starterIds);
  const retained = base.cards.filter((card) => card.cardType === "Character" || starterIds.has(card.catalogId)).map((card) => rewritten.get(card.catalogId)?.card ?? card);
  const retainedIds = new Set(retained.map((card) => card.catalogId));
  for (const [catalogId, { program }] of rewritten) if (program) programs.set(catalogId, clone(program));
  const attackTags = editionAttackTags([...retained, ...pack.cards]);
  for (const card of pack.cards) {
    if (retainedIds.has(card.catalogId) || card.designType === "Fighter") continue;
    const program = pack.programs[card.catalogId];
    const reasons = program ? programReasons(card, program, attackTags) : ["no effect program"];
    const runs = !reasons.length && isDealt(card);
    support.push({ catalogId: card.catalogId, name: card.name, type: card.designType, runs, reasons: runs || reasons.length ? reasons : [`not dealt yet: ${card.designType}`] });
    if (!runs) continue;
    programs.set(card.catalogId, clone(program));
    playable.push(engineCard(card));
  }
  const cards = [...retained.map(clone), ...playable];
  // A rewritten starter's rules are its program (or a core rule), never the canonical effect too.
  const effects = new Map(retained.map((card) => [card.catalogId, rewritten.has(card.catalogId) ? { name: card.name, effects: [] } : clone(base.cardEffectById.get(card.catalogId) ?? { name: card.name, effects: [] })]));
  for (const card of playable) effects.set(card.catalogId, { name: card.name, effects: [] });
  const definition = withHandSlotEquipment(clone(base.definition));
  // The printing's own Tempo rule (runtime.json `tempo`, from tempo.json), laid over the First Printing's; a pack without one plays the First Printing's.
  if (pack.tempo) definition.turn = { ...definition.turn, tempo: clone(pack.tempo) };
  const tempoProblems = tempoRuleProblems(definition);
  if (tempoProblems.length) throw new Error(`Second Printing Tempo rule: ${tempoProblems.join("; ")}`);
  return {
    ...base, edition: "second-printing", definition, cards, byId: new Map(cards.map((card) => [card.catalogId, card])),
    cardEffects: { ...base.cardEffects, cards: Object.fromEntries(effects) }, cardEffectById: effects,
    comboRequirements: { ...base.comboRequirements, cards: {} },
    secondPrinting: { rules, programs, support, combos: comboLearning(pack.learnedCombos, base, playable) },
  };
}

/** The starter rule of an older table: the canonical starter cards and their canonical effects. */
export const CANONICAL_STARTERS = "canonical";

/**
 * The Second Printing's rewritten starters (redesign/starters-v2), laid over the canonical starter deck: each starter the
 * pack prints keeps its catalog ID, its Starter identity and its place in the fixed deck (never the Market), and takes
 * its printed type, stats, zone, tags, rules, face and program. A starter whose whole text is a core rule (Bad Habit's
 * discard for Focus) has no program and keeps that rule. A starter whose program does not run keeps its canonical card.
 * Returns catalog ID -> { card, program }.
 */
function starterOverlay(base, pack, starterIds) {
  const overlay = new Map();
  for (const printed of pack.cards) {
    const canonical = starterIds.has(printed.catalogId) ? base.byId.get(printed.catalogId) : null;
    if (!canonical) continue;
    const program = pack.programs[printed.catalogId] ?? null;
    if (program?.length && inspectCardProgram(printed, program).length) continue;
    const card = { ...engineCard(printed), cardType: canonical.cardType, deck: canonical.deck, details: { ...canonical.details, Type: printed.subtype } };
    overlay.set(printed.catalogId, { card, program: program?.length ? program : null });
  }
  return overlay;
}

/** The Combo learning rules (current, and those older tables keep), and the Breakthrough pattern of each Learned Combo
 * that runs. */
function comboLearning(raw, base, playable) {
  const rules = comboLearningRules(raw);
  const earlierTables = Object.fromEntries(Object.keys(raw?.earlierTables ?? {}).map((name) => [name, comboLearningRules(raw, name)]));
  const comboIds = playable.filter((card) => card.subtype === LEARNED_COMBO).map((card) => card.catalogId);
  return { rules, earlierTables, patterns: rules?.breakthrough ? breakthroughPatterns(base.comboRequirements, comboIds) : {} };
}

export const opponentSeat = (game, player) => game.opponentOf(player);

/**
 * The engine windows a Second Printing card's printed timing opens. Its timing is a phrase ("Yell", "Ascend",
 * "Yell or Reaction to a strike targeting your fighter"), not one of the First Printing timing keys, so each named
 * window is read from it: Yell, Ascend, a Reaction (the defender's window after a strike targeting them is declared),
 * or Anytime (all three).
 */
export function timingWindows(timing) {
  const text = String(timing ?? "");
  if (/\banytime\b/i.test(text)) return ["Yell", "Ascend", "incoming-attack"];
  const windows = [];
  if (/\byell\b/i.test(text)) windows.push("Yell");
  if (/\bascend\b/i.test(text)) windows.push("Ascend");
  if (/\breaction\b/i.test(text)) windows.push("incoming-attack");
  return windows.length ? windows : ["Yell"];
}

// The mat already shows statuses (app/mat/arena-card-fx.tsx) by the status ids of the v1.7 preview layer. The Second
// Printing reports its statuses in that shape, so the same visuals serve both until the reworked ones land.
export const MAT_ID = { "Ink Blot": "poison", Scorch: "burn", Laminate: "freeze", Stapled: "stapled", Denied: "denied", "Paper Cut": "papercut", "Wet Floor": "wetfloor", Barrier: "barrier", "Rush Order": "haste", Crumpled: "brittle" };

/** Windows in which an equipped item's activation answers a strike declared against its fighter. */
export const REACTION_USE_WINDOWS = new Set(["incomingStrikeReaction", "incomingHighStrikeReaction", "incomingMidStrikeReaction", "incomingHighOrMidStrikeReaction"]);
/** Windows of an item's use that belong to the struck fighter's side, after the strike. */
export const STRUCK_SIDE_WINDOWS = new Set(["afterBoundIncomingLowStrike"]);

/** A labelled choice, plain or wrapped (engine/effects/effect-program.mjs). */
export const isLabelled = (op) => Array.isArray(op.options) || Array.isArray(op.options?.options);
