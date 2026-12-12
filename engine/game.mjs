// Second Printing on the shared engine (docs/second-printing-plan.md, Phase 3).
//
// SecondPrintingGame is the normal Game with three additions, each through the engine's existing seams:
//   - the ten combat-v3 statuses (engine/effects/status-service.mjs): Speed and Character DEF floors, the strike damage
//     pipeline (Crumpled, Laminate's tear, the strike cap, Barrier), Attack-play costs (Paper Cut, Laminate),
//     Honor ticks (Ink Blot, Scorch), Rush Order's draw at Initiate, Denied on printed Focus, Stapled before an Attack;
//   - effect programs (engine/effects/effect-program.mjs) instead of the canonical effect registry for every card that has
//     one; this class is the interpreter's host;
//   - hidden equipment durability (engine/durability.mjs), rolled with the game's own seeded RNG (D5), when
//     the table plays the Durability house rule (definition.equipment.durability.enabled); without it, Weapons and
//     Armor last the whole match.
//
// Only cards whose whole program runs are dealt (createSecondPrintingData). Fighters keep their canonical cards and
// abilities; the fixed starter deck deals the rewritten Second Printing starters (an older table keeps the canonical ones). A Learned Combo whose program runs is an equipped ultimate a player knows (at most
// the rules' known.max), learned in a free draft at each Belt promotion (one sheet) or by a Breakthrough (performing
// the pattern of a Combo nobody knows may earn a quiet standing offer, at most the rules' perMatch), never offered the
// same Combo twice in a match, and used once per controller cycle in that player's Yell by paying its printed Momentum from a
// meter filled by the player's own Hits and Blocks (engine/combos/learned-combos.mjs). Locations whose programs
// run form the Location deck: the current Location hears the scene events its program answers (locationEvent), and
// its Scene Change rules move the fight on (sceneCount, requestSceneChange; normal Honor and K.O. changes still apply).
// It never branches on a card's name or ID.
import { Game } from "./game-base.mjs";
import { attackPower, focus } from "./bots/bots.mjs";
import { applyStatus, attackPlayed, beginTurn, characterDefenseDelta, createStatusLedger, hideExpiry, honorTick, printedFocusGain, removeStatus, speedDelta, stacksOf, stapledZone, statusName, statusRules, statusesOf, strikeDamage } from "./effects/status-service.mjs";
import { plainProgram } from "./effects/effect-compositions.mjs";
import { bossHostReasons } from "./bosses/boss-procedures.mjs";
import { fillsSlot, performStrikeProcedure } from "./effects/strike-procedures.mjs";
import { attackFilterAccepts, boundedRepeat, cardSelectAccepts, comboWindow, grantsAnyZone, printedStrikeFacts, SELECT_ZONES, selectPiles } from "./combos/combo-programs.mjs";
import { activationUsable, actualCardType, comboActivationReady, costedUseOpen, eventActionUsable, offeredUseStillPayable, choiceOptions, conditionsPass, inspectCardProgram, PENDING, playAwaitsMoreAttacks, preflightFailure, resume, runOps, runTrigger, sceneAttackZones, scenePurchaseDiscounts } from "./effects/effect-program.mjs";
import { createDurabilityState, settleDurabilityUse } from "./durability.mjs";
import { comboContext, evaluateRequirements } from "./combos/combo-runtime.mjs";
import { addMomentum, breakthroughPatterns, comboLearningRules, comboMomentumCost, draftOffers, seededRoll, strikeMomentum } from "./combos/learned-combos.mjs";
import { tempoRuleProblems } from "./tempo.mjs";

const PERMANENT = new Set(["Weapon", "Gear", "Defense Equipment"]);
const MARKET_SUBTYPES = new Set(["Attack", "Defense", "Kata", "Consumable", "Weapon", "Gear", "Defense Equipment", "Reaction Item"]);
/** Cards dealt to the shared Location deck, not the Market. */
const LOCATION = "Location";
/** Equipped ultimates: never in the Market, a deck, a hand or a discard pile; a player's one Learned Combo slot. */
const LEARNED_COMBO = "Learned Combo";
const COMBO_SLOT = "Learned Combo Slot";
/** The Reversal window's option for making the Reversal with a Learned Combo ("combo:" + the Combo's instance). */
const REVERSAL_COMBO = "combo:";
/** The Combo windows that are its player's own phase: a Combo is then a legal action between completely resolved ones. */
const OWN_TURN_WINDOWS = Object.freeze({ Yell: "ownYell", Ascend: "ownAscend" });
/** The questions that teach a player a Combo (a draft sheet, or an older table's "which do you forget"). */
const LEARNING_CHOICES = new Set(["combo-draft", "combo-forget"]);
/** The phases of their own turn in which a player may answer a standing Combo offer. */
const OFFER_ANSWER_PHASES = new Set(["Initiate", "Yell", "Ascend"]);
/** The moments a Learned Combo's riders on the Attack it plays answer, and on the Defense it commits. */
const RIDER_TRIGGERS = new Set(["onAttackDeclared", "onHit", "afterResolve"]);
/** The queued start of an Attack's next strike (a bounded repeat), behind the questions its last strike raised. */
const REPEAT_STRIKE = "sp-repeat-strike";
const DEFENSE_RIDER_TRIGGERS = new Set(["onDefenseDeclared", "onBlock", "afterResolve"]);
/** "Defend with <Combo>": a Learned Combo that commits this strike's Defense, offered beside the Defense cards (the same
 * "combo:" answer the mat shows for a Reversal made with a Combo). */
const DEFENSE_COMBO = REVERSAL_COMBO;
const TECHNIQUES = new Set(["Attack", "Defense", "Kata"]);
/** Boss pieces: dealt to the Boss host's pool (engine/bosses/boss-game.mjs) by deck, never to the Market. */
const BOSS_ATTACK = "Boss Attack";
const BOSS_DECKS = { [BOSS_ATTACK]: "Boss Arsenal Deck", "Boss Defense": "Boss Arsenal Deck", "Boss Technique": "Boss Arsenal Deck", "Boss Profile": "Boss Profile Deck", "Boss Stage": "Boss Materials" };
/** Cards whose program answers the moments of the strike they make: Techniques, and the Attacks a Boss reveals. */
const STRIKING = new Set([...TECHNIQUES, BOSS_ATTACK]);
/** Printed values the Boss host reads: a Profile's stats and a Boss Defense's Guard. */
const BOSS_STATS = { "Boss Profile": ["ATK", "DEF", "Speed"], "Boss Defense": ["Guard", "Reduce damage"] };
const QUALITY = { Flimsy: "Flimsy", "Office Grade": "OfficeGrade", OfficeGrade: "OfficeGrade", Reinforced: "Reinforced", Industrial: "Industrial" };
const ZONES = ["High", "Mid", "Low"];
/** A player's own card zones a program choice can offer cards from (a looked-at card is still in the deck). */
const PROGRAM_CARD_ZONES = Object.freeze(["hand", "deck", "discard", "played", "equipment", "destroyed"]);
/** The zones a card prints ("Any" is every zone): where its Attack could be declared, before any table effect. */
const printedAttackZones = (card) => { const printed = String(card?.zone ?? ""); return /any/i.test(printed) ? [...ZONES] : ZONES.filter((zone) => printed.split(",").map((entry) => entry.trim().toLowerCase()).includes(zone.toLowerCase())); };
/** Combo program operations that spend or ready the player's own Equipment (of `options.type` where printed). */
const EQUIPMENT_NEEDS = new Set(["exhaustChosenEquipmentAsCost", "readyChosenEquipment", "discardChosenEquipmentAsCost"]);
const EQUIPMENT_KINDS = ["Weapon", "Gear", "Armor"];
/** An Equipment card, of `type` when given (its printed design type or subtype). */
const isEquipmentOf = (card, type) => (type ? [type] : EQUIPMENT_KINDS).some((kind) => card?.designType === kind || card?.subtype === kind);
const clone = (value) => structuredClone(value);
/** The piles an eliminated player's cards leave the game from (engine/game-base.mjs processKnockouts). */
const ELIMINATED_ZONES = Object.freeze(["hand", "deck", "discard", "played"]);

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
    // What an opening pack (the Care Package house rule) draws by: Common, Rare (engine/economy/opening-pack.mjs).
    ...(card.rarity ? { rarity: card.rarity } : {}),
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

const opponentSeat = (game, player) => game.opponentOf(player);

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
const MAT_ID = { "Ink Blot": "poison", Scorch: "burn", Laminate: "freeze", Stapled: "stapled", Denied: "denied", "Paper Cut": "papercut", "Wet Floor": "wetfloor", Barrier: "barrier", "Rush Order": "haste", Crumpled: "brittle" };

/** Windows in which an equipped item's activation answers a strike declared against its fighter. */
const REACTION_USE_WINDOWS = new Set(["incomingStrikeReaction", "incomingHighStrikeReaction", "incomingMidStrikeReaction", "incomingHighOrMidStrikeReaction"]);
/** Windows of an item's use that belong to the struck fighter's side, after the strike. */
const STRUCK_SIDE_WINDOWS = new Set(["afterBoundIncomingLowStrike"]);

/** A labelled choice, plain or wrapped (engine/effects/effect-program.mjs). */
const isLabelled = (op) => Array.isArray(op.options) || Array.isArray(op.options?.options);

export class SecondPrintingGame extends Game {
  constructor(data, config = {}) {
    if (!data.secondPrinting) throw new TypeError("Build Second Printing data with createSecondPrintingData first");
    // Locations follow the table's switch once a Second Printing Location runs; with none, the table has no scenes.
    const hasLocations = data.cards.some((card) => card.cardType === LOCATION);
    super(data, { ...config, table: { ...(config.table ?? {}), locations: hasLocations ? config.table?.locations : false } });
    this.sp();
    for (const player of this.players) this.showStatusesOnMat(player);
  }

  /** What the mat reads to draw a fighter's statuses (never cloned or saved: it is derived from the ledger). */
  showStatusesOnMat(player) {
    Object.defineProperty(player, "arena", { enumerable: false, configurable: true, get: () => ({ effects: statusesOf(this.sp().ledger, player.id).map((token) => ({ id: MAT_ID[token.name], name: token.name, stacks: token.stacks, turns: null })), armed: null, reimburse: false, lastZone: null }) });
  }

  /** The mat draws statuses for games that carry them. */
  get statusEffectsEnabled() { return true; }

  /** A status moment for the mat's cues ("arena-effect", the vocabulary app/mat/match-table.tsx reads). */
  matCue(kind, seat, status, fields = {}) { this.emit({ type: "arena-effect", kind, player: seat, effect: MAT_ID[status], effectName: status, ...fields }); }

  /** Second Printing state, created on first use (the base constructor calls overridden methods before ours runs). */
  sp() {
    return this._sp ??= { ledger: createStatusLedger(this.players?.length ?? 2), usage: {}, precommit: {}, action: 0, used: {}, items: {}, attack: null, strikeCap: Infinity, restrictions: [], finite: [], reserved: [], escrow: [], played: {}, hitSinceHide: {}, blockedSinceHide: {}, turnBound: {}, declaredHand: {}, cleansed: {}, discounts: [], blockedAttacks: {}, whollyBlocked: {}, blockingDefenses: {}, playBonus: {}, deferred: [], guardStamps: [], riders: [], kataBonus: {}, strikeMods: {}, weaponSuppressions: [], known: {}, momentum: {}, offers: {}, breakthrough: { seen: {}, queue: [], turn: {} }, comboCycleUsed: {}, comboAttacks: {}, sceneAttacks: {}, yellDraws: {}, yellStrikes: {} };
  }

  // ---------- Seats, targets and rosters (Tag Team, Free-for-All) ----------
  // Seats, teams, turn order, legal targets, the opposing-fighter list and the mode's victory are the shared engine's
  // (engine/game-base.mjs), read from the mode's data in content/dojo-game.json. What the Second Printing adds is below.

  /**
   * Whether statuses belong to the fighter, not the seat (the mode's `roster.statusesStayWithFighter`): a tagged-out
   * fighter takes its statuses to the bench and brings them back, a benched fighter's statuses neither tick nor expire,
   * and a knocked-out fighter's statuses leave play with it. Boss fights keep the seat's statuses until that mode opts in.
   */
  get statusesStayWithFighter() { return this.mode.roster?.statusesStayWithFighter === true; }

  swapActive(player, index) {
    if (this.statusesStayWithFighter && player.roster) this.swapFighterStatuses(player, index);
    super.swapActive(player, index);
  }

  /** Move the seat's status tokens to the fighter leaving (unless knocked out) and load the incoming fighter's. */
  swapFighterStatuses(player, incoming) {
    const seat = this.sp().ledger.seats[player.id];
    const benched = this.sp().benchedStatuses ??= {};
    const key = (index) => `${player.id}:${index}`;
    if (!player.roster[player.activeIndex]?.knockedOut) benched[key(player.activeIndex)] = { tokens: seat.tokens, laminateLockedUntilHonor: seat.laminateLockedUntilHonor };
    const returning = benched[key(incoming)] ?? { tokens: {}, laminateLockedUntilHonor: 0 };
    delete benched[key(incoming)];
    Object.assign(seat, returning);
  }

  processKnockouts() {
    const outcome = super.processKnockouts();
    if (this.statusesStayWithFighter) for (const victim of outcome.eliminated ?? []) this.sp().ledger.seats[victim.id].tokens = {};
    return outcome;
  }

  /**
   * A fighter eliminated in the middle of a strike (a direct HP loss while it defends) still has the strike's cards to
   * settle: the strike discards its Defense card after elimination swept the player's cards out of the game. Such a
   * card leaves the game with the rest of them, once the decision is over.
   */
  settleEliminatedCards() {
    for (const player of this.players) {
      if (!player.eliminated || !Array.isArray(player.leftGame)) continue;
      const stray = ELIMINATED_ZONES.flatMap((zone) => player[zone] ?? []);
      if (!stray.length) continue;
      const gone = new Set(player.leftGame.map((card) => card.instanceId));
      player.leftGame.push(...stray.filter((card) => !gone.has(card.instanceId)));
      for (const zone of ELIMINATED_ZONES) player[zone] = [];
    }
  }

  /** The opponents a player may name as their target: only when there is more than one to choose from. */
  targetChoices(player) {
    const opponents = this.legalTargets(player).filter((target) => this.isOpponent(player, target));
    return opponents.length > 1 ? opponents : [];
  }

  /**
   * "The acting player chooses" (a mode's `targeting.unnamedOpponent`): the active player names the opponent their
   * untargeted effects and their next Attack go to until their Hide. A decision of its own, so saves replay it; bots
   * never need it (they choose when they attack).
   */
  setTarget(action) {
    const player = this.players[action.playerId];
    if (!player || action.playerId !== this.activePlayer || this.phase === "Honor" || this.winner !== null) return false;
    if (player.targetId === action.targetId || !this.targetChoices(player).some((target) => target.id === action.targetId)) return false;
    player.targetId = action.targetId;
    this.emit({ type: "target", player: player.id, target: action.targetId });
    return true;
  }

  get statusRules() { return this.data.secondPrinting.rules; }
  /** A card's program, with its known compositions written out as plain operations. */
  program(card) { return card ? plainProgram(this.data.secondPrinting.programs.get(card.catalogId) ?? null) : null; }

  // ---------- Status service ----------

  spEmit(events) {
    for (const event of events) {
      this.emit({ type: "status", ...event, player: event.seat });
      if (event.kind === "applied") this.matCue(event.added < event.stacks ? "stacked" : "applied", event.seat, event.status, { stacks: event.stacks });
      else if (event.kind === "removed" && event.reason === "torn") this.matCue("tear", event.seat, event.status);
      else if (event.kind === "removed" && event.reason === "absorbed") this.matCue("absorbed", event.seat, event.status, { amount: event.removed });
      else if (event.kind === "removed" && event.left === 0) this.matCue("ended", event.seat, event.status, { reason: event.reason });
    }
  }
  statusStacks(player, name) { return stacksOf(this.sp().ledger, player.id, statusName(this.statusRules, name)); }
  giveStatus(player, name, amount, options = {}) {
    if (!player || player.hp <= 0) return false;
    const result = applyStatus(this.sp().ledger, this.statusRules, player.id, name, amount, options);
    this.spEmit(result.events);
    return result.applied;
  }
  takeStatus(player, name, amount = "all") {
    const result = removeStatus(this.sp().ledger, this.statusRules, player.id, name, amount);
    this.spEmit(result.events);
    return result.removed;
  }
  /** Direct HP loss: no Armor, Guard or Barrier, no Hit. */
  loseHp(player, amount, source) {
    const lost = Math.min(player.hp, Math.max(0, amount));
    if (!lost) return 0;
    player.hp -= lost;
    this.emit({ type: "direct-hp-loss", player: player.id, amount: lost, source });
    return lost;
  }

  currentSpeed(player) { return Math.max(0, super.currentSpeed(player) + speedDelta(this.sp().ledger, player.id) + this.sceneSpeed(player)); }
  trainingSpeed(player) { return this.currentSpeed(player); }
  trainingCharacterDefense(player) {
    // "Ignore up to N Character DEF for this strike" (the struck fighter's, never below 0).
    const attack = this.sp().attack;
    const ignored = attack && attack.defenderId === player.id ? this.sp().strikeMods[attack.cardId]?.ignoreCharacterDefense ?? 0 : 0;
    return Math.max(0, player.def + characterDefenseDelta(this.sp().ledger, player.id) - ignored);
  }
  trainingAttackPower(attacker, card, power) { return Math.max(0, power + this.attackPowerAfterDefense(attacker, card) + this.heardAttackPower(card) - (this.sp().attack?.powerPenalty ?? 0)); }

  /** What sources that heard this Attack declared gave it ("each player's second Attack against this Boss gets -2"). */
  heardAttackPower(card) { return this.sp().strikeMods[card?.instanceId]?.heardPower ?? 0; }
  /** Hold a Power change for a declared Attack until its strike (gone once that Attack has resolved). */
  holdHeardAttackPower(card, amount) {
    if (!card?.instanceId || !amount) return;
    const mods = this.sp().strikeMods[card.instanceId] ??= {};
    mods.heardPower = (mods.heardPower ?? 0) + amount;
  }

  /** An Attack's own "once the defender has answered" effects ("if the target spends Tempo on its Defense, +1"): they
   * run where both sides' Tempo is settled, just before the strike's Attack Power is final. Returns the Power they add;
   * a Guard change they make to the played Defense is held for this strike's Guard (trainingGuardFromAttack). */
  attackPowerAfterDefense(attacker, card) {
    const attack = this.sp().attack;
    const program = this.program(card);
    if (!attack || attack.cardId !== card?.instanceId || !STRIKING.has(card.subtype) || !program?.some((op) => op.trigger === "onDefenseDeclared")) return 0;
    const ctx = { player: attacker, opponent: this.players[attack.defenderId], sourceCard: card, attackCard: card, defenseCard: attack.defenseCard, role: "attacker" };
    const outcome = runTrigger(this.runFor(attacker, card, "onDefenseDeclared", ctx), program, "onDefenseDeclared");
    if (!outcome.done) this.queueProgramChoice(outcome.continuation);
    attack.guardFromAnswer = ctx.opponentGuardModifier ?? 0;
    return ctx.attackPowerModifier ?? 0;
  }

  /** The Guard change this strike's Attack made to the played Defense once the defender answered (0 when none). */
  trainingGuardFromAttack(card) {
    const attack = this.sp().attack;
    return attack && attack.cardId === card?.instanceId ? attack.guardFromAnswer ?? 0 : 0;
  }
  trainingDamage(attacker, defender, card, damage) {
    // "Cap this strike's damage at N before Barrier" (after its vulnerability bonuses).
    const cap = Math.min(this.sp().strikeCap, this.sp().strikeMods[this.sp().attack?.cardId]?.cap ?? Infinity);
    const budget = this.reductionBeforeBarrier(defender, card);
    const result = strikeDamage(this.sp().ledger, this.statusRules, defender.id, damage, cap, budget?.remaining ?? 0);
    if (budget && result.reduced) { budget.remaining -= result.reduced; this.emit({ type: "damage-reduced", player: defender.id, amount: result.reduced, source: budget.sourceId ?? null }); }
    this.spEmit(result.events);
    if (this.sp().attack) { this.sp().attack.bonus += result.bonus; this.sp().attack.absorbed += result.absorbed; }
    if (this.sp().attack?.preventExact !== undefined && result.damage === this.sp().attack.preventExact) {
      this.emit({ type: "arena-effect", kind: "prevented", player: defender.id, amount: result.damage });
      return 0;
    }
    return result.damage;
  }

  /** A reduction budget that applies to this strike after its bonuses and cap, before Barrier ({ remaining, sourceId },
   * spent as it is used), or null. None at an ordinary table; the Boss host's Boss Guard is one. */
  reductionBeforeBarrier() { return null; }

  gainPrintedFocus(player, card) {
    const gained = super.gainPrintedFocus(player, card);
    const { reduction, events } = printedFocusGain(this.sp().ledger, this.statusRules, player.id, gained, player.id === this.activePlayer);
    if (reduction) { player.focus -= reduction; this.telemetry.focusGenerated -= reduction; this.spEmit(events); }
    return gained - reduction;
  }

  // ---------- Restrictions and registered effects ----------

  /** Is this player forbidden this action right now ("You cannot play Attacks for the rest of this turn")? A restriction
   * on one fighter ("that fighter cannot make a Reversal") binds only while that fighter is the active one. */
  restricted(playerId, action) {
    const active = this.players[playerId]?.activeIndex ?? 0;
    return (this.sp().restrictions ?? []).some((entry) => entry.player === playerId && entry.actions.includes(action) && (entry.fighterIndex === undefined || entry.fighterIndex === active));
  }
  /** Forbid the active fighter of this seat an action for a while; the same card's restriction is refreshed, not doubled. */
  restrictFighter(playerId, { actions, expires, source }) {
    const player = this.players[playerId];
    if (!player || player.hp <= 0) return;
    const fighterIndex = player.activeIndex ?? 0;
    const same = (entry) => entry.player === playerId && entry.source === source && entry.fighterIndex === fighterIndex && entry.expires === expires;
    this.sp().restrictions = [...(this.sp().restrictions ?? []).filter((entry) => !same(entry)), { player: playerId, fighterIndex, actions: [...actions], expires, release: null, source, round: this.round }];
    this.emit({ type: "fighter-restricted", player: playerId, actions: [...actions], expires, source });
  }
  /** "Cannot voluntarily tag at their next Initiate": the restricted fighter offers no tag (a K.O. replacement is not a tag). */
  tagActions(player) { return this.restricted(player.id, "voluntaryTag") ? [] : super.tagActions(player); }

  // ---------- Strike procedures (engine/effects/strike-procedures.mjs) ----------

  /** "Exhaust their Feet Armor, if any": one equipped card in that slot, a ready one first. Not a use (it does not
   * wear), and its passive contribution remains. */
  exhaustEquipmentInSlot(playerId, selector) {
    const player = this.players[playerId];
    const card = (player?.equipment ?? []).filter((entry) => fillsSlot(entry, selector)).find((entry) => !this.equipmentIsExhausted(player, entry));
    if (card) this.setEquipmentReady(player, card, false);
  }

  /** "The target's controller ...": operations run as that fighter's controller (they choose, they pay), in the context
   * of the strike the run answers; a choice they must make waits for them. */
  actAsFighter(run, fighterId, ops) {
    const fighter = this.players[fighterId];
    if (!fighter || fighter.isBoss) return;
    const side = { attacker: "defender", defender: "attacker" }[run.ctx.role] ?? null;
    const ctx = { ...run.ctx, player: fighter, opponent: this.players[run.actorId], sourceCard: null, role: side };
    const outcome = runOps({ host: this.host(), actorId: fighterId, sourceId: run.sourceId, catalogId: run.catalogId, ctx, actionKey: this.sp().action, trigger: run.trigger, bindings: { fighters: { target: fighterId } } }, ops);
    if (!outcome.done) this.queueProgramChoice(outcome.continuation);
  }

  /** "They reveal their hand and discard N of a type, if able; they choose which." */
  revealHandAndDiscard(run, playerId, { filter, amount }) {
    const player = this.players[playerId];
    if (!player || player.isBoss) return;
    this.emit({ type: "cards-revealed", player: playerId, cards: player.hand.map((card) => card.catalogId), source: run.catalogId });
    this.actAsFighter(run, playerId, [{ action: "discard", target: "self", amount, options: { from: "hand", filter, ifAble: true } }]);
  }

  /** "Each other active player fighter loses N HP directly" (conscious ones when it starts; not Bosses, not `excluded`). */
  directHPToOtherPlayerFighters(run, excluded, amount) {
    const recipients = this.players.filter((player) => !player.isBoss && !player.eliminated && player.hp > 0 && !excluded.includes(player.id));
    for (const player of recipients) this.loseHp(player, amount, run.catalogId);
  }

  /** "That player draws N" (a Boss draws nothing). */
  drawFor(playerId, amount) { if (this.players[playerId]) this.draw(this.players[playerId], amount); }
  /** Lift restrictions: those that expire at this moment, or those an event releases. */
  liftRestrictions(playerId, test) { this.sp().restrictions = (this.sp().restrictions ?? []).filter((entry) => !(entry.player === playerId && test(entry))); }

  getLegalActions(playerId = this.activePlayer) {
    const legal = this.baseLegalActions(playerId).filter((action) => action.type !== "play-attack" || this.stapleAllows(playerId, action.cardId));
    if (!(this.sp().restrictions ?? []).length) return legal;
    return legal.filter((action) => {
      if (action.type === "play-attack" && this.restricted(playerId, "playAttack")) return false;
      if (action.type === "play-card" && this.restricted(playerId, "playKata") && isKataCard(this.findInstance(this.players[playerId], action.cardId))) return false;
      return true;
    });
  }
  /** Under Stapled an Attack must use the recorded zone, or another card must be discarded to pull the staple (never one
   * of the `excluding` cards a Combo has already set aside). */
  stapleAllows(playerId, cardId, zones = null, excluding = []) {
    const staple = stapledZone(this.sp().ledger, playerId);
    if (!staple) return true;
    const player = this.players[playerId];
    const card = player.hand.find((entry) => entry.instanceId === cardId);
    if (!card) return true;
    const declarable = zones ?? this.attackZoneOptions(player, card).map((option) => option.zone);
    return declarable.includes(staple) || player.hand.some((other) => other !== card && !excluding.includes(other.instanceId));
  }

  reversalCandidates(player, target) { return this.restricted(player.id, "normalReversal") ? [] : super.reversalCandidates(player, target); }

  startTurn(player) {
    this.liftRestrictions(player.id, (entry) => entry.expires === "nextOwnInitiate");
    this.sp().played[player.id] = [];
    // Where this player's Attacks were declared (what a replay reads) is forgotten with the turn.
    for (const [id, entry] of Object.entries(this.sp().declarations ?? {})) if (entry.player === player.id) delete this.sp().declarations[id];
    this.sp().declarationOrder = (this.sp().declarationOrder ?? []).filter((entry) => entry.player !== player.id);
    // A Location's mark on this player's fighter ("its next played Defense gains +1 Guard") ends at their next Initiate.
    if (this._sp?.scene?.defenseMarks) delete this.scene().defenseMarks[player.id];
    // "Earlier during their current Yell": draws and strikes of this turn only.
    (this.sp().yellDraws ??= {})[player.id] = false;
    (this.sp().yellStrikes ??= {})[player.id] = [];
    // The controller-cycle budget for a Learned Combo resets at that player's Initiate.
    (this.sp().comboCycleUsed ??= {})[player.id] = false;
    this.breakthroughState().turn[player.id] = 0;
    this.ageStandingOffer(player);
    this.deliverAtInitiate(player);
    this.sp().cleansed = {};
    // A zone stamp lasts "before your next Initiate".
    this.sp().guardStamps = this.sp().guardStamps.filter((stamp) => stamp.player !== player.id);
    this.sp().blockedAttacks[player.id] = [];
    (this.sp().whollyBlocked ??= {})[player.id] = [];
    // Cards set aside "until your next Initiate" return now; a bonus Focus waits on a play of that card this turn.
    const returning = this.sp().escrow.filter((entry) => entry.player === player.id && entry.release === "nextInitiate");
    this.sp().escrow = this.sp().escrow.filter((entry) => !returning.includes(entry));
    for (const entry of returning) {
      // A card kept in play until now does what it printed for this moment (from the play area); others return to hand.
      if (entry.onReturn) {
        player.played.push(entry.card);
        const outcome = runOps({ host: this.host(), actorId: player.id, sourceId: entry.card.instanceId, catalogId: entry.catalogId, ctx: { player, opponent: opponentSeat(this, player), sourceCard: entry.card, attackCard: null }, actionKey: this.sp().action, trigger: "onInitiate" }, entry.onReturn);
        if (!outcome.done) this.queueProgramChoice(outcome.continuation);
        continue;
      }
      player.hand.push(entry.card);
      if (entry.bonusFocus) this.sp().playBonus[entry.card.instanceId] = { player: player.id, amount: entry.bonusFocus };
    }
    // "For the rest of this round": restrictions from an earlier round end as a new round's turns begin.
    this.sp().restrictions = (this.sp().restrictions ?? []).filter((entry) => entry.expires !== "thisRound" || entry.round === this.round);
    // "At their next Initiate": the restriction now covers this Initiate, and ends with this turn.
    for (const entry of this.sp().restrictions) if (entry.player === player.id && entry.expires === "afterNextOwnInitiate") entry.armed = true;
    super.startTurn(player);
    const { extraDraws } = beginTurn(this.sp().ledger, player.id);
    if (extraDraws) { this.draw(player, extraDraws); this.matCue("rush-draw", player.id, "Rush Order"); }
  }

  hide(player) {
    super.hide(player);
    this.sp().hitSinceHide[player.id] = false;
    // "Your next Attack this Yell": unused riders end with the turn, and so do the names of the bonuses its Attacks took.
    this.sp().riders = this.sp().riders.filter((rider) => rider.player !== player.id);
    // "Bought this Ascend": the turn's purchases are forgotten with it.
    if (this.sp().ascendPurchases) delete this.sp().ascendPurchases[player.id];
    // "Your next played Defense before your next Hide": unused, it ends at this Hide.
    this.sp().defenseRiders = (this.sp().defenseRiders ?? []).filter((entry) => entry.player !== player.id);
    delete this.sp().attackBindings;
    // A Combo's riders on an Attack that never resolved end with the turn.
    for (const [id, entry] of Object.entries(this.sp().comboAttacks ?? {})) if (entry.player === player.id) delete this.sp().comboAttacks[id];
    // So do a Combo's riders on a Defense committed against a strike that never resolved (every Defense answers a strike
    // of the turn now ending): that card, played again later, is an ordinary Defense.
    delete this.sp().comboDefenses;
    delete this.sp().kataBonus[player.id];
    // A declared Attack that never resolved keeps nothing a Location gave it.
    for (const [id, record] of Object.entries(this.sp().sceneAttacks ?? {})) if (record.attackerId === player.id) delete this.sp().sceneAttacks[id];
    // A combat whose end was never reached (the match was decided in its Reversal window) is over with the turn.
    delete this.sp().combatEnd;
    // A strike that never resolved (cancelled) pays nothing: its held effects end with the turn.
    this.sp().deferred = this.sp().deferred.filter((entry) => entry.player !== player.id);
    // Changes held for a strike that never resolved end with the turn, and so does "for the rest of this turn".
    this.sp().strikeMods = {};
    this.sp().weaponSuppressions = [];
    this.sp().blockedSinceHide[player.id] = false;
    this.sp().blockingDefenses[player.id] = [];
    // A returned card's bonus lasts for that turn only.
    for (const [id, bonus] of Object.entries(this.sp().playBonus)) if (bonus.player === player.id) delete this.sp().playBonus[id];
    // "Your next purchase this turn / before your next Hide": unused discounts end at this player's Hide.
    this.sp().discounts = this.sp().discounts.filter((entry) => entry.player !== player.id);
    // Effects that last "until Hide" end now, used or not.
    this.sp().finite = (this.sp().finite ?? []).filter((entry) => !(entry.player === player.id && entry.expires === "thisHide"));
    // "Your next Attack this turn": a bonus no Attack used is gone at the end of the turn.
    const unused = this.sp().turnBound[player.id] ?? 0;
    if (unused) player.nextAttackPower = Math.max(0, player.nextAttackPower - unused);
    this.sp().turnBound[player.id] = 0;
    this.spEmit(hideExpiry(this.sp().ledger, this.statusRules, player.id));
    this.liftRestrictions(player.id, (entry) => entry.expires === "thisTurnEnd" || (entry.expires === "afterNextOwnInitiate" && entry.armed));
    // Cards set aside face down "until after the Hide draw" join the new hand now (those waiting for the Initiate stay).
    const back = (this.sp().escrow ?? []).filter((entry) => entry.player === player.id && (entry.release ?? "afterHideDraw") === "afterHideDraw");
    this.sp().escrow = (this.sp().escrow ?? []).filter((entry) => !back.includes(entry));
    for (const entry of back) player.hand.push(entry.card);
    this.settleReturnedGroups(player, back);
    // Effects registered for "after this Hide's normal draw" fire now, once, then end.
    const due = (this.sp().finite ?? []).filter((entry) => entry.player === player.id && entry.event === "afterNormalHideDraw");
    this.sp().finite = (this.sp().finite ?? []).filter((entry) => !due.includes(entry));
    for (const entry of due) {
      const outcome = runOps({ host: this.host(), actorId: player.id, sourceId: entry.sourceId, catalogId: entry.catalogId, ctx: { player, opponent: opponentSeat(this, player), attackCard: null }, actionKey: this.sp().action, trigger: "afterNormalHideDraw" }, entry.ops);
      if (!outcome.done) this.queueProgramChoice(outcome.continuation);
    }
  }

  /** Cards set aside together come back as a group: the player keeps the printed number in hand and discards the rest. */
  settleReturnedGroups(player, entries) {
    const groups = new Map();
    for (const entry of entries.filter((item) => item.group)) groups.set(entry.group, [...(groups.get(entry.group) ?? []), entry]);
    for (const members of groups.values()) {
      const [{ keep, catalogId, sourceId }] = members;
      if (members.length <= keep) continue;
      const cards = members.map((entry) => entry.card);
      // One option per card kept (a group of 2 keeping 1: "Keep X"); the others are discarded from hand.
      const bindings = { cards: Object.fromEntries(cards.map((card, index) => [`others${index}`, cards.filter((other) => other !== card).map((other) => other.instanceId)])) };
      const ops = [{ action: "choice", target: "self", options: cards.map((card, index) => ({ label: `Keep ${card.name}`, effects: [{ action: "discard", target: "self", options: { bind: `others${index}`, from: "hand", to: "personalDiscard", mandatoryPayment: true } }] })) }];
      const outcome = runOps({ host: this.host(), actorId: player.id, sourceId, catalogId, ctx: { player, opponent: opponentSeat(this, player), attackCard: null }, actionKey: this.sp().action, trigger: "afterNormalHideDraw", bindings }, ops);
      if (!outcome.done) this.queueProgramChoice(outcome.continuation);
    }
  }

  /** Effects registered for "your next Initiate beginning after this" are delivered now, once, then end. */
  deliverAtInitiate(player) {
    const due = (this.sp().finite ?? []).filter((entry) => entry.player === player.id && entry.event === "nextOwnInitiate");
    if (!due.length) return;
    this.sp().finite = this.sp().finite.filter((entry) => !due.includes(entry));
    for (const entry of due) {
      const outcome = runOps({ host: this.host(), actorId: player.id, sourceId: entry.sourceId, catalogId: entry.catalogId, ctx: { player, opponent: opponentSeat(this, player), attackCard: null }, actionKey: this.sp().action, trigger: "nextOwnInitiate" }, entry.ops);
      if (!outcome.done) this.queueProgramChoice(outcome.continuation);
    }
  }

  /**
   * Honor: status ticks, then the round's Scene Change. The new Location's On Reveal choices are answered before
   * initiative is decided (owner ruling, decision 226), so Honor waits for them; the core's Honor then finds the
   * scene already revealed (revealLocation) and decides initiative with whatever those choices changed (Speed).
   */
  advanceAutomaticEvents() {
    if (this.winner !== null || this.pendingChoice || this.phase !== "Honor") return super.advanceAutomaticEvents();
    if (!this.sp().honorReveal) {
      const { losses, events } = honorTick(this.sp().ledger, this.statusRules);
      for (const loss of losses) { const lost = this.loseHp(this.players[loss.seat], loss.amount, loss.status); if (lost) this.matCue("tick", loss.seat, loss.status, { amount: lost }); }
      this.spEmit(events);
      if (this.checkWinner()) return true;
      this.sceneChangedThisRound = false;
      const revealed = this.revealLocation();
      this.sp().honorReveal = { revealed };
      this.presentQueuedChoice();
      if (this.pendingChoice || this.winner !== null) return true;
    }
    return super.advanceAutomaticEvents();
  }

  // ---------- Attacks ----------

  beginAttack(playerId, card, action = {}) {
    const attacker = this.players[playerId];
    if (!card || !attacker) return false;
    // Stapled: before the Attack is declared, use the recorded zone or discard 1 card to remove it.
    const staple = stapledZone(this.sp().ledger, playerId);
    // (Settled once, before any zone cost: an Attack resumed after paying to change its zone is past this check.)
    if (staple && !action.stapleSettled && !action.zoneCostPaid) {
      const others = attacker.hand.filter((other) => other !== card);
      // An Attack whose zone is already set (a Combo's "Mid Attack", a replay in its recorded zone) uses the staple only there.
      const zones = action.zone ? [action.zone] : this.attackZoneOptions(attacker, card).map((option) => option.zone);
      const options = [...(zones.includes(staple) ? [{ id: "staple-zone", label: `Attack ${staple} (Stapled)` }] : []), ...others.map((other) => ({ id: other.instanceId, label: `Discard ${other.name} to pull the staple` }))];
      if (!options.length) return false;
      return this.offerChoice({ kind: "sp-stapled", playerId, cardId: card.instanceId, action, options });
    }
    // A labelled choice on the Attack is made as it is played, before Reactions.
    const pending = !action.spChosen && this.attackChoice(attacker, card);
    if (pending) return this.offerChoice({ kind: "sp-precommit", playerId, cardId: card.instanceId, action, options: pending.map((option) => ({ id: String(option.index), label: option.label })) });
    return super.beginAttack(playerId, card, action);
  }

  /**
   * "When declaring your Attack, exhaust this ...": each equipped item with such a use that could be taken now is asked
   * about as the Attack is declared, before Reactions, one at a time. The answer is kept (precommit) for when the use
   * fires with the strike, so the player decides it and never has it decided for them mid-strike.
   */
  declareAttack(attacker, defender, card, zone, reversal, strike = {}) {
    // A repeated strike is not another declaration of the card: nothing hears it declared again.
    if (strike.repeated) return super.declareAttack(attacker, defender, card, zone, reversal, strike);
    this.recordDeclaration(attacker, defender, card, zone, reversal);
    // "Immediately after declaration": the hand without the Attack, as it is declared; and the target's hand then.
    this.sp().declaredHand[attacker.id] = attacker.hand.filter((entry) => entry !== card).length;
    (this.sp().declaredTargetHand ??= {})[card.instanceId] = defender.hand.length;
    const offer = reversal ? null : this.declarationOffers(attacker, defender, card, zone)[0];
    if (!offer && !reversal) this.takeRiders(attacker, card, zone);
    if (!offer) this.attackDeclared(attacker, defender, card, zone, reversal);
    if (offer) return this.offerChoice({ kind: "sp-declare-use", playerId: attacker.id, prompt: `As you declare: use ${offer.name}?`, itemId: offer.instanceId, args: { defenderId: defender.id, cardId: card.instanceId, zone, strike }, options: [{ id: "use", label: `Use ${offer.name}` }, { id: "skip", label: "Not now" }] });
    return super.declareAttack(attacker, defender, card, zone, reversal, strike);
  }

  /** The Attack is declared, before Reactions: what hears a declaration hears it now (the current Location). */
  attackDeclared(attacker, defender, card, zone, reversal) { this.sceneAttackDeclared(attacker, defender, card, zone, reversal); }

  /** The riders the player set up for "your next Attack this Yell" are taken by this Attack (a different card), as declared. */
  takeRiders(attacker, card, zone) {
    const riders = this.sp().riders.filter((rider) => rider.player === attacker.id && rider.sourceId !== card.instanceId);
    // Each declaration starts unnamed: a card played again (a later turn, or back from the discard pile) did not use
    // the bonus an earlier play of it took.
    if (this.sp().attackBindings) delete this.sp().attackBindings[card.instanceId];
    if (!riders.length) return;
    this.sp().riders = this.sp().riders.filter((rider) => !riders.includes(rider));
    for (const rider of riders) {
      // "Your next Attack this Yell gains ..." from a Learned Combo: that Attack is the Combo's (no Focus, no Momentum).
      if (rider.comboRoot) (this.sp().comboAttacks ??= {})[card.instanceId] = { player: attacker.id, sourceId: rider.sourceId, catalogId: rider.catalogId, riders: [], bindings: {}, anyZone: false };
      // A rider named by its source ("an Attack using this bonus"): the scene can tell which Attack took it.
      if (rider.binding) ((this.sp().attackBindings ??= {})[card.instanceId] ??= []).push(rider.binding);
      if (rider.power && rider.unlessZone !== zone) attacker.nextAttackPower += rider.power;
      // "Gains Flow if it is a Low Kick": the permission is consumed either way.
      if (rider.flow && (!rider.requiredZone || rider.requiredZone === zone) && (!rider.requiredTag || card.tags?.includes(rider.requiredTag))) attacker.nextAttackFlow = true;
      // "May be declared Low instead of its printed zone; if changed this way, -1 on its first strike."
      if (rider.alsoZone === zone && rider.changedZonePower && !super.attackZoneOptions(attacker, card).some((option) => option.zone === zone)) attacker.nextAttackPower += rider.changedZonePower;
    }
  }

  /** "Your next Attack this Yell may use any zone except this one": the zones it adds to the next Attack's choices. */
  attackZoneOptions(player, card, flags = {}) {
    const options = super.attackZoneOptions(player, card, flags);
    if (flags.reversal) return options;
    const riders = this.sp().riders.filter((entry) => entry.player === player.id && entry.sourceId !== card?.instanceId);
    // "Any zone except this one", or "may be declared Low instead".
    const granted = riders.flatMap((rider) => rider.exceptZone !== undefined ? ZONES.filter((zone) => zone !== rider.exceptZone) : rider.alsoZone ? [rider.alsoZone] : []);
    // "It may use any legal zone": the Attack a Learned Combo plays with that rider.
    const combo = card ? this.sp().comboAttacks?.[card.instanceId] : null;
    if (combo?.anyZone) granted.push(...ZONES);
    // "Each player's first Spin Attack here each Yell may use High, Mid or Low": the current Location's zones.
    granted.push(...this.sceneZoneGrants(player, card, flags.defender));
    const extra = [...new Set(granted)].filter((zone) => !options.some((option) => option.zone === zone)).map((zone) => ({ zone, grant: "sp.zonePermission" }));
    // "Replay it in a different legal zone": never its recorded one.
    return [...options, ...extra].filter((option) => option.zone !== combo?.excludeZone);
  }

  /** The zones the current Location lets this Attack be declared in now (as its declaration would be heard). */
  sceneZoneGrants(player, card, defender) {
    const location = this.currentLocation;
    const program = location && card && this.program(location);
    if (!program || player.id !== this.activePlayer || this.phase !== "Yell") return [];
    const ctx = this.sceneContext(player, location, "attack", { attackCard: card, role: "attacker", opponent: defender ?? opponentSeat(this, player), isReversal: false });
    return sceneAttackZones(this.runFor(player, location, "passive", ctx), program);
  }

  declarationOffers(attacker, defender, card, zone) {
    return attacker.equipment.filter((item) => !(item.instanceId in this.sp().precommit) && this.program(item)?.some((op) => op.trigger === "onAttackDeclared" && op.options?.window === "ownYellDeclarationBeforeReactions"
      && costedUseOpen(this.runFor(attacker, item, "onAttackDeclared", { attackCard: card, zone, role: "attacker", opponent: defender }), op)));
  }

  /** Second Printing Reaction Items are offered when their window and conditions hold for this strike and they can pay. */
  reactionOptions(defender, window) {
    const base = super.reactionOptions(defender, window);
    if (window.reactionsSuppressed) return base;
    const context = { ...this.incomingAttackContext(window), role: "defender" };
    const extra = defender.hand.filter((card) => card.subtype === "Reaction Item" && this.program(card) && !base.some((option) => option.id === card.instanceId) && this.canPlayCard(defender, card)
      && this.program(card).some((op) => op.trigger === "onPlay" && op.action === "conditional" && conditionsPass(this.runFor(defender, card, "onPlay", context), op.conditions)));
    // Equipment whose printed use answers this strike ("once/round in an incoming strike's Reaction Window, ...").
    const items = defender.equipment.filter((card) => this.program(card)?.some((op) => op.trigger === "activate" && REACTION_USE_WINDOWS.has(op.options?.window)) && activationUsable(this.runFor(defender, card, "activate", context), this.program(card)));
    return [...base, ...extra.map((card) => ({ id: card.instanceId, label: card.name })), ...items.map((card) => ({ id: `activate:${card.instanceId}`, label: `Use ${card.name}` }))];
  }

  /** A program item used in the Reaction Window: its activation runs against the incoming strike. */
  activateEquipmentAgainst(player, equipment, context) {
    if (!this.program(equipment)) return super.activateEquipmentAgainst(player, equipment, context);
    const ctx = { player, sourceCard: equipment, ...context, role: "defender" };
    const outcome = runTrigger(this.runFor(player, equipment, "activate", ctx), this.program(equipment), "activate");
    if (!outcome.done) this.queueProgramChoice(outcome.continuation);
    return ctx;
  }

  playReactionItem(player, card, trigger, context) {
    return super.playReactionItem(player, card, trigger, this.program(card) ? { ...context, role: "defender" } : context);
  }

  /** The options of the first labelled choice an Attack makes when played, if there is a real decision. */
  attackChoice(attacker, card) {
    const program = this.program(card);
    if (!program) return null;
    const op = program.find((entry) => ["onPlay", "onAttackDeclared"].includes(entry.trigger) && entry.action === "choice" && isLabelled(entry));
    if (!op) return null;
    const run = this.runFor(attacker, card, op.trigger, { attackCard: card });
    const options = this.availableOptions(run, op);
    return options.length > 1 ? options.map(({ index, option }) => ({ index, label: option.label })) : null;
  }

  /** Likewise for a Defense: the first labelled choice it makes when declared, asked as it is chosen. */
  defenseChoice(defender, card) {
    const program = card && this.program(card);
    const op = program?.find((entry) => entry.trigger === "onDefenseDeclared" && entry.action === "choice" && isLabelled(entry));
    if (!op) return null;
    const options = this.availableOptions(this.runFor(defender, card, op.trigger, { defenseCard: card }), op);
    return options.length > 1 ? options.map(({ index, option }) => ({ index, label: option.label })) : null;
  }

  availableOptions(run, op) { return conditionsPass(run, op.conditions) ? choiceOptions(run, op) : []; }

  resolveAttack(attacker, defender, card, options = {}) {
    const result = this.resolveStrike(attacker, defender, card, options);
    this.followWithRepeatStrike();
    return result;
  }

  resolveStrike(attacker, defender, card, options = {}) {
    if (!card || !attacker.hand.includes(card)) return super.resolveAttack(attacker, defender, card, options);
    const ordinal = options.strike?.repeated ? options.strike.ordinal : 1;
    // Paper Cut and Stapled tax the actual card play once: a repeated strike is not one.
    const { powerPenalty, hpLoss, events } = ordinal > 1 ? { powerPenalty: 0, hpLoss: 0, events: [] } : attackPlayed(this.sp().ledger, this.statusRules, attacker.id);
    this.spEmit(events);
    if (hpLoss) { const lost = this.loseHp(attacker, hpLoss, "Paper Cut"); if (lost) this.matCue("cut", attacker.id, "Paper Cut", { amount: lost }); }
    const previous = this.sp().attack;
    // Who strikes whom with what, each side's Tempo before the strike (spent on it?), and what its cards paid by name.
    // An Attack a Learned Combo played (not a Reversal made with it): its attacker gains no Focus from it.
    // A Reversal a Combo made itself is the Combo's own Attack too.
    const comboEntry = this.sp().comboAttacks?.[card.instanceId];
    const comboRoot = Boolean(comboEntry) && (!options.reversal || Boolean(comboEntry.reversal));
    // A Defense a Learned Combo committed: its Block is the Combo's own action, so it fills no Momentum.
    const comboDefense = Boolean(options.defenseCard && this.sp().comboDefenses?.[options.defenseCard.instanceId]);
    const focusBefore = attacker.focus;
    const sceneRecord = this.sceneAttack(card.instanceId);
    this.sp().attack = { powerPenalty, defenseCard: options.defenseCard ?? null, bonus: 0, absorbed: 0, after: [], cardId: card.instanceId, attackerId: attacker.id, defenderId: defender.id,
      attackerTempoBefore: Boolean(attacker.tempo), defenderTempoBefore: Boolean(defender.tempo), paid: {}, comboRoot, strike: ordinal, zone: options.zone ?? null };
    const deniedBefore = stacksOf(this.sp().ledger, attacker.id, "Denied");
    try {
      const result = super.resolveAttack(attacker, defender, card, options);
      this.noteStatusDamage(result);
      // The Attack used any "next Attack" bonus, this turn's included.
      if (!options.reversal) this.sp().turnBound[attacker.id] = 0;
      // "If an Attack Hit this fighter since your last Hide": a strike that cost the defender HP.
      const landed = [...this.events].reverse().find((entry) => entry.type === "attack");
      if (landed && landed.damage > 0) this.sp().hitSinceHide[landed.defender] = true;
      // "Wholly Blocked" (a Learned Combo's word): the Attack cost its target no actual HP, whatever absorbed it
      // (a Defense, Barrier, DEF or Armor; decision 226): every strike of it, once its last has resolved.
      const attackDamage = this.noteAttackDamage(card, result);
      if (result && attackDamage === 0 && !options.reversal && !this.sp().attack.repeatFollows) ((this.sp().whollyBlocked ??= {})[attacker.id] ??= []).push(card.instanceId);
      if (landed && landed.damage === 0 && landed.defense) {
        this.sp().blockedSinceHide[landed.attacker] = true;
        if (!options.reversal) (this.sp().blockedAttacks[attacker.id] ??= []).push(card.instanceId);
        if (result?.defense) (this.sp().blockingDefenses[defender.id] ??= []).push(result.defense.instanceId);
      }
      // "Until you play a High Attack": an actual High Attack card play by that player lifts it.
      const zone = [...this.events].reverse().find((entry) => entry.type === "attack")?.zone;
      if (zone === "High" && !options.reversal) this.liftRestrictions(attacker.id, (entry) => entry.release === "ownActualHighAttackPlayedAfterRegistration");
      // Effects that wait for the strike ("after this strike") land now, in the order they were made.
      for (const effect of this.sp().attack.after.splice(0)) effect();
      if (!options.reversal && attacker.id === this.activePlayer) this.afterOwnAttackResolves(attacker);
      this.defenderItemsAfterStrike(defender, attacker, card, landed);
      this.resolveDeferredFor(card, attacker, landed);
      // "After this resolves" on the played Defense: the core runs it for the Attack only, so it runs here, once.
      const defenseCard = result?.defense;
      if (defenseCard && this.program(defenseCard)?.some((op) => op.trigger === "afterResolve")) {
        this.applyCardEffects(defender, defenseCard, "afterResolve", { opponent: attacker, attackCard: card, defenseCard, damage: result.damage, zone: landed?.zone ?? null, role: "defender", blocked: result.damage === 0 });
        for (const effect of this.sp().attack.after.splice(0)) effect();
      }
      // "After the strike resolves" on a Defense a Learned Combo committed.
      if (defenseCard && comboDefense) this.applyComboRiders(defender, defenseCard, "afterResolve", { opponent: attacker, attackCard: card, damage: result.damage, zone: landed?.zone ?? null, blocked: result.damage === 0 }, {});
      // A Block by an earlier strike of this Attack opens its Reversal window now, after the whole Attack.
      if (!this.sp().attack.repeatFollows) this.releaseHeldBlock(card.instanceId);
      this.sceneStrikeResolved(attacker, defender, card, landed, options.reversal);
      this.offerDefenseTopdecks(defenseCard);
      if (result && Number.isFinite(result.damage)) this.strikeMomentum(attacker, defender, result.damage, comboRoot, comboDefense);
      if (comboRoot) this.withholdComboFocus(attacker, focusBefore);
      // "May generate 0 printed Focus to gain Flow": the printed gain is replaced (Denied is not spent on it).
      else if (sceneRecord?.printedFocusReplaced && ordinal === 1) this.withholdPrintedFocus(attacker, card);
      else if (deniedBefore && !options.reversal && attacker.id === this.activePlayer && focus(card) > 0) {
        const { reduction, events: denied } = printedFocusGain(this.sp().ledger, this.statusRules, attacker.id, focus(card), true);
        if (reduction) { attacker.focus = Math.max(0, attacker.focus - reduction); this.telemetry.focusGenerated -= reduction; this.spEmit(denied); }
      }
      return result;
    } finally {
      // Another strike of this Attack follows: what the Location and the Combo hold for the Attack stays until its last.
      const follows = this.sp().attack.repeatFollows;
      if (follows) this.sp().repeatNext = { attackerId: attacker.id, defenderId: defender.id, cardId: card.instanceId, zone: this.sp().attack.zone, ordinal: ordinal + 1 };
      this.sp().attack = previous;
      delete this.sp().strikeMods[card.instanceId];
      if (!follows) delete this.sp().sceneAttacks?.[card.instanceId];
      delete this.sp().declaredTargetHand?.[card.instanceId];
      // A Combo's riders belong to this play of the card (its Reversal included), never to a later one; likewise those
      // on the Defense it committed.
      if (this.sp().comboAttacks?.[card.instanceId] && !follows) delete this.sp().comboAttacks[card.instanceId];
      if (options.defenseCard && this.sp().comboDefenses?.[options.defenseCard.instanceId]) delete this.sp().comboDefenses[options.defenseCard.instanceId];
      // Cards revealed and reserved for this combat are free again once it is over.
      if (!previous) this.sp().reserved = [];
      // Answers given at declaration that the strike never asked for do not carry over to a later Attack.
      for (const item of attacker.equipment) delete this.sp().precommit[item.instanceId];
    }
  }

  // ---------- A bounded repeat: more than one strike of one Attack ----------
  // "Repeat its strike exactly once against the same fighter in the same zone" (a Learned Combo's rider): one Attack-card
  // play, two strikes. Each strike is defended normally and runs the Attack's On Hit text when it Hits; its "after this
  // Attack resolves" text and any Reversal window a Block opened wait for the last strike (the lead's delegated ruling, card round 5).
  // The repeat is no card play (no Paper Cut, printed Focus, attacker XP or play text) and stops once its fighter is
  // K.O.'d or replaced.

  /** Whether another strike of this Attack follows the one resolving now (asked by the core once its damage is known). */
  anotherStrikeFollows(attacker, defender, card) {
    const attack = this.sp().attack;
    const repeat = this.sp().comboAttacks?.[card.instanceId]?.repeat;
    if (!attack || attack.cardId !== card.instanceId || !repeat) return false;
    if (attack.strike === 1) repeat.fighter = defender.activeIndex ?? 0;
    attack.repeatFollows = attack.strike < repeat.strikes && this.repeatTargetStands(attacker, defender, repeat);
    return attack.repeatFollows;
  }

  /** The recorded fighter is still there to strike: conscious, not replaced, legally targetable, its attacker conscious. */
  repeatTargetStands(attacker, defender, repeat) {
    return this.winner === null && attacker?.hp > 0 && !attacker.eliminated && defender?.hp > 0 && !defender.eliminated && (defender.activeIndex ?? 0) === repeat.fighter && this.isLegalTarget(attacker, defender);
  }

  /** The Attack's actual HP loss so far, all its strikes counted (one strike: that strike's). */
  noteAttackDamage(card, result) {
    const damage = Number(result?.damage) || 0;
    const repeat = this.sp().comboAttacks?.[card.instanceId]?.repeat;
    if (!repeat) return damage;
    repeat.damage = (repeat.damage ?? 0) + damage;
    return repeat.damage;
  }

  /** The next strike starts once the action that resolved this one is over and every question it raised has been
   * answered (queued behind them; what wraps this strike, a Boss's Guard for one, finishes first). */
  followWithRepeatStrike() {
    const next = this.sp().repeatNext;
    if (!next) return;
    delete this.sp().repeatNext;
    this.choiceQueue.push({ kind: REPEAT_STRIKE, ...next, options: [] });
  }

  /** The same card strikes again (from the play area, as no new play) at the recorded fighter, in the same zone; the
   * defender answers it as any strike. If the fighter is gone by now, the Attack ends with its last strike. */
  beginRepeatStrike({ attackerId, defenderId, cardId, zone, ordinal }) {
    const attacker = this.players[attackerId], defender = this.players[defenderId];
    const card = attacker?.played.find((entry) => entry.instanceId === cardId);
    const repeat = this.sp().comboAttacks?.[cardId]?.repeat;
    if (!card || !repeat || !this.repeatTargetStands(attacker, defender, repeat)) return this.endAttackWithoutRepeat(attacker, defender, card, cardId);
    attacker.played.splice(attacker.played.indexOf(card), 1);
    attacker.hand.push(card);
    this.emit({ type: "repeat-strike", player: attacker.id, card: card.catalogId, target: defender.id, zone: zone ?? null, strike: ordinal });
    return this.declareAttack(attacker, defender, card, zone, false, { repeated: true, ordinal });
  }

  /** No further strike: what waited for the Attack's last strike happens now (its after-resolve text, the held
   * Reversal window, the Location's end of the Attack). */
  endAttackWithoutRepeat(attacker, defender, card, cardId) {
    const repeat = this.sp().comboAttacks?.[cardId]?.repeat;
    const damage = repeat?.damage ?? 0;
    this.emit({ type: "repeat-strike-stopped", player: attacker?.id ?? null, card: card?.catalogId ?? null });
    if (card && attacker && this.winner === null) {
      const context = { opponent: defender, attackCard: card, damage, zone: null, isReversal: false };
      this.applyCardEffects(attacker, card, "afterResolve", context);
      this.applyEquipmentTrigger(attacker, "afterResolve", { ...context, resolvedCard: card }, { side: "own" });
    }
    this.releaseHeldBlock(cardId);
    // "Wholly Blocked" and "its first strike" read the whole Attack as it stopped (decision 226).
    if (card && attacker && damage === 0) ((this.sp().whollyBlocked ??= {})[attacker.id] ??= []).push(cardId);
    const firstStrikeDamage = this.sceneAttack(cardId)?.firstStrikeDamage ?? damage;
    if (card && attacker && defender) this.sceneAttackOver(attacker, defender, card, { attackCard: card, zone: null, damage, blocked: damage === 0, isReversal: false, defenseCard: null, firstStrikeDamage }, false);
    delete this.sp().comboAttacks?.[cardId];
    delete this.sp().sceneAttacks?.[cardId];
    return true;
  }

  /** A Block by an earlier strike of this Attack opened no Reversal window yet: it opens once the whole Attack is over,
   * unless the last strike's own Block already did. */
  releaseHeldBlock(cardId) {
    const held = this.sp().heldBlock;
    if (!held || held.cardId !== cardId) return;
    delete this.sp().heldBlock;
    if (this.queuedReversal) return;
    super.afterDefenseBlocked(this.players[held.defenderId], this.players[held.attackerId], held.details);
    if (this.queuedReversal) this.queuedReversal.defenseCardId = held.defenseCardId;
  }

  /** The Attack's printed Focus, replaced by a Location: taken back (never below 0). */
  withholdPrintedFocus(attacker, card) {
    const printed = Math.min(attacker.focus, focus(card));
    if (printed <= 0) return;
    attacker.focus -= printed;
    this.telemetry.focusGenerated -= printed;
    this.emitSceneEvent("scene-focus-replaced", { player: attacker.id, card: card.catalogId, amount: printed });
  }

  /** The printed Focus (and any other gain) a Combo's Attack gave its attacker is taken back: never more than before. */
  withholdComboFocus(attacker, focusBefore) {
    const gained = attacker.focus - focusBefore;
    if (gained <= 0) return;
    attacker.focus = focusBefore;
    this.telemetry.focusGenerated -= gained;
    this.emit({ type: "combo-focus-suppressed", player: attacker.id, amount: gained });
  }

  /** "After a Low strike Hits your fighter, exhaust this: ...": the struck fighter's items with such a use, once the
   * strike has resolved (only uses printed for the struck side; the attacker's items had their own pass). */
  defenderItemsAfterStrike(defender, attacker, card, landed) {
    if (!landed || landed.defender !== defender.id) return;
    const ctx = { player: defender, opponent: attacker, attackCard: card, damage: landed.damage, zone: landed.zone ?? null, role: "defender", blocked: landed.damage === 0 && Boolean(landed.defense) };
    for (const item of [...defender.equipment]) {
      const uses = (this.program(item) ?? []).filter((op) => op.trigger === "afterResolve" && STRUCK_SIDE_WINDOWS.has(op.options?.window));
      if (!uses.length) continue;
      const outcome = runTrigger(this.runFor(defender, item, "afterResolve", { ...ctx, sourceCard: item }), uses, "afterResolve");
      if (!outcome.done) this.queueProgramChoice(outcome.continuation);
    }
  }

  /**
   * "Only the highest-DEF matching Armor card contributes Armor DEF to its first strike": of the struck fighter's Armor
   * covering the strike's zone (and not ignored by the strike), the one with the highest Armor DEF (the first equipped of
   * equals: a strike cannot wait for the defender to pick, and equals give the same DEF). Worked out once per strike, with
   * how many matching Armor cards the fighter wears (excluded ones included) kept under the printed name.
   */
  keptArmor(defender, zone, mods) {
    if (mods.keptArmorId !== undefined) return mods.keptArmorId;
    const matching = defender.equipment.map((card) => ({ card, amount: this.armorDefFor(card, zone) })).filter((entry) => entry.amount !== null);
    (mods.coverage ??= {})[mods.keepHighestArmor] = matching.length;
    const eligible = matching.filter((entry) => !mods.ignoreArmor?.includes(entry.card.instanceId));
    const best = eligible.reduce((top, entry) => (!top || entry.amount > top.amount ? entry : top), null);
    mods.keptArmorId = best?.card.instanceId ?? null;
    return mods.keptArmorId;
  }

  /** The Armor DEF an equipped card's program gives a strike in this zone, or null when it is no Armor covering it. */
  armorDefFor(card, zone) {
    const ops = (this.program(card) ?? []).filter((op) => op.options?.handler === "paperfu.armorContribution" && (op.options.zones.includes(zone) || op.options.zones.includes("Any")));
    return ops.length ? ops.reduce((total, op) => total + op.options.amount, 0) : null;
  }

  /** The zones an equipped Armor covers (its program's Armor DEF contribution; "Any" covers all three). */
  armorZones(card) {
    const zones = (this.program(card) ?? []).filter((op) => op.options?.handler === "paperfu.armorContribution").flatMap((op) => op.options.zones ?? []);
    return zones.includes("Any") ? ZONES : zones.filter((zone) => ZONES.includes(zone));
  }

  /** A Weapon's printed Weapon ATK: what its program contributes while equipped. */
  printedWeaponAtk(card) { return (this.program(card) ?? []).filter((op) => op.trigger === "passive" && op.options?.handler === "paperfu.weaponContribution").reduce((total, op) => total + op.options.amount, 0); }
  /** "It gives no ATK bonus against your fighter for the rest of this turn." */
  weaponSuppressed(card, targetId) { return this.sp().weaponSuppressions.some((entry) => entry.weaponId === card.instanceId && entry.against === targetId); }

  /** The Weapon ATK a Weapon gives this strike, after what the strike ignores (one Weapon's, or a total across them);
   * recorded per Weapon for what reads it later ("a contributing Weapon"). */
  weaponAtkGiven(player, card, amount, ctx) {
    const mods = this.sp().strikeMods[ctx.attackCard.instanceId] ??= {};
    // "Your Weapons add no ATK bonus to any of its strikes" (a Learned Combo's Reversal).
    let given = this.weaponSuppressed(card, ctx.opponent?.id) || mods.noOwnWeaponAttack ? 0 : amount;
    if (given > 0 && mods.ignoreWeapon?.[card.instanceId]) given -= Math.min(given, mods.ignoreWeapon[card.instanceId]);
    if (given > 0 && mods.ignoreWeaponTotal) { const ignored = Math.min(given, mods.ignoreWeaponTotal); given -= ignored; mods.ignoreWeaponTotal -= ignored; }
    (mods.weaponGiven ??= {})[card.instanceId] = given;
    return given;
  }

  /** A Weapon paid away as its own Attack is declared ("discard this equipped Weapon: ...") is no longer equipped when
   * the strike's Power is counted: the Weapon ATK it gave this strike is taken back. */
  withdrawContribution(run, card) {
    const player = this.players[run.actorId];
    const attack = this.sp().attack;
    if (!attack || attack.attackerId !== player.id || run.ctx.role !== "attacker" || run.ctx.attackCard?.instanceId !== attack.cardId || !player.equipment.includes(card)) return;
    const given = this.sp().strikeMods[attack.cardId]?.weaponGiven?.[card.instanceId] ?? 0;
    if (given) run.ctx.attackPowerModifier = (run.ctx.attackPowerModifier ?? 0) - given;
  }

  /** Effects a Reaction held for this strike ("if it is Blocked", "after that strike") run now, with its outcome. */
  resolveDeferredFor(card, attacker, landed) {
    const due = this.sp().deferred.filter((entry) => entry.attackId === card.instanceId);
    if (!due.length) return;
    this.sp().deferred = this.sp().deferred.filter((entry) => !due.includes(entry));
    const blocked = Boolean(landed && landed.damage === 0 && landed.defense);
    for (const entry of due) {
      if (entry.event === "boundStrikeBlocked" && !blocked) continue;
      const player = this.players[entry.player];
      const ctx = { player, opponent: attacker, attackCard: null, damage: landed?.damage ?? 0, zone: landed?.zone ?? null, role: "defender", blocked };
      const outcome = runOps({ host: this.host(), actorId: player.id, sourceId: entry.sourceId, catalogId: entry.catalogId, ctx, actionKey: this.sp().action, trigger: "afterResolve" }, entry.ops);
      if (!outcome.done) this.queueProgramChoice(outcome.continuation);
    }
    this.checkWinner();
  }

  /** "Until Hide, after one of your Attacks resolves in a different zone from your previous one": fire once, then end. */
  afterOwnAttackResolves(attacker) {
    const attacks = attacker.comboFacts?.turnAttacks ?? [];
    if (attacks.length < 2 || attacks.at(-1).zone === attacks.at(-2).zone) return;
    const due = (this.sp().finite ?? []).filter((entry) => entry.player === attacker.id && entry.event === "afterOwnAttackResolves");
    this.sp().finite = this.sp().finite.filter((entry) => !due.includes(entry));
    for (const entry of due) {
      const outcome = runOps({ host: this.host(), actorId: attacker.id, sourceId: entry.sourceId, catalogId: entry.catalogId, ctx: { player: attacker, opponent: opponentSeat(this, attacker), attackCard: null }, actionKey: this.sp().action, trigger: "afterOwnAttackResolves" }, entry.ops);
      if (!outcome.done) this.queueProgramChoice(outcome.continuation);
    }
  }

  /** The attack event says what statuses did to the strike: Crumpled and Laminate's bonus, Barrier's absorption. */
  noteStatusDamage(result) {
    const { bonus, absorbed } = this.sp().attack;
    const event = [...this.events].reverse().find((entry) => entry.type === "attack");
    if (!result || !event || (!bonus && !absorbed)) return;
    event.breakdown.status = { bonus, absorbed };
    event.breakdown.prevented = Math.max(0, event.breakdown.prevented + bonus);
  }

  /** The cards a player plays on their own turn, as cards, for "earlier this Yell" (defense cards and Reversals are not). */
  markComboCardPlayed(player, card, zone = "", options = {}) {
    super.markComboCardPlayed(player, card, zone, options);
    if (!options.outsideTurn && player.id === this.activePlayer && this.phase === "Yell") (this.sp().played[player.id] ??= []).push(card);
    // "Your next Kata this turn grants 2 bonus Focus" (an actual Kata play on its owner's turn, not the card that set it).
    const kataBonus = this.sp().kataBonus[player.id];
    if (kataBonus && isKataCard(card) && card.instanceId !== kataBonus.sourceId && !options.outsideTurn && player.id === this.activePlayer) { delete this.sp().kataBonus[player.id]; this.gainFocusFor(player, kataBonus.focus); }
    // "If you play that Kata during that turn, gain 1 extra Focus" (only an actual play on its owner's turn).
    const bonus = this.sp().playBonus[card.instanceId];
    if (bonus && bonus.player === player.id && !options.outsideTurn && player.id === this.activePlayer) { delete this.sp().playBonus[card.instanceId]; this.gainFocusFor(player, bonus.amount); }
  }

  /** "Actually drew a card during their current Yell". */
  draw(player, amount) {
    const before = player.hand.length;
    super.draw(player, amount);
    if (player.hand.length > before && player.id === this.activePlayer && this.phase === "Yell") (this.sp().yellDraws ??= {})[player.id] = true;
  }

  /** A used Consumable returning to the Supply (the box) is a scene event: the event's card and the player who used it. */
  returnToBox(player, card) {
    const returned = super.returnToBox(player, card);
    if (returned && card?.subtype === "Consumable") this.locationEvent("consumableReturned", player, { eventCard: card, consumableUser: player.id });
    return returned;
  }

  /** "After the third core Flow draw actually occurs here": an Attack's Flow draw, with the cards it actually drew. */
  flowDrawn(player, drawn) { if (this.currentLocation) this.locationEvent("coreFlowDraw", player, { cardsDrawn: drawn }); }

  /** An attacker spends Tempo on a strike: what hears it may change what Tempo gives that strike ("+2 instead of +1"). */
  attackTempoSpent(attacker, defender, card, zone) {
    if (!this.currentLocation) return 0;
    const ctx = this.locationEvent("tempoSpent", attacker, { attackCard: card, zone: zone ?? null, role: "attacker", opponent: defender, tempoLegal: true }, { fighters: { target: defender.id } });
    return ctx?.tempoPowerChange ?? 0;
  }

  /**
   * A Consumable use (and a Kata, where the Location offers to skip its effect) in its player's own Yell is heard before it is committed (consumableUseCommit, with whether the use
   * is legal and payable); a question that raises (a Location's "you may discard 1 Attack") is answered first, and the use
   * resolves once nothing is waiting (resumeDeferredUse).
   */
  playCard(player, card, options = {}) {
    // "When you play your first Kata here during your Yell, you may skip its effect": asked before the effect; the play
    // waits for the answer, then resolves (its effect skipped, or not).
    if (card?.subtype === "Kata" && !options.commitHeard && player.id === this.activePlayer && this.phase === "Yell" && this.sceneHears("beforeKataEffect") && this.cardPlayLegal(player, card)) {
      this.locationEvent("beforeKataEffect", player, { eventCard: card });
      if (this.pendingChoice) { this.sp().deferredUse = { playerId: player.id, cardId: card.instanceId, options }; return true; }
    }
    if (card?.subtype === "Consumable" && !options.commitHeard && player.id === this.activePlayer && this.phase === "Yell" && this.sceneHears("consumableUseCommit")) {
      this.locationEvent("consumableUseCommit", player, { eventCard: card, consumableLegal: this.consumableUseLegal(player, card) });
      if (this.pendingChoice) { this.sp().deferredUse = { playerId: player.id, cardId: card.instanceId, options }; return true; }
    }
    return super.playCard(player, card, options);
  }

  /** Whether the current Location's program answers this scene event at all. */
  sceneHears(event) {
    const program = this.program(this.currentLocation);
    const hears = (ops) => [].concat(ops ?? []).some((op) => (op?.conditions ?? []).some((condition) => condition.kind === "locationEvent" && condition.value === event) || hears(op?.then));
    return Boolean(program) && hears(program);
  }

  /** A legal Consumable play now, its printed costs payable (the play-card action the table offers). */
  consumableUseLegal(player, card) { return this.cardPlayLegal(player, card); }
  cardPlayLegal(player, card) { return this.getLegalActions(player.id).some((action) => action.type === "play-card" && action.cardId === card.instanceId); }

  /** The Consumable use that waited for a question its commit raised: resolved once nothing is waiting. */
  resumeDeferredUse() {
    const deferred = this.sp().deferredUse;
    if (!deferred || this.pendingChoice) return;
    delete this.sp().deferredUse;
    const player = this.players[deferred.playerId];
    const card = player?.hand.find((entry) => entry.instanceId === deferred.cardId);
    if (card) super.playCard(player, card, { ...deferred.options, commitHeard: true });
    // A Kata's skipped effect belongs to that play only.
    delete this.sp().skippedKata;
  }

  /** A Consumable use that resolved is a scene event too, and so is an equip (with the Hands it found and left free). */
  resolvePlayedCard(player, card, options = {}) {
    const freeHandsBefore = this.freeHands(player);
    const result = super.resolvePlayedCard(player, card, options);
    if (card?.subtype === "Consumable") this.runAfterConsumable(player, card, result !== null);
    if (result !== null && card?.subtype === "Consumable") this.locationEvent("consumableResolve", player, { eventCard: card, consumableUsed: true });
    if (result !== null && player.equipment.includes(card)) this.locationEvent("equipmentEquip", player, { eventCard: card, freeHandsBefore, freeHandsAfter: this.freeHands(player) });
    // "After your first Kata here fully resolves": heard once the action is over (its questions answered).
    if (result !== null && card?.subtype === "Kata") this.queueSceneEvent("kataResolved", player, { eventCard: card });
    if (this.sp().skippedKata === card?.instanceId) delete this.sp().skippedKata;
    return result;
  }

  /** What waited for this Consumable use to resolve ("after that Consumable resolves"): run now, as the player that set
   * it up; a cancelled use gives nothing. */
  runAfterConsumable(player, card, resolved) {
    const waiting = (this.sp().afterConsumable ?? []).filter((entry) => entry.cardId === card.instanceId);
    if (!waiting.length) return;
    this.sp().afterConsumable = this.sp().afterConsumable.filter((entry) => !waiting.includes(entry));
    if (!resolved) return;
    for (const entry of waiting) {
      const owner = this.players[entry.playerId];
      const source = { instanceId: entry.sourceId, catalogId: entry.catalogId };
      const outcome = runOps({ ...this.runFor(owner, source, "passive", this.sceneContext(owner, source, "consumableResolve", { eventCard: card })), catalogId: entry.catalogId }, entry.ops);
      if (!outcome.done) this.queueProgramChoice(outcome.continuation);
    }
  }

  /** The Hands of this player's active fighter that no equipped card occupies. */
  freeHands(player) { return Math.max(0, Number(this.definition.equipment?.weaponHands?.capacity ?? 2) - this.handsOccupied(player)); }

  /** Can this card be equipped from hand now, as a normal hand equip (slots, Hands and replacement respected)? */
  canEquipFromHand(player, card) {
    return Boolean(card) && player.hand.includes(card) && ["Weapon", "Gear", "Defense Equipment"].includes(card.subtype) && !player.noEquipThisTurn && this.canPlayCard(player, card) && this.equipReplacementOptions(player, card).length > 0;
  }

  /** An equipped card back to its owner's hand, keeping its instance and condition (its durability state travels with
   * the instance); in hand it is no longer ready or exhausted. */
  returnEquipmentToHand(player, card) {
    if (!player.equipment.includes(card)) return false;
    if (this.equipmentIsExhausted(player, card)) this.setEquipmentReady(player, card, true);
    this.moveCard(player, card, "hand");
    this.emit({ type: "equipment-returned", player: player.id, card: card.catalogId });
    return true;
  }

  // ---------- Market discounts ----------

  /** The first discount a player registered that applies ("your next purchase"), and what it takes off this card. */
  spDiscountFor(player, card) {
    const entry = this.sp().discounts.find((discount) => discount.player === player.id);
    if (!entry) return null;
    const permanent = ["Weapon", "Armor", "Gear", "Defense Equipment"].includes(card?.subtype) || ["Weapon", "Armor", "Gear"].includes(card?.designType);
    return { entry, amount: permanent && entry.equipmentAmount !== undefined ? entry.equipmentAmount : entry.amount };
  }

  purchasePlan(player, card) {
    return this.withSurcharges(player, this.withSceneDiscounts(player, card, this.discountedPlan(player, card)));
  }

  /** "Your Market purchase here costs N less, minimum M": the current Location's discounts for this Market card (the
   * purchasePrice event, read without spending anything). Each one names itself on the plan when it lowers the price,
   * with the Focus it actually took off (a minimum can leave less than its printed amount). */
  withSceneDiscounts(player, card, plan) {
    const location = this.currentLocation;
    const program = this.program(location);
    if (!program || !card || !this.market.includes(card) || !Number.isFinite(plan.price)) return plan;
    const run = this.runFor(player, location, "passive", this.sceneContext(player, location, "purchasePrice", { eventCard: card }));
    let { price } = plan;
    const used = [];
    const savings = [];
    // A price paid partly with a discarded card counts only for the purchase that pays it (costedPurchase).
    const paying = this.sp().costedPurchase;
    for (const discount of scenePurchaseDiscounts(run, program, card)) {
      if (discount.discard && !(paying?.cardId === card.instanceId && paying.bind === discount.bind)) continue;
      if (price <= discount.floor) continue;
      const lowered = Math.max(discount.floor, price - discount.amount);
      used.push(discount.bind);
      savings.push(price - lowered);
      price = lowered;
    }
    return used.length ? { ...plan, price, sceneDiscounts: used, sceneDiscountSavings: savings } : plan;
  }

  discountedPlan(player, card) {
    const plan = super.purchasePlan(player, card);
    const discount = card && Number.isFinite(plan.price) ? this.spDiscountFor(player, card) : null;
    // "Costs N less, minimum M": never below the minimum, and never raises a price already below it.
    if (!discount || plan.price <= discount.entry.floor) return plan;
    return { ...plan, price: Math.max(discount.entry.floor, plan.price - discount.amount), spDiscount: discount.entry };
  }

  /** "Their next paid Market purchase this round costs +N after discounts" (each card's own surcharge): a purchase that
   * is free after discounts is not paid, so it neither pays nor uses a surcharge. */
  withSurcharges(player, plan) {
    const surcharges = this.liveSurcharges(player.id);
    if (!surcharges.length || !Number.isFinite(plan.price) || plan.price <= 0) return plan;
    const minimum = Math.max(...surcharges.map((entry) => entry.minimum));
    return { ...plan, price: Math.max(minimum, plan.price + surcharges.reduce((total, entry) => total + entry.amount, 0)), spSurcharges: surcharges };
  }

  /** Surcharges live until the next Honor (while the round they were made in lasts). */
  liveSurcharges(playerId) { return (this.sp().surcharges ?? []).filter((entry) => entry.player === playerId && entry.round === this.round); }

  /** One surcharge per player from each card: a new one replaces that card's old one. */
  placePurchaseSurcharge(playerId, catalogId, { amount, minimum }) {
    const player = this.players[playerId];
    if (!player || player.isBoss) return;
    const others = (this.sp().surcharges ?? []).filter((entry) => entry.round === this.round && !(entry.player === playerId && entry.catalogId === catalogId));
    this.sp().surcharges = [...others, { player: playerId, catalogId, amount, minimum, round: this.round }];
    this.emit({ type: "purchase-surcharge", player: playerId, card: catalogId, amount });
  }

  /**
   * "Discard 1 Attack from hand as part of a Market purchase to reduce its price by 2, minimum 1": each such price the
   * current Location offers for this card now, with the hand cards that can pay it. Only a price lower than the
   * ordinary one is offered.
   */
  costedPurchaseOffers(player, card) {
    const location = this.currentLocation;
    const program = this.program(location);
    if (!program || !card || !this.market.includes(card)) return [];
    const run = this.runFor(player, location, "passive", this.sceneContext(player, location, "purchasePrice", { eventCard: card }));
    const ordinary = this.purchasePlan(player, card).price;
    return scenePurchaseDiscounts(run, program, card).filter((discount) => discount.discard).flatMap((discount) => {
      const payers = discount.payers;
      if (payers.length < discount.discard.amount) return [];
      const price = this.withCostedPurchase(card, discount.bind, () => this.purchasePlan(player, card).price);
      return price < ordinary ? [{ bind: discount.bind, price, payers }] : [];
    });
  }

  /** `work` with the purchase of `card` paying the named costed discount. */
  withCostedPurchase(card, bind, work) {
    const before = this.sp().costedPurchase;
    this.sp().costedPurchase = { cardId: card.instanceId, bind };
    try { return work(); } finally { this.sp().costedPurchase = before; }
  }

  /** The lowest price this player could pay for the card now (a costed Location discount included). */
  purchaseCost(player, card) {
    const ordinary = super.purchaseCost(player, card);
    return Math.min(ordinary, ...this.costedPurchaseOffers(player, card).map((offer) => offer.price));
  }

  /** A purchase with a costed Location discount on offer asks how it is paid before it completes: discard a card for the
   * lower price, or pay the ordinary price (offered only when affordable). Nothing is paid until the answer. */
  buy(player, card) {
    const offers = this.sp().costedPurchase ? [] : this.costedPurchaseOffers(player, card).filter((offer) => offer.price <= player.focus);
    if (!offers.length) return this.completePurchase(player, card);
    const ordinary = this.purchasePlan(player, card).price;
    const options = [
      // Each payment names the card it discards (the mat shows that card on its button).
      ...offers.flatMap((offer) => offer.payers.map((payer) => ({ id: `${offer.bind}|${payer.instanceId}`, cardId: payer.instanceId, label: `Discard ${payer.name}: pay ${offer.price} Focus` }))),
      ...(ordinary <= player.focus ? [{ id: "ordinary", label: `Pay ${ordinary} Focus` }] : []),
    ];
    const asker = this.currentLocation?.name;
    return this.offerChoice({ kind: "sp-costed-purchase", playerId: player.id, cardId: card.instanceId, prompt: `${asker ? `${asker}: ` : ""}How do you pay for ${card.name}?`, options });
  }

  /** The answer to a costed purchase: the card is discarded and the Focus paid together, then the card is bought. */
  resolveCostedPurchase(pending, selected) {
    const player = this.players[pending.playerId];
    const card = this.market.find((entry) => entry.instanceId === pending.cardId);
    if (!card) return true;
    if (selected === "ordinary") return this.withCostedPurchase(card, null, () => this.completePurchase(player, card)) || true;
    const [bind, payerId] = String(selected).split("|");
    const payer = player.hand.find((entry) => entry.instanceId === payerId);
    if (!payer) return true;
    return this.withCostedPurchase(card, bind, () => {
      if (this.purchasePlan(player, card).price > player.focus) return true;
      this.discardCard(player, payer);
      return this.completePurchase(player, card) || true;
    });
  }

  completePurchase(player, card) {
    const plan = this.purchasePlan(player, card);
    const bought = super.buy(player, card);
    if (bought && plan.spDiscount) this.sp().discounts = this.sp().discounts.filter((entry) => entry !== plan.spDiscount);
    // "A card you bought (paying Focus) from the ordinary Market this Ascend": remembered by instance until the turn ends.
    if (bought && plan.price > 0) this.recordAscendPurchase(player, card);
    // "You may put that bought card on top of your deck instead of in discard" (the discount it used says so).
    if (bought && plan.spDiscount?.topdeckOption) this.offerTopdeckPurchase(player, card, plan.spDiscount);
    // Paying the surcharge removes it.
    if (bought && plan.spSurcharges) this.sp().surcharges = this.sp().surcharges.filter((entry) => !plan.spSurcharges.some((paid) => paid.player === entry.player && paid.catalogId === entry.catalogId));
    // A completed paid purchase spends the Location discounts its price was worked out with (they hear it again).
    if (bought && plan.price > 0) this.locationEvent("purchasePrice", player, { eventCard: card, purchaseCompleted: true, sceneDiscounts: plan.sceneDiscounts ?? [], sceneDiscountSavings: plan.sceneDiscountSavings ?? [] });
    // After the purchase and the Market's refill, the current Location hears it (the bought card is the event's card,
    // with the Location discounts it used by name).
    if (bought) this.locationEvent("purchase", player, { eventCard: card, sceneDiscounts: (plan.sceneDiscounts ?? []).filter(Boolean) });
    return bought;
  }

  /** "Bought from the ordinary Market this Ascend" (paying Focus): forgotten at that player's Hide. */
  recordAscendPurchase(player, card) { ((this.sp().ascendPurchases ??= {})[player.id] ??= []).push(card.instanceId); }

  /** Ask the buyer whether the card just bought goes on top of their deck (asked like any program choice). */
  offerTopdeckPurchase(player, card, discount) {
    const ops = [{ action: "choice", target: "self", options: [
      { label: `Put ${card.name} on top of your deck`, effects: [{ action: "choice", target: "self", options: { operation: "moveCards", from: "eventCard", to: "deckTop" } }] },
      { label: "Leave it in your discard pile", effects: [] },
    ] }];
    const source = this.knownCombos(player).find((combo) => combo.instanceId === discount.sourceId) ?? null;
    const outcome = runOps({ ...this.runFor(player, source, "activate", { attackCard: null, eventCard: card }), catalogId: discount.catalogId }, ops);
    if (!outcome.done) this.queueProgramChoice(outcome.continuation);
  }

  // ---------- Locations ----------
  // Rules (Locations and Scene Changes): one Location is current for everyone. It changes at every Honor, after a K.O.,
  // and when its own Scene Change rule fires; that change waits until the enclosing action (a whole Attack included)
  // is over, and a K.O. change at the same time is the same change. Counters belong to one scene entry.

  /** The scene of the current Location: its entry number, its shared counters and whether it has asked to change. */
  scene() { return this.sp().scene ??= { entry: 0, counts: {}, exitRequested: false, state: {}, sequences: {}, speed: {} }; }

  /** A Scene Change (core) also starts a new scene entry and resolves the new Location's On Reveal for each player.
   * At Honor the scene was already revealed (advanceAutomaticEvents): the core's own reveal call is that one. */
  revealLocation() {
    const early = this.phase === "Honor" ? this.sp().honorReveal : null;
    if (early) { delete this.sp().honorReveal; this.sceneChangedThisRound = early.revealed; return early.revealed; }
    const revealed = super.revealLocation();
    if (!revealed) return revealed;
    // The Location names itself on the event: its catalog ID is shared with a First Printing Location.
    const change = this.events.findLast((event) => event.type === "scene-change");
    if (change) change.name = this.currentLocation.name;
    this.sp().scene = { entry: this.scene().entry + 1, counts: {}, exitRequested: false, state: {}, sequences: {}, speed: {} };
    this.sp().sceneExitPending = false;
    this.locationEvent("sceneReveal", this.players[this.activePlayer] ?? this.players[0]);
    return revealed;
  }

  /** The current Location's program answers one scene event, as `player` (the event's actor). Returns the context it
   * ran in (what its effects added to the strike), or null when no Location answers. `bindings` names fighters
   * ("target": the fighter the event's Attack targets). */
  locationEvent(event, player, context = {}, bindings = {}) {
    const location = this.currentLocation;
    const program = this.program(location);
    if (!program || !player) return null;
    const ctx = this.sceneContext(player, location, event, context);
    const outcome = runTrigger({ ...this.runFor(player, location, "passive", ctx), bindings }, program, "passive");
    // The scene did something for this event (an effect, a count, a question): the log and the card trials read it.
    if (outcome.performed) this.emitSceneEvent("scene-effect", { event, player: player.id });
    if (!outcome.done) this.queueProgramChoice(outcome.continuation);
    return ctx;
  }

  // ---------- Locations at strike time ----------
  // The current Location hears each strike: "attack" as the Attack is declared (before Reactions), "defense" as a
  // Defense card is played, then once the strike has resolved "strikeResult" (the attacker), "block" (the defender, when
  // it dealt no actual HP loss) and "afterAttack" (the attacker). What a Location gives an Attack at declaration (Power,
  // Flow, marks read later) is held in a record for that Attack until it has resolved.

  /** The Location's record of a declared Attack (by its card instance), if any. */
  sceneAttack(attackId) { return attackId ? this.sp().sceneAttacks?.[attackId] ?? null : null; }

  /** The Attack is declared: the Location hears it with its target bound. */
  sceneAttackDeclared(attacker, defender, card, zone, reversal) {
    if (!this.currentLocation) return null;
    const record = { attackerId: attacker.id, targetId: defender.id, zone: zone ?? null, power: 0, piercing: 0, flow: false, flowAtPlay: this.flowAtPlay(attacker, defender, card, zone, reversal), marks: [], speeds: { [attacker.id]: this.currentSpeed(attacker), [defender.id]: this.currentSpeed(defender) },
      previousZone: reversal ? null : this.previousDeclaredZone(attacker, defender, card) };
    (this.sp().sceneAttacks ??= {})[card.instanceId] = record;
    const target = { fighters: { target: defender.id } };
    this.locationEvent("attack", attacker, { attackCard: card, zone, role: "attacker", opponent: defender, isReversal: Boolean(reversal) }, target);
    // Its printed Focus is about to be gained (with the card play; a Reversal gains none).
    if (!reversal) this.locationEvent("focusGeneration", attacker, { attackCard: card, eventCard: card, zone, role: "attacker", opponent: defender }, target);
    return record;
  }

  /** "A Flow Attack": Flow the Attack has as it is played (its printed Flow keyword, or Flow given to the next Attack
   * before this declaration), never the Location's own. A Reversal never has Flow. */
  flowAtPlay(attacker, defender, card, zone, reversal) {
    if (reversal) return false;
    const granted = attacker.statuses.some((status) => status.action === "grantFlow" && status.duration === "nextAttack" && !status.consumed && this.statusMatches(status, { card, zone, targetId: defender.id }));
    return Boolean(card.tags?.includes("Flow") || attacker.nextAttackFlow || granted);
  }

  /** The strike's Attack Power counts what the Location gave the Attack ("Location" in the breakdown). */
  applyLocationEvent(player, locationEvent, context = {}) {
    const result = super.applyLocationEvent(player, locationEvent, context);
    const card = context.attackCard;
    if (locationEvent !== "attack" || !card || !context.opponent) return result;
    // An Attack resolved without a declaration (none in normal play) is heard now.
    const record = this.sceneAttack(card.instanceId) ?? this.sceneAttackDeclared(player, context.opponent, card, context.zone, context.isReversal);
    // What the Location gave the Attack is for its first strike only.
    if (!record || (this.sp().attack?.strike ?? 1) > 1) return result;
    if (record.power) result.attackPowerModifier = (result.attackPowerModifier ?? 0) + record.power;
    if (record.piercing) result.piercing = (result.piercing ?? 0) + record.piercing;
    if (record.flow) result.flow = true;
    return result;
  }

  /** "Your Defense gets +2 Guard" from the Location: heard after the Defense card's own declaration (its costs paid). */
  sceneDefense(defender, card, context, result) {
    const ctx = this.locationEvent("defense", defender, { attackCard: context.attackCard ?? null, zone: context.zone ?? null, role: "defender", opponent: context.opponent ?? opponentSeat(this, defender), defenseCard: card },
      context.opponent ? { fighters: { target: context.opponent.id } } : {});
    // A strike may ignore Guard granted by Ongoing effects (the Location's): the Location still hears the Defense.
    const ignored = this.sp().strikeMods[context.attackCard?.instanceId]?.ignoreOngoingGuard;
    if (ctx?.guardModifier && !ignored) result.guardModifier = (result.guardModifier ?? 0) + ctx.guardModifier;
  }

  /** The strike has resolved: the Location hears its result, a Block (no actual HP loss), then the end of the Attack. */
  sceneStrikeResolved(attacker, defender, card, landed, reversal) {
    if (!landed) return;
    const damage = Number(landed.damage) || 0;
    const defenseCard = this.sp().attack?.defenseCard ?? null;
    // "The first actual Hit by" this Attack card: its record remembers a Hit (a repeated strike can be the first).
    const record = this.sceneAttack(card.instanceId);
    const firstActualHit = damage > 0 && !record?.hit;
    if (record && damage > 0) record.hit = true;
    // "If its first strike was Blocked / dealt at least 3": the first strike's actual HP loss, kept for the whole Attack.
    if (record && (this.sp().attack?.strike ?? 1) === 1) record.firstStrikeDamage = damage;
    const strike = { attackCard: card, zone: landed.zone ?? null, damage, blocked: damage === 0, isReversal: Boolean(reversal), defenseCard, firstStrikeDamage: record?.firstStrikeDamage ?? damage };
    const target = { fighters: { target: defender.id } };
    this.locationEvent("strikeResult", attacker, { ...strike, firstActualHit, role: "attacker", opponent: defender }, target);
    if (damage === 0) this.locationEvent("block", defender, { ...strike, role: "defender", opponent: attacker }, { fighters: { target: attacker.id } });
    // A played Defense that has Blocked here (this scene entry) Blocks here for the first time only once.
    if (damage === 0 && defenseCard && this.currentLocation) (this.scene().blockedDefenses ??= []).push(defenseCard.instanceId);
    // The whole Attack is over with its last strike.
    if (!this.sp().attack?.repeatFollows) this.sceneAttackOver(attacker, defender, card, strike, reversal);
  }

  /** The whole Attack has resolved: "earlier this Yell" records it, then the Location hears its end. */
  sceneAttackOver(attacker, defender, card, strike, reversal) {
    const target = { fighters: { target: defender.id } };
    // "Earlier this Yell": the attacker's own Attack cards this turn, with their target and whether they were Blocked.
    if (!reversal && attacker.id === this.activePlayer && this.phase === "Yell") (this.sp().yellStrikes[attacker.id] ??= []).push({ cardId: card.instanceId, targetId: defender.id, blocked: strike.damage === 0 });
    this.locationEvent("afterAttack", attacker, { ...strike, role: "attacker", opponent: defender }, target);
    this.noteCombatEnd(attacker, defender, card, strike, reversal);
  }

  /**
   * "May go to their deck top instead of its normal post-combat discard" (a Location heard the Defense played): asked
   * once the strike is over, while the Defense is where that discard put it (the engine discards a played Defense as it
   * is played; one that moved since, or stays in play by its own effect, is not asked about). Only an actual top-deck
   * runs the follow-up (an exit count, if that Location is still current). Unanswered offers end with the Attack.
   */
  offerDefenseTopdecks(defenseCard) {
    const offers = (this.sp().defenseTopdecks ?? []).filter((entry) => entry.defenseId === defenseCard?.instanceId);
    this.sp().defenseTopdecks = [];
    for (const offer of offers) {
      const player = this.players[offer.playerId];
      if (!(player?.discard.includes(defenseCard) || player?.played.includes(defenseCard)) || player.equipment.includes(defenseCard)) continue;
      const location = { instanceId: offer.locationId, catalogId: offer.catalogId };
      const ops = [{ action: "choice", target: "self", options: [
        { label: `Put ${defenseCard.name} on top of your deck`, effects: [{ action: "choice", target: "self", options: { operation: "moveEventCard", event: "defense", destination: "deckTop" } }, ...offer.ops] },
        { label: "Leave it in your discard pile", effects: [] },
      ] }];
      const outcome = runOps(this.runFor(player, location, "passive", this.sceneContext(player, location, "defense", { defenseCard })), ops);
      if (!outcome.done) this.queueProgramChoice(outcome.continuation);
    }
  }

  /**
   * "After a combat fully resolves" (decision 237): once the Attack has resolved and any Reversal it led to has too. A
   * Block that opens a Reversal window holds the event until the window closes unused or the Reversal resolves.
   */
  noteCombatEnd(attacker, defender, card, strike, reversal) {
    if (!reversal) this.sp().combatEnd = { attackerId: attacker.id, defenderId: defender.id, strike: { ...strike, declaredSpeeds: this.sceneAttack(card.instanceId)?.speeds ?? null } };
    if (!this.queuedReversal) this.combatFullyResolved();
  }

  /** A Reversal window closed unused: the combat that opened it is over. */
  closeReversalWindow(player, target) {
    super.closeReversalWindow(player, target);
    this.combatFullyResolved();
  }

  combatFullyResolved() {
    const end = this.sp().combatEnd;
    if (!end) return;
    delete this.sp().combatEnd;
    const [attacker, defender] = [this.players[end.attackerId], this.players[end.defenderId]];
    this.locationEvent("attackResolved", attacker, { ...end.strike, role: "attacker", opponent: defender }, { fighters: { target: defender.id } });
  }

  /** An event of the current scene, named by the Location itself (its catalog ID is shared with a First Printing one). */
  emitSceneEvent(type, fields) {
    this.emit({ type, location: this.currentLocation?.catalogId ?? null, name: this.currentLocation?.name ?? null, ...fields });
  }

  /** "Their fighter has +1 Speed while this Location is current": the scene's Speed for this player's fighter. */
  sceneSpeed(player) { return this._sp?.scene?.speed?.[player.id] ?? 0; }

  sceneContext(player, location, event, context = {}) {
    return { player, opponent: opponentSeat(this, player), sourceCard: location, attackCard: null, ...this.strikeContext(), ...context, locationEvent: event };
  }

  /** Which strike of its Attack is resolving (1 is the first), for effects heard during it; nothing outside a strike. */
  strikeContext() { return this.sp().attack ? { strike: this.sp().attack.strike ?? 1 } : {}; }
  /** The strike of this Attack card resolving now (1 when it is not resolving or makes one strike). */
  strikeOrdinal(card) { return this.sp().attack?.cardId === card?.instanceId ? this.sp().attack.strike ?? 1 : 1; }

  /** "Each player, in turn": conscious active players who are not Bosses, clockwise from the active player. */
  scenePlayers() {
    const count = this.players.length;
    return Array.from({ length: count }, (_, offset) => this.players[(this.activePlayer + offset) % count]).filter((player) => player.hp > 0 && !player.eliminated && !player.isBoss);
  }

  /** The current Location's action, offered during its player's own Yell when using it would do something. */
  locationActions(player) {
    const location = this.currentLocation;
    const program = this.program(location);
    if (!program || this.phase !== "Yell" || player?.id !== this.activePlayer || this.pendingChoice) return [];
    const run = this.runFor(player, location, "passive", this.sceneContext(player, location, "manualSceneAction"));
    return eventActionUsable(run, program) ? [{ type: "use-location", playerId: player.id, cardId: location.instanceId }] : [];
  }

  /** Junk a Fighter's own ability destroyed (the core's "destroy the discarded Junk" choice) is a scene event too; card
   * programs report theirs from the host (destroyJunk). */
  characterEvent(player, type, event = {}) {
    const result = super.characterEvent(player, type, event);
    if (type === "junkDestroyed") this.locationEvent("junkDestroyed", player, { junkCount: 1 });
    return result;
  }

  useLocation(action) {
    const player = this.players[action.playerId ?? this.activePlayer];
    if (!this.locationActions(player).some((legal) => legal.cardId === action.cardId)) return false;
    this.emit({ type: "location-used", player: player.id, location: this.currentLocation.catalogId, name: this.currentLocation.name });
    this.locationEvent("manualSceneAction", player);
    return true;
  }

  /** Whether this run belongs to the Location now in play. */
  isCurrentScene(run) { return Boolean(this.currentLocation) && run.sourceId === this.currentLocation.instanceId; }

  /** "Scene Change" from a Location's own rule: once per scene entry, after the enclosing action is over. */
  requestSceneChange() {
    const scene = this.scene();
    if (scene.exitRequested) return;
    scene.exitRequested = true;
    this.sp().sceneExitPending = true;
    this.emit({ type: "scene-exit-requested", location: this.currentLocation?.catalogId ?? null });
  }

  /** Nothing is left of the current action: no question waits, no Attack is in progress. */
  tableQuiet() { return this.winner === null && !this.pendingChoice && !this.choiceQueue.length && !this.combat && !this.declaredAttack && !this.sp().attack; }

  /** A scene event heard only once the action that caused it is over ("after the cost-paying action", "after the
   * Combo's whole payoff"): it belongs to the Location current when it happened. */
  queueSceneEvent(event, player, context = {}) {
    if (!this.currentLocation || !player) return;
    (this.sp().sceneQueue ??= []).push({ event, playerId: player.id, locationId: this.currentLocation.instanceId, context });
  }

  /** Once the table is quiet, the queued scene events are heard in order (one that asks a question waits for it);
   * an event whose Location has left play is dropped. */
  settleSceneEvents() {
    const queue = this.sp().sceneQueue ?? [];
    while (queue.length && this.tableQuiet()) {
      const { event, playerId, locationId, context, ops } = queue.shift();
      if (this.currentLocation?.instanceId !== locationId) continue;
      if (!ops) { this.locationEvent(event, this.players[playerId], context); continue; }
      // A Location's follow-up that waited for the enclosing action ("after the Attack and the Combo resolve").
      const player = this.players[playerId], location = this.currentLocation;
      const outcome = runOps(this.runFor(player, location, "passive", this.sceneContext(player, location, event, context)), ops);
      if (!outcome.done) this.queueProgramChoice(outcome.continuation);
    }
  }

  /** The requested Scene Change happens once nothing is left of the action that caused it (choices, an Attack). */
  settleSceneExit() {
    if (!this.sp().sceneExitPending || this.winner !== null || this.pendingChoice || this.choiceQueue.length || this.combat || this.declaredAttack || this.sp().attack) return;
    this.sp().sceneExitPending = false;
    if (!this.revealLocation()) this.emit({ type: "scene-kept", location: this.currentLocation?.catalogId ?? null, reason: "no other Location" });
  }

  // ---------- Learned Combos ----------
  // Combo policy (each card's comboMode): one personal slot, retained after use; activated in its player's own Yell
  // between completely resolved actions, once per controller cycle (reset at that player's Initiate); every target,
  // Attack and mandatory payment is checked before anything is spent. An Attack a Combo plays is an actual card play
  // through the normal pipeline, its riders change that Attack only, and its attacker gains no Focus from it.

  /** How Combos are learned and paid for; none at a table that keeps Combo learning off (set up before it existed), and
   * the earlier rules a table set up under them keeps (table option learnedCombos names them). */
  get comboRules() {
    const table = this.tableOptions?.learnedCombos;
    if (table === "off") return null;
    const combos = this.data.secondPrinting.combos;
    return (table ? combos?.earlierTables?.[table] : combos?.rules) ?? null;
  }

  /** The Combos a player knows, oldest first. */
  knownCombos(player) { return this.sp().known?.[player?.id] ?? []; }

  /** A known or offered Learned Combo by instance (the mat shows offers as cards). */
  comboCard(instanceId) {
    return this.combosInPlay().find((card) => card.instanceId === instanceId) ?? null;
  }

  /**
   * What a Learned Combo needs from its player's own cards before it can be used, read from its activation program
   * (printed data only, never a card's ID): `[{ accepts(card), count }]`, one per Attack it plays from hand, card it
   * selects from its player's own piles, Equipment it spends or readies, Equipment count it asks for, or card type it
   * discards. A computer reads these to learn the Combos it can actually use (engine/bots/difficulty.mjs).
   */
  comboNeeds(combo) {
    const needs = [];
    for (const op of (this.program(combo) ?? []).filter((entry) => entry.trigger === "activate")) {
      const options = op.options ?? {};
      if (options.operation === "playPhysicalAttack" && options.mode !== "replay") {
        needs.push({ accepts: (card) => attackPower(card) > 0 && attackFilterAccepts(card, options.filter ?? {}, printedAttackZones(card), printedStrikeFacts(this.program(card) ?? [])), count: 1 });
      } else if (options.operation === "select" && options.owner === "self" && options.filter?.actualType) {
        const { actualType, actualTag, numericPrintedPower } = options.filter;
        needs.push({ accepts: (card) => cardSelectAccepts(card, { actualType, actualTag, numericPrintedPower }, { actualType: actualCardType(card) }), count: options.min ?? 1 });
      } else if (EQUIPMENT_NEEDS.has(options.operation)) {
        needs.push({ accepts: (card) => isEquipmentOf(card, options.type), count: op.amount ?? 1 });
      } else if (op.action === "discard" && options.type) {
        needs.push({ accepts: (card) => actualCardType(card) === options.type, count: op.amount ?? 1 });
      }
      for (const condition of op.conditions ?? []) {
        if (condition.kind === "equipmentCount" && (condition.target ?? "self") === "self" && [">=", ">"].includes(condition.operator)) needs.push({ accepts: (card) => isEquipmentOf(card), count: condition.value + (condition.operator === ">" ? 1 : 0) });
      }
    }
    return needs;
  }

  /**
   * How well a Learned Combo suits a player's own cards, 0-1: for each of its needs, the cards the player owns (every
   * pile) that meet it, against twice the number it asks for (a need met that often is usually met in hand); the
   * needs multiply. 1 for a Combo that needs nothing of its player's cards.
   */
  comboDeckFit(player, combo) {
    if (!combo) return 0;
    const owned = PROGRAM_CARD_ZONES.flatMap((zone) => player?.[zone] ?? []);
    return this.comboNeeds(combo).reduce((fit, need) => fit * Math.min(1, owned.filter(need.accepts).length / (need.count * 2)), 1);
  }

  /** Every Learned Combo instance out of the supply: known, offered on a sheet, or standing as an offer. */
  combosInPlay() {
    const standing = Object.values(this.sp().standing ?? {}).map((offer) => offer.card);
    return [...Object.values(this.sp().known ?? {}).flat(), ...Object.values(this.sp().offers ?? {}).flat(), ...standing];
  }

  /** Teach a player a Learned Combo; when they already know the most they may, the oldest is forgotten. */
  slotLearnedCombo(playerId, card) {
    const player = this.players[playerId];
    if (!player || card?.subtype !== LEARNED_COMBO || !this.program(card)) return null;
    const known = this.knownCombos(player);
    const max = this.comboRules?.known.max ?? 1;
    return this.teachCombo(player, this.cardInstance(card), { replace: known.length >= max ? known[0] : null, source: "slot" });
  }

  /** The Combo is known from now on (replacing `replace`, which returns to the supply). Learning is free. */
  teachCombo(player, instance, { replace = null, source }) {
    const known = this.knownCombos(player).filter((card) => card !== replace);
    (this.sp().known ??= {})[player.id] = [...known, instance];
    if (replace) this.emit({ type: "combo-forgotten", player: player.id, combo: replace.catalogId, name: replace.name });
    this.emit({ type: "combo-learned", player: player.id, combo: instance.catalogId, name: instance.name, cost: 0, learned: known.length + 1, source });
    this.emit({ type: "combo-slotted", player: player.id, combo: instance.catalogId, name: instance.name });
    return instance;
  }

  /** The supply: Learned Combos that run and nobody knows or is being offered (one instance per catalog entry). */
  comboSupply() {
    const taken = new Set(this.combosInPlay().map((card) => card.catalogId));
    return this.data.cards.filter((card) => card.subtype === LEARNED_COMBO && this.program(card) && !taken.has(card.catalogId));
  }

  // ---------- Momentum ----------

  momentum(player) { return this.sp().momentum?.[player?.id] ?? 0; }

  /** Fill (or, with a negative amount, spend) a player's meter, within its cap. Returns the change. */
  gainMomentum(player, amount, reason = "effect") {
    const before = this.momentum(player);
    const after = addMomentum(this.comboRules, before, amount);
    if (after === before) return 0;
    (this.sp().momentum ??= {})[player.id] = after;
    this.emit({ type: "momentum", player: player.id, amount: after - before, total: after, reason });
    return after - before;
  }

  /** A resolved Attack fills its attacker's meter on a Hit and its defender's on a Block (never a Combo's Attack). */
  strikeMomentum(attacker, defender, damage, comboRoot, comboDefense = false) {
    const gains = strikeMomentum(this.comboRules, { damage, comboRoot });
    if (gains.attacker) this.gainMomentum(attacker, gains.attacker, "hit");
    if (gains.defender && !comboDefense && !defender.eliminated) this.gainMomentum(defender, gains.defender, "block");
  }

  // ---------- Using a Combo ----------

  /** Each known Combo's activation, offered in its player's own Yell when the meter pays its printed Momentum and its
   * whole program could resolve now; one Combo per controller cycle. */
  comboActions(player) {
    const windowKind = OWN_TURN_WINDOWS[this.phase];
    if (!windowKind || player.id !== this.activePlayer || this.pendingChoice) return [];
    return this.usableCombos(player, windowKind, { attackCard: null }).map((combo) => ({ type: "activate-combo", playerId: player.id, cardId: combo.instanceId }));
  }

  /** The known Combos of this window a player may use now: the controller cycle unused, the meter paying the printed
   * Momentum, and the whole program able to finish (`ctx`: the moment it would run in). */
  usableCombos(player, windowKind, ctx, bindings = {}) {
    if (this.sp().comboCycleUsed?.[player.id]) return [];
    return this.knownCombos(player).filter((combo) => (combo.comboWindow?.kind ?? "ownYell") === windowKind && this.momentum(player) >= comboMomentumCost(combo)
      && comboActivationReady({ ...this.runFor(player, combo, "activate", ctx), bindings: clone(bindings) }, this.program(combo)));
  }

  activateLearnedCombo(action) {
    const player = this.players[action.playerId ?? this.activePlayer];
    if (!this.comboActions(player).some((legal) => legal.cardId === action.cardId)) return false;
    this.useCombo(player, this.knownCombos(player).find((card) => card.instanceId === action.cardId), { attackCard: null });
    return true;
  }

  /** Pay a Combo's Momentum and the controller cycle, then run its whole program in this moment (`ctx`, `bindings`). */
  useCombo(player, combo, ctx, bindings = {}) {
    (this.sp().comboCycleUsed ??= {})[player.id] = true;
    this.gainMomentum(player, -comboMomentumCost(combo), "combo");
    this.emit({ type: "combo-activated", player: player.id, combo: combo.catalogId, name: combo.name });
    // Using a Learned Combo is triggering one (the Red Belt exam: "Trigger one learned Combo").
    player.comboTriggeredThisGame = true;
    this.checkBeltExam(player);
    const outcome = runTrigger({ ...this.runFor(player, combo, "activate", ctx), bindings: clone(bindings) }, this.program(combo), "activate");
    if (!outcome.done) this.queueProgramChoice(outcome.continuation);
    // "After completing a Learned Combo": heard once its whole payoff (its choices, the Attack it played) is over.
    this.queueSceneEvent("comboComplete", player, { eventCard: combo });
  }

  // ---------- Combos used right after a Block ----------

  /** The Block that opens the Reversal window also opens a Combo's "after your played Defense Blocks" window: the
   * Defense that Blocked is remembered with it. */
  afterDefenseBlocked(defender, attacker, details) {
    // A Block by a strike another strike of the same Attack follows: its window waits for the whole Attack.
    const attack = this.sp().attack;
    if (attack?.repeatFollows) { this.sp().heldBlock = { cardId: attack.cardId, defenderId: defender.id, attackerId: attacker.id, details, defenseCardId: attack.defenseCard?.instanceId ?? null }; return; }
    super.afterDefenseBlocked(defender, attacker, details);
    if (this.queuedReversal) this.queuedReversal.defenseCardId = this.sp().attack?.defenseCard?.instanceId ?? null;
  }

  /** Right after a played Defense Blocks, before after-Block Reactions and the Reversal window: the Combos that answer
   * the Block are offered (once), then the window carries on. */
  openQueuedReversal() {
    const queued = this.queuedReversal;
    if (queued && !this.pendingChoice && this.winner === null && !queued.blockCombosOffered) {
      queued.blockCombosOffered = true;
      if (this.offerBlockCombos(queued)) return true;
    }
    const opened = super.openQueuedReversal();
    if (opened && queued && this.pendingChoice?.kind === "reversal") this.offerReversalCombos(queued);
    return opened;
  }

  /** The moment an after-Block Combo runs in: the Defense that Blocked, against that attacker (its "opponent"). */
  blockComboMoment(queued) {
    const defender = this.players[queued.playerId], attacker = this.players[queued.attackerId];
    const defenseCard = queued.defenseCardId ? this.findInstance(defender, queued.defenseCardId) : null;
    return { defender, attacker, defenseCard, ctx: { attackCard: null, defenseCard, opponent: attacker, zone: queued.zone }, bindings: { fighters: { target: attacker.id } } };
  }

  offerBlockCombos(queued) {
    const { defender, attacker, defenseCard, ctx, bindings } = this.blockComboMoment(queued);
    if (!defenseCard || defender.eliminated || attacker.eliminated) return false;
    const combos = this.usableCombos(defender, "afterBlock", ctx, bindings).filter((combo) => !combo.comboWindow.defenseTag || defenseCard.tags?.includes(combo.comboWindow.defenseTag));
    if (!combos.length) return false;
    return this.offerChoice({ kind: "combo-window", playerId: defender.id, attackerId: attacker.id, queued: { ...queued }, prompt: `Your ${defenseCard.name} Blocked. Use a Combo now?`,
      options: [...combos.map((combo) => ({ id: combo.instanceId, cardId: combo.instanceId, label: `Use ${combo.name} · ${comboMomentumCost(combo)} Momentum` })), { id: "pass", label: "Not now" }] });
  }

  /** The Reversal window also offers each Combo that makes this Reversal (its window, the Block's zone where printed,
   * and the Defense's tag where its Attack names one): "Reversal with <Combo>". */
  offerReversalCombos(queued) {
    const { defender, attacker, defenseCard, ctx } = this.blockComboMoment(queued);
    if (!defenseCard) return;
    const bindings = { fighters: { target: attacker.id, recordedAttacker: attacker.id } };
    const combos = this.usableCombos(defender, "reversal", ctx, bindings).filter((combo) => !combo.comboWindow.blockZone || combo.comboWindow.blockZone === queued.zone);
    if (!combos.length) return;
    const pending = this.pendingChoice;
    pending.comboMoment = { ...queued };
    pending.options = [...pending.options, ...combos.map((combo) => ({ id: `${REVERSAL_COMBO}${combo.instanceId}`, cardId: combo.instanceId, label: `Reversal with ${combo.name} · ${comboMomentumCost(combo)} Momentum` }))];
  }

  /** "Reversal with <Combo>": the Combo is used now, and its own Attack is the Reversal. */
  resolveReversalComboChoice(pending, selected) {
    const { defender, ctx, attacker } = this.blockComboMoment(pending.comboMoment);
    const combo = this.knownCombos(defender).find((card) => `${REVERSAL_COMBO}${card.instanceId}` === selected);
    if (!combo) return false;
    this.pendingChoice = null;
    this.emit({ type: "reversal-combo", player: defender.id, attacker: attacker.id, combo: combo.catalogId });
    this.useCombo(defender, combo, ctx, { fighters: { target: attacker.id, recordedAttacker: attacker.id } });
    return true;
  }

  resolveBlockComboChoice(pending, selected) {
    if (selected === "pass") return true;
    const { defender, ctx, bindings } = this.blockComboMoment(pending.queued);
    const combo = this.knownCombos(defender).find((card) => card.instanceId === selected);
    if (!combo) return true;
    this.useCombo(defender, combo, ctx, bindings);
    return true;
  }

  // ---------- Learning a Combo: the Belt draft and Breakthrough ----------

  /** Each Belt promotion shows one draft sheet: Combos from the supply, plus a Breakthrough offer still standing. */
  promote(player) {
    const promoted = super.promote(player);
    if (promoted) (this.sp().promoted ??= {})[player.id] = this.turnKey();
    if (promoted && this.comboRules?.draft && this.winner === null) this.offerPromotionDraft(player);
    return promoted;
  }

  turnKey() { return `${this.round}:${this.turns}`; }
  promotedThisTurn(player) { return this.sp().promoted?.[player.id] === this.turnKey(); }

  offerPromotionDraft(player) {
    const drafted = draftOffers(this.comboSupplyFor(player), this.comboRules.draft.offers, this.rng);
    const standing = this.takeStandingOffer(player);
    this.offerComboDraft(player, [...standing, ...drafted], "promotion", standing.map((card) => card.catalogId));
  }

  /** The Combos a player may still be offered: the supply, less those already offered to them this match unless the
   * rules repeat offers. */
  comboSupplyFor(player) {
    if (this.comboRules?.repeatOffers !== false) return this.comboSupply();
    const offered = new Set(this.sp().offered?.[player.id] ?? []);
    return this.comboSupply().filter((card) => !offered.has(card.catalogId));
  }

  recordOffered(player, cards) {
    const offered = (this.sp().offered ??= {});
    offered[player.id] = [...new Set([...(offered[player.id] ?? []), ...cards.map((card) => card.catalogId)])];
  }

  /** "Learn one of these" (a draft) or "learn this one" (a prompted Breakthrough). Declining is offered when the
   * player already knows the most Combos they may, and always for a Breakthrough. With the "same-sheet" rule a full
   * player picks what to learn and what to forget on this one sheet (each option names both). `carried`: the Combos on
   * the sheet that were already standing as an offer (named in the event, so they are not counted as offered twice). */
  offerComboDraft(player, offers, source, carried = []) {
    if (!offers.length) return false;
    const instances = offers.map((card) => this.cardInstance(card));
    (this.sp().offers ??= {})[player.id] = instances;
    this.recordOffered(player, instances);
    const full = this.knownCombos(player).length >= this.comboRules.known.max;
    const forgetHere = full && this.comboRules.draft?.forget === "same-sheet";
    const decline = full || source === "breakthrough" ? [{ id: "keep", label: full ? "Keep my Combos" : "Not now" }] : [];
    this.emit({ type: source === "breakthrough" ? "combo-breakthrough" : "combo-draft", player: player.id, offers: instances.map((card) => card.catalogId), ...(carried.length ? { carried } : {}) });
    const prompt = source === "breakthrough"
      ? `Breakthrough! You performed the pattern of ${instances[0].name}. Learn it free?`
      : `Promotion: learn one Combo free${full ? ` (you know the most you may: ${forgetHere ? "choose the one it replaces" : "learning one replaces one you know"})` : ""}.`;
    return this.offerChoice({ kind: "combo-draft", playerId: player.id, source, prompt, ...(forgetHere ? { forget: true } : {}), options: [...this.learnOptions(player, instances, forgetHere), ...decline] });
  }

  learnOptions(player, instances, forgetHere) {
    if (!forgetHere) return instances.map((card) => ({ id: card.instanceId, cardId: card.instanceId, label: `Learn ${card.name}` }));
    return instances.flatMap((card) => this.knownCombos(player).map((old) => ({ id: `${card.instanceId}|forget:${old.instanceId}`, cardId: card.instanceId, forgetId: old.instanceId, label: `Learn ${card.name}, forget ${old.name}` })));
  }

  resolveComboChoice(pending, selected) {
    const player = this.players[pending.playerId];
    const offers = this.sp().offers?.[player.id] ?? [];
    if (pending.kind === "combo-draft") {
      const option = pending.options.find((entry) => entry.id === selected);
      const chosen = offers.find((card) => card.instanceId === option?.cardId);
      if (!chosen) { delete this.sp().offers[player.id]; this.emit({ type: "combo-declined", player: player.id, combos: offers.map((card) => card.catalogId) }); return true; }
      const replace = option.forgetId ? this.knownCombos(player).find((card) => card.instanceId === option.forgetId) ?? null : null;
      if (replace || this.knownCombos(player).length < this.comboRules.known.max) { delete this.sp().offers[player.id]; this.teachCombo(player, chosen, { replace, source: pending.source }); return true; }
      this.sp().offers[player.id] = [chosen];
      this.pendingChoice = { kind: "combo-forget", playerId: player.id, source: pending.source, prompt: `Learn ${chosen.name}: which Combo do you forget?`,
        options: [...this.knownCombos(player).map((card) => ({ id: card.instanceId, cardId: card.instanceId, label: `Forget ${card.name}` })), { id: "keep", label: "Keep my Combos" }] };
      return true;
    }
    const [chosen] = offers;
    delete this.sp().offers[player.id];
    const forgotten = this.knownCombos(player).find((card) => card.instanceId === selected);
    if (!chosen || !forgotten) { this.emit({ type: "combo-declined", player: player.id, combos: chosen ? [chosen.catalogId] : [] }); return true; }
    this.teachCombo(player, chosen, { replace: forgotten, source: pending.source });
    return true;
  }

  /** A computer's answer, deterministic: learn the first offer (the draft is already shuffled by the seeded RNG) and,
   * when full, forget the Combo known longest. */
  defaultComboChoice(pending) {
    return pending.options.find((option) => option.id !== "keep")?.id ?? pending.options[0].id;
  }

  breakthroughState() {
    const state = this.sp().breakthrough ??= { seen: {}, queue: [], turn: {} };
    state.match ??= {};
    return state;
  }

  /** Combos are not triggered by patterns in the Second Printing (their requirements are empty), but performing the
   * pattern of a Combo nobody knows is a Breakthrough: it is noted now and offered once the action is over. */
  activateCombos(player, trigger, currentCard, zone, event = {}) {
    const activated = super.activateCombos(player, trigger, currentCard, zone, event);
    this.noteBreakthroughs(player, currentCard, zone, event);
    return activated;
  }

  noteBreakthroughs(player, currentCard, zone, event) {
    const patterns = this.data.secondPrinting.combos?.patterns ?? {};
    if (!this.comboRules?.breakthrough || !player || player.eliminated || this.friendlyStrikeInvolves(player)) return;
    // An Attack a Combo played performs no pattern of its own (Combo policy: it counts for nothing beyond itself).
    if (currentCard && this.sp().comboAttacks?.[currentCard.instanceId]) return;
    if (!this.breakthroughOpen(player)) return;
    const state = this.breakthroughState();
    const seen = new Set([...(state.seen[player.id] ?? []), ...state.queue.filter((entry) => entry.player === player.id).map((entry) => entry.combo)]);
    const candidates = this.comboSupplyFor(player).filter((card) => patterns[card.catalogId] && !seen.has(card.catalogId));
    if (!candidates.length) return;
    const context = comboContext(this.data, player, currentCard, zone, event);
    for (const card of candidates) {
      if (evaluateRequirements(patterns[card.catalogId].requirements, context).eligible && this.breakthroughRolls(player)) state.queue.push({ player: player.id, combo: card.catalogId });
    }
  }

  /** Whether a Breakthrough may still reach this player now: within the per-turn and per-match caps, and (quiet
   * offers) never while one stands, a draft is open or queued for them, or in the turn they were promoted. */
  breakthroughOpen(player) {
    const rules = this.comboRules.breakthrough;
    const state = this.breakthroughState();
    if (rules.offersPerTurn !== null && (state.turn[player.id] ?? 0) >= rules.offersPerTurn) return false;
    if (rules.perMatch !== null && (state.match[player.id] ?? 0) >= rules.perMatch) return false;
    if (rules.offer !== "quiet") return true;
    return !this.standingOffer(player) && !this.learningChoiceOpenFor(player) && !this.promotedThisTurn(player);
  }

  learningChoiceOpenFor(player) {
    const isLearningChoice = (choice) => choice && typeof choice === "object" && LEARNING_CHOICES.has(choice.kind) && choice.playerId === player.id;
    return isLearningChoice(this.pendingChoice) || this.choiceQueue.some(isLearningChoice);
  }

  /** The rules' chance, rolled once per player per turn from the match seed (no dice move): every pattern performed in
   * that turn shares the roll, and the same match always discovers the same. */
  breakthroughRolls(player) {
    const { chance } = this.comboRules.breakthrough;
    return chance >= 1 || seededRoll(this.seed, `breakthrough:${player.id}:${this.turnKey()}`) < chance;
  }

  /** Once the action is over, the first noted Breakthrough still open is offered: as a prompt, or as a quiet standing
   * offer the player answers when they like. */
  settleBreakthroughs() {
    const state = this.breakthroughState();
    if (!state.queue.length || this.winner !== null || this.pendingChoice || this.choiceQueue.length || this.combat || this.declaredAttack || this.sp().attack) return;
    while (state.queue.length) {
      const { player: id, combo } = state.queue.shift();
      const player = this.players[id];
      if (!player || player.eliminated || !this.breakthroughOpen(player)) continue;
      const card = this.comboSupplyFor(player).find((entry) => entry.catalogId === combo);
      if (!card) continue;
      (state.seen[id] ??= []).push(combo);
      state.turn[id] = (state.turn[id] ?? 0) + 1;
      state.match[id] = (state.match[id] ?? 0) + 1;
      if (this.comboRules.breakthrough.offer === "quiet") this.standComboOffer(player, card);
      else this.offerComboDraft(player, [card], "breakthrough");
      return;
    }
  }

  // ---------- A standing (quiet) Combo offer ----------

  standingOffer(player) { return this.sp().standing?.[player?.id] ?? null; }

  /** The offer waits beside the mat (a chip the player opens) for the rules' standsForTurns of its player's turns. */
  standComboOffer(player, card) {
    const instance = this.cardInstance(card);
    (this.sp().standing ??= {})[player.id] = { card: instance, turnsLeft: this.comboRules.breakthrough.standsForTurns };
    this.recordOffered(player, [instance]);
    this.emit({ type: "combo-breakthrough", player: player.id, offers: [instance.catalogId], standing: true });
  }

  takeStandingOffer(player) {
    const standing = this.standingOffer(player);
    if (!standing) return [];
    delete this.sp().standing[player.id];
    return [standing.card];
  }

  /** At its player's Initiate an unanswered offer loses a turn; when none is left it lapses (ignored: never again). */
  ageStandingOffer(player) {
    const standing = this.standingOffer(player);
    if (!standing) return;
    standing.turnsLeft -= 1;
    if (standing.turnsLeft > 0) return;
    this.takeStandingOffer(player);
    this.emit({ type: "combo-offer-lapsed", player: player.id, combo: standing.card.catalogId });
  }

  /** Learn the standing offer (naming the Combo it replaces when the player knows the most they may) or decline it,
   * in the player's own Initiate, Yell or Ascend between actions. */
  comboOfferActions(player) {
    const standing = this.standingOffer(player);
    if (!standing || player.id !== this.activePlayer || this.pendingChoice || !OFFER_ANSWER_PHASES.has(this.phase)) return [];
    const offer = { type: "answer-combo-offer", playerId: player.id, cardId: standing.card.instanceId };
    const known = this.knownCombos(player);
    const learn = known.length < this.comboRules.known.max ? [offer] : known.map((old) => ({ ...offer, forgetId: old.instanceId }));
    return [...learn, { ...offer, decline: true }];
  }

  answerComboOffer(action) {
    const player = this.players[action.playerId ?? this.activePlayer];
    const same = (legal) => legal.cardId === action.cardId && (legal.forgetId ?? null) === (action.forgetId ?? null) && Boolean(legal.decline) === Boolean(action.decline);
    if (!player || !this.comboOfferActions(player).some(same)) return false;
    const [card] = this.takeStandingOffer(player);
    if (action.decline) { this.emit({ type: "combo-declined", player: player.id, combos: [card.catalogId] }); return true; }
    const replace = action.forgetId ? this.knownCombos(player).find((known) => known.instanceId === action.forgetId) : null;
    this.teachCombo(player, card, { replace, source: "breakthrough" });
    return true;
  }

  /** A computer learns a standing offer at once (forgetting the Combo known longest when full). */
  defaultAction(legal) {
    return legal.find((action) => action.type === "answer-combo-offer" && !action.decline) ?? super.defaultAction(legal);
  }

  /** Attacks in hand a Combo may play against this fighter: legal now, accepted by its filter (tags, declared zone). */
  comboAttackCandidates(playerId, filter, targetId, { ignoreStapled = false, anyZone = false, reversal = false, excluding = [] } = {}) {
    const player = this.players[playerId], defender = this.players[targetId];
    if (!defender) return [];
    // A Reversal: the Attacks that could make this player's normal Reversal against that attacker now.
    const legal = reversal ? new Set(this.reversalCandidates(player, defender)) : null;
    if (!reversal && (!this.isLegalTarget(player, defender) || this.hasStatus(player, "restrictAttack") || this.restricted(player.id, "playAttack"))) return [];
    return player.hand.filter((card) => {
      if (legal && !legal.has(card)) return false;
      if (attackPower(card) <= 0 || excluding.includes(card.instanceId) || this.sp().reserved?.includes(card.instanceId) || !this.canPlayCard(player, card)) return false;
      const zones = this.comboAttackZones(player, card, defender, anyZone);
      // A Combo's Attack declared in a printed zone meets a staple only there (or pulls it with another card).
      const declared = filter.legalDeclaredZone ? [filter.legalDeclaredZone] : zones;
      return (ignoreStapled || this.stapleAllows(player.id, card.instanceId, declared, excluding)) && attackFilterAccepts(card, filter, zones, printedStrikeFacts(this.program(card) ?? []));
    });
  }

  /** The zones a Combo's Attack may be declared in: its own, or every zone when the Combo lets it "use any legal zone"
   * (so a Stapled zone it could not reach alone is reachable, as it will be once the Attack is played). */
  comboAttackZones(player, card, defender, anyZone) {
    const zones = this.attackZoneOptions(player, card, { defender }).map((option) => option.zone);
    return anyZone ? [...new Set([...zones, ...ZONES])] : zones;
  }

  /** The chosen Attack is played now, as an actual card play, with the Combo's riders registered on it. */
  playComboAttack(run, cardId, { targetId, zone, riders, bindings, reversal = false }) {
    const player = this.players[run.actorId];
    const card = player.hand.find((entry) => entry.instanceId === cardId);
    if (!card) return false;
    this.armComboAttack(run, card, { riders, bindings, ...(reversal ? { reversal: true } : {}) });
    this.emit({ type: "combo-attack", player: player.id, combo: run.catalogId, card: card.catalogId, target: targetId, ...(reversal ? { reversal: true } : {}) });
    // The Combo's Reversal is this player's normal Reversal: it spends the once-a-round allowance.
    if (reversal) player.reversalUsedThisRound = true;
    const begun = this.beginAttack(player.id, card, { targetId, ...(zone ? { zone } : {}), ...(reversal ? { reversal: true } : {}) });
    if (!begun) delete this.sp().comboAttacks[cardId];
    return begun;
  }

  /** The Combo's riders on the Attack it plays, registered by instance; those that act as the Attack is put forward
   * ("your Weapons add no ATK bonus to any of its strikes") take effect now, before its strike is counted. */
  armComboAttack(run, card, { riders, bindings, ...flags }) {
    const player = this.players[run.actorId];
    const repeat = riders.map(boundedRepeat).find(Boolean);
    (this.sp().comboAttacks ??= {})[card.instanceId] = { player: player.id, sourceId: run.sourceId, catalogId: run.catalogId, riders: clone(riders), bindings: clone(bindings), anyZone: grantsAnyZone(riders), ...(repeat ? { repeat: { strikes: repeat.strikes } } : {}), ...flags };
    if (!riders.some((rider) => rider.trigger === "activate")) return;
    const ctx = { player, opponent: opponentSeat(this, player), sourceCard: this.comboCard(run.sourceId), attackCard: card, role: "attacker" };
    runTrigger({ host: this.host(), actorId: player.id, sourceId: run.sourceId, catalogId: run.catalogId, ctx, actionKey: this.sp().action, bindings: clone(bindings) }, riders, "activate");
  }

  /** A Combo's riders answer the moments of the Attack it played or the Defense it committed (that card only), adding to
   * what the card did. */
  applyComboRiders(player, card, trigger, context, result) {
    const attack = card ? this.sp().comboAttacks?.[card.instanceId] : null;
    const entry = attack ?? (card ? this.sp().comboDefenses?.[card.instanceId] : null);
    if (!entry || entry.player !== player.id || !(attack ? RIDER_TRIGGERS : DEFENSE_RIDER_TRIGGERS).has(trigger) || !result) return;
    const side = attack ? { attackCard: card, role: "attacker" } : { defenseCard: card, role: "defender" };
    const ctx = { player, opponent: context.opponent ?? opponentSeat(this, player), ...this.strikeContext(), ...context, sourceCard: this.comboCard(entry.sourceId), ...side, ...(trigger === "afterResolve" ? { selectedActionFinished: true } : {}) };
    const keys = ["attackPowerModifier", "piercing", "guardModifier"];
    const before = Object.fromEntries(keys.map((key) => [key, ctx[key] ?? 0]));
    const outcome = runTrigger({ host: this.host(), actorId: player.id, sourceId: entry.sourceId, catalogId: entry.catalogId, ctx, actionKey: this.sp().action, bindings: clone(entry.bindings) }, entry.riders, trigger);
    if (!outcome.done) this.queueProgramChoice(outcome.continuation);
    for (const key of keys) { const added = (ctx[key] ?? 0) - before[key]; if (added) result[key] = (result[key] ?? 0) + added; }
    // "The Attack gains Flow": what the strike reads as its Flow (a Reversal never draws from it, decision 243).
    if (ctx.flow) result.flow = true;
  }

  // ---------- Replays: an Attack played earlier this Yell, again ----------

  /** Where an Attack card was declared this turn (its latest declaration): "the same fighter" (the fighter it targeted
   * when declared, recordedOriginalTarget) and "its original zone" for a replay. */
  recordDeclaration(attacker, defender, card, zone, reversal) {
    if (reversal || attacker.id !== this.activePlayer || this.phase !== "Yell") return;
    (this.sp().declarations ??= {})[card.instanceId] = { player: attacker.id, targetId: defender.id, fighter: defender.activeIndex ?? 0, zone };
    // In order, for "their preceding Attack against that same fighter this Yell" (a declaration asked again after an
    // answer, the same card at the same fighter and zone, is still one).
    const order = this.sp().declarationOrder ??= [];
    const entry = { cardId: card.instanceId, player: attacker.id, targetId: defender.id, fighter: defender.activeIndex ?? 0, zone };
    const last = order.at(-1);
    if (!last || ["cardId", "player", "targetId", "fighter", "zone"].some((field) => last[field] !== entry[field])) order.push(entry);
  }

  /** The zone of this player's Attack declared before this one against the same fighter this Yell, or null. */
  previousDeclaredZone(attacker, defender, card) {
    const order = (this.sp().declarationOrder ?? []).filter((entry) => entry.player === attacker.id && entry.targetId === defender.id && entry.fighter === (defender.activeIndex ?? 0));
    const current = order.at(-1)?.cardId === card.instanceId ? order.slice(0, -1) : order;
    return current.at(-1)?.zone ?? null;
  }

  /** The zones a replay of this card from the play area may be declared in now: its recorded zone, or (where printed)
   * any other legal zone; none when that fighter is gone (a replacement fighter is never the same fighter), the card
   * left the play area, or it cannot legally be played (a staple it cannot meet or pull included). */
  replayZones(playerId, cardId, options) {
    const player = this.players[playerId];
    const card = player?.played.find((entry) => entry.instanceId === cardId);
    const record = this.sp().declarations?.[cardId];
    if (!card || player.equipment.includes(card) || !record || record.player !== playerId) return [];
    const target = this.players[record.targetId];
    if (!target || target.eliminated || target.hp <= 0 || (target.activeIndex ?? 0) !== record.fighter || !this.isLegalTarget(player, target)) return [];
    if (attackPower(card) <= 0 || this.hasStatus(player, "restrictAttack") || this.restricted(playerId, "playAttack") || !this.canPlayCard(player, card)) return [];
    const own = this.attackZoneOptions(player, card, { defender: target }).map((option) => option.zone);
    const zones = options.zone === "recordedOriginalZone" ? own.filter((zone) => zone === record.zone) : (grantsAnyZone(options.program) ? ZONES : own).filter((zone) => zone !== record.zone);
    const staple = stapledZone(this.sp().ledger, playerId);
    return !staple || zones.includes(staple) || player.hand.length > 0 ? zones : [];
  }

  /** The same card again, from the play area, as an actual card play through the normal pipeline, with the Combo's riders. */
  replayComboAttack(run, cardId, { options, riders, bindings }) {
    const player = this.players[run.actorId];
    const card = player.played.find((entry) => entry.instanceId === cardId);
    if (!card || !this.replayZones(player.id, cardId, options).length) return false;
    const record = this.sp().declarations[cardId];
    const fixedZone = options.zone === "recordedOriginalZone";
    player.played.splice(player.played.indexOf(card), 1);
    player.hand.push(card);
    this.armComboAttack(run, card, { riders, bindings, replay: true, ...(fixedZone ? {} : { excludeZone: record.zone }) });
    this.emit({ type: "combo-replay", player: player.id, combo: run.catalogId, card: card.catalogId, target: record.targetId, zone: fixedZone ? record.zone : null });
    const begun = this.beginAttack(player.id, card, { targetId: record.targetId, ...(fixedZone ? { zone: record.zone } : {}) });
    if (!begun) {
      delete this.sp().comboAttacks[cardId];
      if (player.hand.includes(card)) { player.hand.splice(player.hand.indexOf(card), 1); player.played.push(card); }
    }
    return begun;
  }

  // ---------- Equipment a Combo names on another fighter ----------

  /** A fighter's equipped cards a Combo may name: of the printed type ("Armor protecting Mid": covering that zone). A
   * Boss has no inventory to name (decision 241). */
  opposingEquipment(ownerId, filter) {
    const owner = this.players[ownerId];
    if (!owner || owner.isBoss) return [];
    return owner.equipment.filter((card) => actualCardType(card) === filter.actualType && (filter.protectsZone === undefined || this.armorZones(card).includes(filter.protectsZone)));
  }

  /** Those named cards, if still equipped, back to their owner's hand (condition kept) or to their owner's discard pile. */
  returnOpposingEquipment(ownerId, ids) {
    const owner = this.players[ownerId];
    for (const card of (owner?.equipment ?? []).filter((entry) => ids.includes(entry.instanceId))) this.returnEquipmentToHand(owner, card);
  }
  discardOpposingEquipment(ownerId, ids) {
    const owner = this.players[ownerId];
    for (const card of (owner?.equipment ?? []).filter((entry) => ids.includes(entry.instanceId))) {
      owner.equipment = owner.equipment.filter((entry) => entry !== card);
      this.discardCard(owner, card);
      this.emit({ type: "equipment-discarded", player: owner.id, card: card.catalogId });
    }
  }

  // ---------- A Defense a Combo commits ----------

  /** A strike's Defense choice also offers each known Combo that commits that Defense: "Defend with <Combo>". */
  defenseChoiceFor(window) {
    const choice = super.defenseChoiceFor(window);
    if (!choice || window.playerId === undefined) return choice;
    const defender = this.players[window.playerId];
    const combos = this.usableCombos(defender, "defenseCommit", this.defenseComboContext(window), { fighters: { target: window.attackerId, recordedAttacker: window.attackerId } });
    if (!combos.length) return choice;
    return { ...choice, options: [...choice.options, ...combos.map((combo) => ({ id: `${DEFENSE_COMBO}${combo.instanceId}`, cardId: combo.instanceId, label: `Defend with ${combo.name} · ${comboMomentumCost(combo)} Momentum` }))] };
  }

  /** The moment a Defense-window Combo runs in: the incoming strike, its attacker the "opponent". */
  defenseComboContext(window) { return { ...this.incomingAttackContext(window), role: "defender", defenseWindow: this.windowFields(window) }; }

  /** "Defend with <Combo>": the Combo is used now, and the Defense it commits is this strike's Defense. */
  resolveDefenseComboChoice(pending, selected) {
    const defender = this.players[pending.playerId];
    const combo = this.knownCombos(defender).find((card) => `${DEFENSE_COMBO}${card.instanceId}` === selected);
    if (!combo) return false;
    const window = this.windowFields(pending);
    this.pendingChoice = null;
    this.useCombo(defender, combo, this.defenseComboContext(window), { fighters: { target: window.attackerId, recordedAttacker: window.attackerId } });
    // Nothing committed (it could not finish): the strike asks for its Defense again.
    if (!this.pendingChoice && this.declaredAttack?.cardId === window.cardId) this.offerChoice(super.defenseChoiceFor(window));
    return true;
  }

  /** The legal Defenses a Combo may commit for the strike asking for one (actual Defense cards covering its zone); with
   * "spend your legal unused Tempo", only when Tempo would legally be spent on that Defense. */
  comboDefenseCandidates(playerId, window, { spendTempo = false } = {}) {
    const defender = this.players[playerId], attacker = this.players[window?.attackerId];
    if (!window || !attacker || !this.attackStillDeclared(window)) return [];
    if (spendTempo && !this.hasTempoAdvantage(defender, attacker)) return [];
    const offered = new Set(this.defenseOptions(defender, window).map((option) => option.id));
    return defender.hand.filter((card) => offered.has(card.instanceId) && actualCardType(card) === "Defense" && !this.sp().reserved?.includes(card.instanceId));
  }

  /** The chosen Defense is this strike's Defense, with the Combo's riders on it (its own choice on declaration is asked
   * as it is chosen, as for any Defense). */
  commitComboDefense(run, defenseId, { riders, bindings }) {
    const window = run.ctx.defenseWindow;
    const defender = this.players[run.actorId];
    const defense = defender.hand.find((card) => card.instanceId === defenseId);
    if (!defense || !this.comboDefenseCandidates(defender.id, window).includes(defense)) return false;
    (this.sp().comboDefenses ??= {})[defenseId] = { player: defender.id, sourceId: run.sourceId, catalogId: run.catalogId, riders: clone(riders), bindings: clone(bindings) };
    this.emit({ type: "combo-defense", player: defender.id, combo: run.catalogId, card: defense.catalogId, attacker: window.attackerId });
    const pending = { ...window, kind: "defense", options: [{ id: defense.instanceId, label: defense.name }] };
    const labelled = this.defenseChoice(defender, defense);
    if (labelled) { this.pendingChoice = { kind: "sp-precommit", playerId: defender.id, cardId: defense.instanceId, defensePending: pending, options: labelled.map((option) => ({ id: String(option.index), label: option.label })) }; return true; }
    this.pendingChoice = { ...pending, spDefenseChosen: true };
    return super.resolveChoiceInner({ optionId: defense.instanceId });
  }

  // ---------- Swapping in a Weapon bought this Ascend ----------

  /** "Discard 1 Weapon equipped to your fighter, then Equip the bought Weapon from discard, obeying all costs and slots":
   * legal when the bought Weapon fits the Hands the discarded one leaves (no Hand capacity is granted). */
  procurementLegal(playerId, oldId, newId) {
    const player = this.players[playerId];
    const old = player?.equipment.find((card) => card.instanceId === oldId);
    const bought = player?.discard.find((card) => card.instanceId === newId);
    if (!old || !bought || !this.canPlayCard(player, bought)) return false;
    const capacity = Number(this.definition.equipment?.weaponHands?.capacity ?? 2);
    return this.handsOccupied(player, [old]) + this.handsOccupiedBy(bought) <= capacity;
  }

  /** The swap: the old Weapon to the discard pile, the bought one equipped from it (ready, normal Equip hooks), and the
   * printed Equip Focus it would give taken back. */
  procurementSwap(run, oldId, newId) {
    const player = this.players[run.actorId];
    if (!this.procurementLegal(player.id, oldId, newId)) return false;
    const old = player.equipment.find((card) => card.instanceId === oldId);
    const bought = player.discard.find((card) => card.instanceId === newId);
    player.equipment = player.equipment.filter((card) => card !== old);
    this.discardCard(player, old, { replacement: true });
    this.emit({ type: "equipment-replaced", player: player.id, card: old.catalogId, replacedBy: bought.catalogId });
    player.discard.splice(player.discard.indexOf(bought), 1);
    player.hand.push(bought);
    const focusBefore = player.focus;
    if (this.resolvePlayedCard(player, bought) === null) { player.hand.splice(player.hand.indexOf(bought), 1); player.discard.push(bought); return false; }
    this.withholdComboFocus(player, focusBefore);
    return true;
  }

  /** What a Learned Combo's card choice reads about one of your cards. */
  selectFacts(player, card) {
    const equipped = player.equipment.includes(card);
    return { actualType: actualCardType(card), hands: this.handsOccupiedBy(card), permanent: equipped && PERMANENT.has(card.subtype), ready: equipped && !this.equipmentIsExhausted(player, card),
      broken: this.wear.isBroken(this, card), reserved: (this.sp().reserved ?? []).includes(card.instanceId), ongoing: (card.tags ?? []).includes("Ongoing"), boughtThisAscend: (this.sp().ascendPurchases?.[player.id] ?? []).includes(card.instanceId),
      playedThisYell: (this.sp().played[player.id] ?? []).includes(card) && Boolean(this.sp().declarations?.[card.instanceId]) };
  }

  /** Focus caused by a Combo's Attack is suppressed for its attacker (Combo policy: offensive provenance). */
  gainFocusFor(player, amount) {
    const attack = this.sp().attack;
    if (attack?.comboRoot && attack.attackerId === player?.id && amount > 0) { this.emit({ type: "combo-focus-suppressed", player: player.id, amount }); return false; }
    return super.gainFocusFor(player, amount);
  }

  // ---------- Effect programs ----------

  runFor(player, card, trigger, ctx) {
    return { host: this.host(), actorId: player.id, sourceId: card?.instanceId ?? null, catalogId: card?.catalogId ?? "", ctx, actionKey: this.sp().action, trigger };
  }

  /** Which program triggers a core trigger runs for this card. */
  programTriggers(card, trigger, context) {
    if (attackPower(card) > 0 && STRIKING.has(card.subtype)) {
      // A repeated strike repeats the strike, not the card's play text.
      if (trigger === "onAttackDeclared") return this.strikeOrdinal(card) > 1 ? ["onAttackDeclared"] : ["onPlay", "onAttackDeclared"];
      if (trigger === "afterResolve") return context.damage === 0 && (context.defenseCard ?? this.sp().attack?.defenseCard) ? ["onBlock", "afterResolve"] : ["afterResolve"];
      if (trigger === "onBlock") return [];
      return [trigger];
    }
    if (card.subtype === "Defense" && trigger === "onDefenseDeclared") return ["onPlay", "onDefenseDeclared"];
    // A Reaction Item is played in answer to a declared Attack: its printed play.
    if (card.subtype === "Reaction Item" && trigger === "onAttackDeclared") return ["onPlay"];
    if (trigger === "onPlay" && !PERMANENT.has(card.subtype)) return ["onPlay", "afterResolve"];
    if (trigger === "afterResolve" && PERMANENT.has(card.subtype)) return context.role === "attacker" && context.damage === 0 && context.defenseCard ? ["onBlock", "afterResolve"] : ["afterResolve"];
    return [trigger];
  }

  applyCardEffects(player, card, trigger, context = {}) {
    const result = this.programEffects(player, card, trigger, context);
    // "Your next Defense against the marked zone gets +2 Guard, then clears it" (any Defense, starters included).
    // (A starter Defense has subtype "Starter" and a printed Guard.)
    const isDefense = card?.subtype === "Defense" || Number(card?.stats?.Guard) > 0;
    if (trigger === "onDefenseDeclared" && isDefense && result) {
      const stamp = this.sp().guardStamps.find((entry) => entry.player === player.id && entry.zone === (context.zone ?? result.zone));
      if (stamp) { this.sp().guardStamps = this.sp().guardStamps.filter((entry) => entry !== stamp); result.guardModifier = (result.guardModifier ?? 0) + stamp.guard; }
      // "Your next played Defense before your next Hide gains +N Guard": the first one played takes it.
      const brace = (this.sp().defenseRiders ?? []).find((entry) => entry.player === player.id);
      if (brace) { this.sp().defenseRiders = this.sp().defenseRiders.filter((entry) => entry !== brace); result.guardModifier = (result.guardModifier ?? 0) + brace.guard; }
      // A Location's mark on this fighter ("its next played Defense gains +1 Guard, then clears the mark"): that fighter only.
      const mark = this._sp?.scene?.defenseMarks?.[player.id];
      // Another fighter's Defense leaves the mark in place (it still ends at the next Initiate or with the scene).
      if (mark && mark.fighter === (player.activeIndex ?? 0)) { delete this.scene().defenseMarks[player.id]; result.guardModifier = (result.guardModifier ?? 0) + mark.guard; }
      if (this.sp().attack?.defenseCard === card) this.sceneDefense(player, card, context, result);
    }
    this.applyComboRiders(player, card, trigger, context, result);
    return result;
  }

  programEffects(player, card, trigger, context = {}) {
    const program = this.program(card);
    if (!program || context.effectOverride) return super.applyCardEffects(player, card, trigger, context);
    const ctx = { player, opponent: context.opponent ?? opponentSeat(this, player), sourceCard: card, ...this.strikeContext(), ...context };
    // A Kata whose effect its player chose to skip (a Location's offer): played, but its effect does not happen.
    if (trigger === "onPlay" && this.sp().skippedKata === card.instanceId) { this.emitSceneEvent("scene-kata-skipped", { player: player.id, card: card.catalogId }); return ctx; }
    if (ctx.attackCard && ctx.defenseCard === undefined && this.sp().attack) ctx.defenseCard = this.sp().attack.defenseCard;
    if (ctx.role === undefined) ctx.role = this.combat ? (this.combat.attackerId === player.id ? "attacker" : "defender") : null;
    for (const name of this.programTriggers(card, trigger, ctx)) {
      const outcome = runTrigger(this.runFor(player, card, name, ctx), program, name);
      if (!outcome.done) this.queueProgramChoice(outcome.continuation);
    }
    this.track(card, "effectApplications", player);
    return ctx;
  }

  /** Equipment with a program answers combat triggers through it; other equipment through the registry. */
  applyEquipmentTrigger(player, trigger, context = {}, flags = {}) {
    // Program cards have no registry effects, so the base pass skips them.
    const totals = super.applyEquipmentTrigger(player, trigger, context, flags);
    // The fighter's side of the strike decides which program triggers apply ("after your Attack is Blocked" is onBlock).
    const sided = { ...context, role: context.role ?? (this.combat ? (this.combat.attackerId === player.id ? "attacker" : "defender") : null) };
    for (const card of player.equipment.filter((entry) => this.program(entry)?.some((op) => this.programTriggers(entry, trigger, sided).includes(op.trigger)))) {
      const result = this.applyCardEffects(player, card, trigger, { opponent: opponentSeat(this, player), ...context, sourceCard: card });
      for (const key of ["attackPowerModifier", "opponentAttackPowerModifier", "guardModifier", "defenseModifier", "damagePrevention", "piercing"]) if (result[key] !== undefined) totals[key] = (totals[key] ?? 0) + (result[key] ?? 0) - (context[key] ?? 0);
      if (result.flow) totals.flow = true;
    }
    return totals;
  }

  /** Second Printing Consumables open the windows their printed timing names (timingWindows). */
  consumablePlayableIn(card, window) {
    if (card?.edition !== "second-printing" || card.subtype !== "Consumable") return super.consumablePlayableIn(card, window);
    return timingWindows(card.timing).includes(window);
  }
  /** A Second Printing Reaction Consumable answers any strike that targets its holder ("Reaction to a strike targeting you"). */
  consumableAnswersAttack(card) {
    if (card?.edition !== "second-printing") return super.consumableAnswersAttack(card);
    return this.consumablePlayableIn(card, "incoming-attack");
  }

  /** A card with a program must pass its preflight: its mandatory costs payable ("cost"), its "play only if" true ("condition"). */
  cardPlayBlock(player, card) {
    const blocked = super.cardPlayBlock(player, card);
    if (blocked) return blocked;
    const program = this.program(card);
    if (!program || card.subtype === "Attack" || attackPower(card) > 0) return null;
    return preflightFailure(this.runFor(player, card, "onPlay", { attackCard: null }), program);
  }

  /** "You cannot play Attacks / Katas" restrictions, and Stapled with nothing left to pull the staple with. */
  turnPlayRestriction(player, card) {
    const blocked = super.turnPlayRestriction(player, card);
    if (blocked) return blocked;
    if (attackPower(card) > 0 && (this.restricted(player.id, "playAttack") || !this.stapleAllows(player.id, card.instanceId))) return "restricted";
    if (isKataCard(card) && this.restricted(player.id, "playKata")) return "restricted";
    return null;
  }

  /** A card with a program waits for the Attacks its printed play counts; other cards answer from the registry. */
  cardWantsAttacksFirst(player, card) {
    const program = this.program(card);
    if (!program) return super.cardWantsAttacksFirst(player, card);
    return playAwaitsMoreAttacks(program, this.host().attacksThisTurn(player.id));
  }

  equipmentHasManualActivation(card) { return Boolean(this.program(card)?.some((op) => op.trigger === "activate")) || super.equipmentHasManualActivation(card); }
  activateEquipment(player, card) {
    if (!this.program(card)) return super.activateEquipment(player, card);
    if (!card || !player.equipment.includes(card) || this.equipmentIsExhausted(player, card) || !this.activationUsable(player, card)) return false;
    const outcome = runTrigger(this.runFor(player, card, "activate", { attackCard: null }), this.program(card), "activate");
    if (!outcome.done) this.queueProgramChoice(outcome.continuation);
    return true;
  }

  activationUsable(player, card) { const program = this.program(card); return !program || activationUsable(this.runFor(player, card, "activate", { attackCard: null }), program); }

  /** Program equipment with an own-Yell activation can be used during Yell, once ready. */
  yellActivations(player) {
    if (this.phase !== "Yell" || player.id !== this.activePlayer || this.pendingChoice) return [];
    return player.equipment.filter((card) => !this.equipmentIsExhausted(player, card) && this.program(card)?.some((op) => op.trigger === "activate" && (op.options?.window === "ownYell" || (op.options?.kind === "optionalGearUse" && op.options.event === "ownYell"))) && this.activationUsable(player, card))
      .map((card) => ({ type: "activate-equipment", playerId: player.id, cardId: card.instanceId }));
  }
  /** Moves are taken only while the match is undecided, and only from a seat at the table. */
  acceptsMovesFrom(player) { return Boolean(player) && this.winner === null && this.status === "active"; }

  baseLegalActions(playerId) {
    if (!this.acceptsMovesFrom(this.players[playerId])) return [];
    // An Initiate activation is offered only when it would do something now.
    const legal = super.getLegalActions(playerId).filter((action) => action.type !== "activate-equipment" || this.activationUsable(this.players[playerId], this.players[playerId].equipment.find((card) => card.instanceId === action.cardId)));
    const extra = [...this.yellActivations(this.players[playerId]), ...this.locationActions(this.players[playerId]), ...this.comboActions(this.players[playerId]), ...this.comboOfferActions(this.players[playerId])];
    return extra.length ? [...legal.filter((action) => action.type !== "pass"), ...extra, ...legal.filter((action) => action.type === "pass")] : legal;
  }

  // ---------- Choices ----------

  /** A program choice outside a strike waits for its player; inside a strike the answer must be immediate. */
  queueProgramChoice(continuation) {
    const request = continuation.request;
    const player = this.players[continuation.actorId];
    const options = request.kind === "option"
      ? request.options.map((option) => ({ id: `option:${option.index}`, label: option.label }))
      : [...request.cards.map((id) => ({ id, label: this.choiceCard(player, id)?.name ?? id })), ...((request.picked?.length ?? 0) >= request.min ? [{ id: "done", label: "Done" }] : [])];
    const asker = this.choiceAsker(player, continuation);
    // A choice that waits in the queue (another player answers first: "each player inspects 2") is re-checked against
    // the zones its own cards are in now (a looked-at card is still in the deck), not only the hand.
    const cardZones = request.kind === "option" ? [] : [...new Set(request.cards.map((id) => this.ownZoneOf(player, id)).filter(Boolean))];
    this.offerChoice({ kind: "sp-program", playerId: player.id, prompt: asker ? `${asker}: ${request.prompt}` : request.prompt, continuation, options, ...(cardZones.length ? { cardZones } : {}) });
  }

  /** The zone of this player's that holds the card, or null (a Market card, another seat's card). */
  ownZoneOf(player, instanceId) {
    return PROGRAM_CARD_ZONES.find((zone) => (player[zone] ?? []).some((card) => card.instanceId === instanceId)) ?? null;
  }

  /** The card a program choice is asked under, when it is not the player's own: the current Location ("Night-Shift
   * Reception Kiosk: Discard 2"), or another seat's card that hands the choice to this player ("the target's
   * controller may discard"). Null for a player's own card. */
  choiceAsker(player, { sourceId, catalogId }) {
    if (this.currentLocation?.instanceId === sourceId) return this.currentLocation.name;
    const holder = this.seatHolding(sourceId);
    return holder && holder !== player ? this.data.byId.get(catalogId)?.name ?? null : null;
  }

  /** The seat whose zones hold this card instance, or null. */
  seatHolding(instanceId) { return instanceId ? this.players.find((seat) => this.findInstance(seat, instanceId)) ?? null : null; }

  lookedCard(player, id) { return player.spLooked?.find((card) => card.instanceId === id) ?? null; }

  /** A card a program choice offers: one of the player's own (equipment included), one they looked at, or a face-up
   * Market card. */
  choiceCard(player, id) {
    return this.findInstance(player, id) ?? this.lookedCard(player, id) ?? this.market.find((card) => card.instanceId === id) ?? this.otherSeatCard(id);
  }

  /** Another fighter's card a choice names (an equipped Armor a Learned Combo names on its target). */
  otherSeatCard(id) {
    const holder = this.players.find((seat) => seat.equipment?.some((card) => card.instanceId === id));
    return holder ? this.findInstance(holder, id) : null;
  }

  resolveChoiceInner(choice) {
    const pending = this.pendingChoice;
    // A Defense with a choice on declaration: ask it as the Defense is chosen (a strike cannot wait for it later),
    // then carry on with that Defense.
    if (pending?.kind === "defense" && !pending.spDefenseChosen) {
      const selected = choice?.optionId ?? choice?.id ?? choice;
      const defender = this.players[pending.playerId];
      const card = defender?.hand.find((entry) => entry.instanceId === selected);
      const options = card && this.defenseChoice(defender, card);
      if (options) {
        this.pendingChoice = { kind: "sp-precommit", playerId: pending.playerId, cardId: card.instanceId, defensePending: pending, options: options.map((option) => ({ id: String(option.index), label: option.label })) };
        return true;
      }
    }
    const picked = choice?.optionId ?? choice?.id ?? choice;
    if (pending?.kind === "reversal" && typeof picked === "string" && picked.startsWith(REVERSAL_COMBO) && pending.options.some((option) => option.id === picked)) {
      this.telemetry.choicesResolved += 1; this.lastPresentedChoice = null;
      return this.resolveReversalComboChoice(pending, picked);
    }
    if (pending?.kind === "defense" && typeof picked === "string" && picked.startsWith(DEFENSE_COMBO) && pending.options.some((option) => option.id === picked)) {
      this.telemetry.choicesResolved += 1; this.lastPresentedChoice = null;
      return this.resolveDefenseComboChoice(pending, picked);
    }
    if (!pending || !["sp-program", "sp-precommit", "sp-stapled", "sp-declare-use", "sp-costed-purchase", "combo-draft", "combo-forget", "combo-window"].includes(pending.kind)) return super.resolveChoiceInner(choice);
    const selected = choice?.optionId ?? choice?.id ?? choice;
    if (!pending.options.some((option) => option.id === selected)) return false;
    this.telemetry.choicesResolved += 1; this.lastPresentedChoice = null;
    this.pendingChoice = null;
    if (pending.kind === "combo-draft" || pending.kind === "combo-forget") return this.resolveComboChoice(pending, selected);
    if (pending.kind === "combo-window") return this.resolveBlockComboChoice(pending, selected);
    if (pending.kind === "sp-costed-purchase") return this.resolveCostedPurchase(pending, selected);
    const player = this.players[pending.playerId];
    if (pending.kind === "sp-declare-use") {
      // The answer waits for the use to fire with the strike ("Use it" is its first option); then the next item, if any.
      this.sp().precommit[pending.itemId] = selected === "use" ? 0 : 1;
      const { defenderId, cardId, zone, strike } = pending.args;
      return this.declareAttack(player, this.players[defenderId], this.cardByInstance(player.id, cardId), zone, false, strike) || true;
    }
    if (pending.kind === "sp-stapled") {
      const card = player.hand.find((entry) => entry.instanceId === pending.cardId);
      if (!card) return true;
      // "Use the recorded zone legally and consume it": the staple is spent by this declaration.
      if (selected === "staple-zone") {
        const zone = stapledZone(this.sp().ledger, player.id);
        this.takeStatus(player, "Stapled");
        return this.beginAttack(player.id, card, { ...pending.action, zone, stapleSettled: true }) || true;
      }
      const cost = player.hand.find((entry) => entry.instanceId === selected);
      if (cost) { this.discardCard(player, cost); this.takeStatus(player, "Stapled"); }
      return this.beginAttack(player.id, card, { ...pending.action, stapleSettled: true }) || true;
    }
    if (pending.kind === "sp-precommit" && pending.defensePending) {
      this.sp().precommit[pending.cardId] = Number(selected);
      this.pendingChoice = { ...pending.defensePending, spDefenseChosen: true };
      return super.resolveChoiceInner({ optionId: pending.cardId });
    }
    if (pending.kind === "sp-precommit") {
      const card = player.hand.find((entry) => entry.instanceId === pending.cardId);
      this.sp().precommit[pending.cardId] = Number(selected);
      return card ? this.beginAttack(player.id, card, { ...pending.action, spChosen: true }) || true : true;
    }
    const continuation = pending.continuation;
    const request = continuation.request;
    if (request.kind === "cards" && selected !== "done") {
      const picked = [...(request.picked ?? []), selected];
      if (picked.length < request.max && request.cards.length > picked.length) {
        // A pick of one card per group (one per card type) offers no second card of a group already picked.
        const takenGroups = new Set(picked.map((id) => request.groups?.[id]));
        const rest = request.cards.filter((id) => !picked.includes(id) && !(request.groups && takenGroups.has(request.groups[id])));
        if (rest.length) { this.queueProgramChoice({ ...continuation, request: { ...request, picked, cards: rest } }); return true; }
        return this.continueProgram(continuation, picked);
      }
      return this.continueProgram(continuation, picked);
    }
    const answer = request.kind === "cards" ? request.picked ?? [] : Number(String(selected).replace("option:", ""));
    return this.continueProgram(continuation, answer);
  }

  continueProgram(continuation, answer) {
    const player = this.players[continuation.actorId];
    const card = this.findInstance(player, continuation.sourceId);
    const run = { host: this.host(), actorId: player.id, sourceId: continuation.sourceId, catalogId: continuation.catalogId, ctx: { player, opponent: opponentSeat(this, player), sourceCard: card, attackCard: null, ...(continuation.strike ?? {}) }, actionKey: continuation.actionKey };
    const outcome = resume(run, continuation, answer);
    if (!outcome.done) this.queueProgramChoice(outcome.continuation);
    this.checkWinner();
    return true;
  }

  findInstance(player, instanceId) {
    if (!instanceId) return null;
    const combo = this.knownCombos(player).find((card) => card.instanceId === instanceId);
    if (combo) return combo;
    return ["hand", "played", "equipment", "deck", "discard", "destroyed"].flatMap((zone) => player[zone] ?? []).find((card) => card.instanceId === instanceId) ?? null;
  }

  defaultChoice() {
    const pending = this.pendingChoice;
    if (pending?.kind === "sp-program" || pending?.kind === "sp-precommit") return { optionId: pending.options[0].id };
    if (pending?.kind === "sp-stapled" || pending?.kind === "sp-declare-use" || pending?.kind === "sp-costed-purchase") return { optionId: pending.options[0].id };
    if (pending?.kind === "combo-draft" || pending?.kind === "combo-forget") return { optionId: this.defaultComboChoice(pending) };
    // A computer uses a Combo whenever one is offered (in the Reversal window too).
    if (pending?.kind === "combo-window") return { optionId: pending.options[0].id };
    const windowCombo = ["reversal", "defense"].includes(pending?.kind) && pending.options.find((option) => String(option.id).startsWith(REVERSAL_COMBO));
    if (windowCombo) return { optionId: windowCombo.id };
    return super.defaultChoice();
  }

  // ---------- Durability ----------

  /** How this table treats item wear, chosen from its rules (see ITEM_WEAR and PERMANENT_ITEMS below). */
  get wear() { return this.definition.equipment?.durability?.enabled ? ITEM_WEAR : PERMANENT_ITEMS; }
  markUse(player, card) { this.wear.markUse(this, player, card); }
  /** After every action: each item used in it wears once and may break (one d100 from the game's RNG). */
  settleWear() { this.wear.settle(this); }

  /** A queued "Use it?" that an earlier use made unpayable (a shared once-a-round limit, a spent cost) is not shown. */
  refreshChoice(choice) {
    // The next strike of an Attack, queued behind the questions its last strike raised: it begins now.
    if (choice?.kind === REPEAT_STRIKE) { this.beginRepeatStrike(choice); return this.pendingChoice; }
    const first = choice?.kind === "sp-program" ? choice.continuation?.queue?.[0] : null;
    const options = first?.op?.options;
    const offer = Boolean(first?.opened) && (options?.handler === "paperfu.optionalCostedUse" || options?.resolver === "v3.optionalCostedUse" || options?.kind === "optionalGearUse");
    if (offer) {
      const player = this.players[choice.continuation.actorId];
      const run = { host: this.host(), actorId: player.id, sourceId: choice.continuation.sourceId, catalogId: choice.continuation.catalogId, ctx: { player, opponent: opponentSeat(this, player), attackCard: null, ...(choice.continuation.strike ?? {}) }, actionKey: choice.continuation.actionKey, bindings: choice.continuation.bindings };
      if (!offeredUseStillPayable(run, first.op)) return null;
    }
    return super.refreshChoice(choice);
  }

  /** An item that broke cannot pay for a use it was still offering ("Use it?" not yet answered): the offer is withdrawn. */
  withdrawOfferFrom(card) {
    const pending = this.pendingChoice;
    const first = pending?.kind === "sp-program" ? pending.continuation?.queue?.[0] : null;
    const options = first?.op?.options;
    const offer = Boolean(first?.opened) && (options?.handler === "paperfu.optionalCostedUse" || options?.resolver === "v3.optionalCostedUse" || options?.kind === "optionalGearUse");
    if (!first || !offer || pending.continuation.sourceId !== card.instanceId) return;
    this.pendingChoice = null;
    this.emit({ type: "program-offer-withdrawn", player: pending.playerId, card: card.catalogId, reason: "broke" });
  }

  applyAction(action) {
    const player = this.players[action?.playerId ?? this.activePlayer];
    if (!this.acceptsMovesFrom(player)) return false;
    this.sp().action += 1;
    const yell = action?.type === "activate-equipment" && this.yellActivations(player).some((legal) => legal.cardId === action.cardId);
    const result = yell ? this.activateEquipment(player, player.equipment.find((card) => card.instanceId === action.cardId)) : super.applyAction(action);
    this.settleWear();
    this.settleEliminatedCards();
    this.settleSceneEvents();
    this.settleSceneExit();
    this.settleBreakthroughs();
    return result;
  }
  applyActionInner(action) {
    if (action?.type === "set-target" && !this.pendingChoice) return this.setTarget(action);
    if (action?.type === "use-location" && !this.pendingChoice) return this.useLocation(action);
    if (action?.type === "activate-combo" && !this.pendingChoice) return this.activateLearnedCombo(action);
    if (action?.type === "answer-combo-offer" && !this.pendingChoice) return this.answerComboOffer(action);
    return super.applyActionInner(action);
  }
  resolveChoice(choice) {
    this.sp().action += 1;
    const result = super.resolveChoice(choice);
    this.resumeDeferredUse();
    this.settleWear();
    this.settleEliminatedCards();
    this.settleSceneEvents();
    this.settleSceneExit();
    this.settleBreakthroughs();
    return result;
  }

  // ---------- The interpreter's host ----------

  host() {
    const game = this;
    const seat = (id) => game.players[id];
    const strike = (run) => run.ctx;
    return {
      isActive: (id) => id === game.activePlayer,
      isBoss: (id) => Boolean(seat(id)?.isBoss),
      phase: () => game.phase,
      hp: (id) => seat(id)?.hp ?? 0,
      maxHp: (id) => seat(id)?.maxHp ?? 0,
      hasTempo: (id) => Boolean(seat(id)?.tempo),
      opponentId: (id) => game.opponentOf(seat(id))?.id ?? null,
      opponentIds: (id) => game.activeOpponentsOf(seat(id)).map((opponent) => opponent.id),
      statusStacks: (id, name) => game.statusStacks(seat(id), name),
      periodKey: (period) => period === "round" ? `${game.round}` : `${game.round}:${game.turns}`,
      limitUses: (key) => game.sp().usage[key] ?? 0,
      useLimit: (key) => { game.sp().usage[key] = (game.sp().usage[key] ?? 0) + 1; },
      cards: (id, zone) => seat(id)?.[zone] ?? [],
      attackedThisTurn: (id) => Boolean(seat(id)?.turnStats?.attacked),
      /** How the strike just finished: its damage, and whether a played Defense Blocked it. */
      strikeOutcome: () => { const event = [...game.events].reverse().find((entry) => entry.type === "attack"); return event ? { damage: event.damage, blocked: event.damage === 0 && Boolean(event.defense), zone: event.zone } : {}; },
      blockedSinceOwnHide: (id) => Boolean(game.sp().blockedSinceHide[id]),
      afterStrike: (run, effect) => { if (game.sp().attack) game.sp().attack.after.push(effect); else effect(); },
      /** "After this strike, ...": these operations run once the strike resolves, with its outcome. */
      runAfterStrike: (run, ops) => {
        const host = game.host();
        host.afterStrike(run, () => {
          const outcome = runOps({ ...run, host, ctx: { ...run.ctx, ...host.strikeOutcome() } }, ops);
          if (!outcome.done) game.queueProgramChoice(outcome.continuation);
        });
      },
      /** Changes to the strike of the Attack in this run's context: Character DEF ignored, a damage cap before Barrier. */
      adjustStrike: (run, { ignoreCharacterDefense = 0, cap, ignoreWeaponTotal = 0, ignoreWeapon = null, ignoreOngoingGuard = false, noOwnWeaponAttack = false, ignoreArmor = [], ignoreAllArmor = false, keepHighestArmor = null }) => {
        const id = run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId;
        if (!id) return false;
        const mods = game.sp().strikeMods[id] ??= {};
        if (ignoreCharacterDefense) mods.ignoreCharacterDefense = (mods.ignoreCharacterDefense ?? 0) + ignoreCharacterDefense;
        if (ignoreWeaponTotal) mods.ignoreWeaponTotal = (mods.ignoreWeaponTotal ?? 0) + ignoreWeaponTotal;
        if (ignoreWeapon) (mods.ignoreWeapon ??= {})[ignoreWeapon.id] = (mods.ignoreWeapon[ignoreWeapon.id] ?? 0) + ignoreWeapon.amount;
        if (cap !== undefined) mods.cap = Math.min(mods.cap ?? Infinity, cap);
        if (ignoreOngoingGuard) mods.ignoreOngoingGuard = true;
        if (noOwnWeaponAttack) mods.noOwnWeaponAttack = true;
        // "That strike ignores only that Armor's DEF": the named Armor instances contribute nothing to it.
        if (ignoreArmor.length) mods.ignoreArmor = [...(mods.ignoreArmor ?? []), ...ignoreArmor];
        // "Ignore all matching Armor DEF for that strike": every Armor covering its zone, counted as the strike is worked out.
        if (ignoreAllArmor) mods.ignoreAllArmor = true;
        // "Only the highest-DEF matching Armor card contributes": the matching Armor it wears is counted under this name.
        if (keepHighestArmor) mods.keepHighestArmor = keepHighestArmor;
        return true;
      },
      strikeIgnoresAllArmor: (run) => Boolean(game.sp().strikeMods[run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId]?.ignoreAllArmor),
      strikeIgnoredArmor: (run) => game.sp().strikeMods[run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId]?.ignoredArmorDef ?? 0,
      /** The attacker's equipped Weapons whose Weapon ATK would be positive against this target. */
      positiveWeapons: (attackerId, targetId) => (seat(attackerId)?.equipment ?? []).filter((card) => game.printedWeaponAtk(card) > 0 && !game.weaponSuppressed(card, targetId)),
      /** The Weapons (instance ids) that gave this strike a positive Weapon ATK. */
      strikeWeaponBonus: (run) => Object.entries(game.sp().strikeMods[run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId]?.weaponGiven ?? {}).filter(([, amount]) => amount > 0).map(([id]) => id),
      suppressWeapon: (run, weaponId) => { game.sp().weaponSuppressions.push({ weaponId, against: run.actorId }); },
      borrowCharacterAttack: (run, cap) => {
        const ctx = run.ctx;
        const attacker = seat(run.actorId), target = seat(game.sp().attack?.defenderId ?? game.opponentOf(attacker)?.id);
        if (!ctx.attackCard || !target) return false;
        const printed = Number(target.character?.stats?.ATK ?? target.atk) || 0;
        const ownWeapons = Object.values(game.sp().strikeMods[ctx.attackCard.instanceId]?.weaponGiven ?? {}).reduce((total, amount) => total + amount, 0);
        ctx.attackPowerModifier = (ctx.attackPowerModifier ?? 0) + Math.min(cap, printed) - attacker.atk - ownWeapons;
        return true;
      },
      takeDeckBottom: (run) => { const player = seat(run.actorId); if (!player.deck.length) return false; player.hand.push(player.deck.shift()); return true; },
      /** One of the player's own cards, from play or discard, to hand or the top of the deck. */
      moveOwnCard: (run, instanceId, destination) => {
        const player = seat(run.actorId);
        const zone = ["played", "discard"].find((name) => player[name].some((card) => card.instanceId === instanceId));
        if (!zone) return;
        const card = player[zone].find((entry) => entry.instanceId === instanceId);
        player[zone].splice(player[zone].indexOf(card), 1);
        if (destination === "hand") player.hand.push(card); else player.deck.push(card);
      },
      /** What this card paid under a name earlier in this strike (a Defense's cost, read again when it Blocks). */
      rememberPaid: (run, name, paid) => { if (game.sp().attack) game.sp().attack.paid[`${run.sourceId}|${name}`] = paid; },
      paidThisStrike: (run, name) => game.sp().attack?.paid?.[`${run.sourceId}|${name}`],
      /** Did the struck fighter spend Tempo on its Defense against this strike (by the normal rule or a card's trade)? */
      defenderSpentTempoOnStrike: () => { const attack = game.sp().attack; return Boolean(attack?.defenseCard) && Boolean(attack.defenderTempoBefore) && !seat(attack.defenderId)?.tempo; },
      /** Did this Attack's player spend Tempo on it? */
      tempoSpentOnStrike: (run) => { const attack = game.sp().attack; return Boolean(attack) && attack.attackerId === run.actorId && Boolean(attack.attackerTempoBefore) && !seat(run.actorId)?.tempo; },
      sourceInPlay: (run) => { const card = game.findInstance(seat(run.actorId), run.sourceId); return Boolean(card && (seat(run.actorId).equipment.includes(card) || seat(run.actorId).played.includes(card))); },
      discardSource: (run) => { const player = seat(run.actorId); const card = game.findInstance(player, run.sourceId); if (card) { game.withdrawContribution(run, card); player.equipment = player.equipment.filter((entry) => entry !== card); game.discardCard(player, card); } },
      returnSourceToSupply: (run) => { const player = seat(run.actorId); const card = game.findInstance(player, run.sourceId); if (card && player.played.includes(card)) game.returnToBox(player, card); },
      sourceReady: (run) => { const card = game.findInstance(seat(run.actorId), run.sourceId); return Boolean(card && seat(run.actorId).equipment.includes(card) && !game.equipmentIsExhausted(seat(run.actorId), card)); },
      choose: (run, request) => {
        if (request.kind === "option" && run.sourceId in game.sp().precommit) {
          const index = game.sp().precommit[run.sourceId];
          delete game.sp().precommit[run.sourceId];
          return request.options.some((option) => option.index === index) ? index : request.options[0].index;
        }
        // Before damage, a strike cannot wait for an answer: the first legal answer is taken (a known Phase 3 limit,
        // logged). After the strike (onHit, onBlock, afterResolve) the choice waits for its player like any other.
        if (game.combat && !["onHit", "onBlock", "afterResolve"].includes(run.trigger)) {
          game.emit({ type: "program-auto-choice", player: run.actorId, card: run.catalogId, kind: request.kind });
          return request.kind === "option" ? request.options[0].index : request.cards.slice(0, request.prefer === "max" ? request.max : request.min);
        }
        return PENDING;
      },
      contribution: (run, op) => {
        const ctx = strike(run);
        const player = seat(run.actorId);
        const card = game.findInstance(player, run.sourceId);
        if (!card || !player.equipment.includes(card) || !ctx.attackCard) return;
        const defending = ctx.defensePlayed !== undefined;
        if (op.options.handler === "paperfu.weaponContribution" && !defending) {
          const amount = game.weaponAtkGiven(player, card, op.options.amount, ctx);
          if (amount) { ctx.attackPowerModifier = (ctx.attackPowerModifier ?? 0) + amount; game.markUse(player, card); }
        }
        // An Armor the strike ignores ("ignores only its Armor DEF") gives it nothing and so takes no wear from it.
        if (op.options.handler !== "paperfu.armorContribution" || !defending || !(op.options.zones.includes(ctx.zone) || op.options.zones.includes("Any"))) return;
        // "Ignore all matching Armor DEF" counts how much DEF it ignored (read by the exit check).
        const mods = game.sp().strikeMods[ctx.attackCard.instanceId];
        // The matching Armor a Location counts for this strike is counted whatever else ignores it.
        const kept = mods?.keepHighestArmor ? game.keptArmor(player, ctx.zone, mods) : undefined;
        if (mods?.ignoreAllArmor) { mods.ignoredArmorDef = (mods.ignoredArmorDef ?? 0) + op.options.amount; return; }
        if (mods?.ignoreArmor?.includes(card.instanceId)) return;
        if (mods?.keepHighestArmor && kept !== card.instanceId) return;
        ctx.defenseModifier = (ctx.defenseModifier ?? 0) + op.options.amount; game.markUse(player, card);
      },
      applyStatus: (run, id, status, amount, options) => game.giveStatus(seat(id), status, amount, { zone: ZONES.includes(options.zone) ? options.zone : null }),
      removeStatus: (run, id, status, amount) => {
        const before = game.statusStacks(seat(id), status);
        game.takeStatus(seat(id), status, amount);
        // Your own effect clearing a negative status from your own fighter ("if you removed a negative status earlier this turn").
        if (id === run.actorId && before > game.statusStacks(seat(id), status) && !POSITIVE_STATUSES.has(statusName(game.statusRules, status))) game.sp().cleansed[id] = true;
      },
      draw: (id, amount) => game.draw(seat(id), amount),
      shuffleDeck: (id, options) => game.shuffleDeck(seat(id), options),
      gainFocus: (run, amount, { printed }) => {
        const player = seat(run.actorId);
        let gained = amount;
        if (printed) gained -= printedFocusGain(game.sp().ledger, game.statusRules, player.id, amount, player.id === game.activePlayer).reduction;
        game.gainFocusFor(player, Math.max(0, gained));
      },
      heal: (id, amount) => { const player = seat(id); player.hp = Math.min(player.maxHp, player.hp + amount); },
      /** The conscious fighters a player controls: the active one, then the bench (by roster place). */
      ownConsciousFighters: (id) => {
        const player = seat(id);
        const active = player && player.hp > 0 ? [{ key: "active", name: player.character?.name ?? "Your fighter" }] : [];
        return [...active, ...game.consciousBench(player).map(({ fighter, index }) => ({ key: index, name: fighter.character?.name ?? fighter.name ?? `Fighter ${index + 1}` }))];
      },
      healOwnFighter: (id, key, amount) => {
        const player = seat(id);
        if (key === "active") { player.hp = Math.min(player.maxHp, player.hp + amount); return; }
        const fighter = player.roster?.[key];
        if (fighter && fighter.hp > 0) fighter.hp = Math.min(fighter.maxHp ?? fighter.hp, fighter.hp + amount);
      },
      /** "After that Consumable resolves, ...": run once the event's Consumable use has resolved (a cancelled one gives nothing). */
      afterEventConsumable: (run, ops) => {
        const cardId = run.ctx.eventCard?.instanceId ?? run.ctx.eventCardId;
        if (!cardId) return false;
        (game.sp().afterConsumable ??= []).push({ playerId: run.actorId, cardId, sourceId: run.sourceId, catalogId: run.catalogId, ops });
        return true;
      },
      // HP lost to an effect can end the match at any moment (a reflected hit after the strike's own K.O. check).
      // noKoCredit: a K.O. by this loss gives no opposing fighter K.O. credit.
      loseHP: (run, id, amount, { noKoCredit = false } = {}) => {
        const fighter = seat(id);
        const lost = game.loseHp(fighter, amount, run.catalogId);
        if (noKoCredit && lost && fighter.hp <= 0) fighter.lastDamagedBy = null;
        game.checkWinner();
      },
      isOver: () => game.winner !== null,
      modifyAttackPower: (run, op, amount, scope) => {
        const ctx = strike(run);
        const player = seat(run.actorId);
        if (scope === "nextAttackThisTurn") { player.nextAttackPower += amount; game.sp().turnBound[player.id] = (game.sp().turnBound[player.id] ?? 0) + amount; return; }
        // A Location's bonus for the event's Attack: held in that Attack's record until its strike.
        if (scope === "eventAttack") { const record = game.sceneAttack(ctx.attackCard?.instanceId ?? ctx.attackCardId); if (record && game.isCurrentScene(run)) record.power += amount; return; }
        // The Attack whose declaration this source heard: held for that Attack until its strike.
        if (scope === "heardAttack") { game.holdHeardAttackPower(ctx.attackCard ?? { instanceId: ctx.attackCardId }, amount); return; }
        if (scope === "nextAttack" || !ctx.attackCard) { player.nextAttackPower += amount; return; }
        if (op.target === "opponent") ctx.opponentAttackPowerModifier = (ctx.opponentAttackPowerModifier ?? 0) + amount;
        else ctx.attackPowerModifier = (ctx.attackPowerModifier ?? 0) + amount;
      },
      // "Your (or the opponent's) next Attack gets ±N Power": a status the core spends on that fighter's next strike.
      holdNextAttackPower: (run, id, amount) => { const fighter = seat(id); if (fighter && amount) game.addStatus(fighter, { action: "modifyAttackPower", amount, duration: "nextAttack", sourceId: run.sourceId }); },
      // "Gain +N Speed until the end of the round".
      modifySpeed: (run, id, amount) => { const fighter = seat(id); if (fighter && amount) game.changeSpeed(fighter, amount, "endOfRound", run.sourceId); },
      /** "You cannot make a Reversal from this Block": the core keeps this Block's Reversal window shut. */
      forgoBlockReversal: (run) => { seat(run.actorId).forgoBlockReversal = true; },
      modifyGuard: (run, op, amount) => {
        const ctx = strike(run);
        if (op.target === "opponent") ctx.opponentGuardModifier = (ctx.opponentGuardModifier ?? 0) + amount;
        else ctx.guardModifier = (ctx.guardModifier ?? 0) + amount;
      },
      piercing: (run, amount, scope) => {
        const ctx = strike(run);
        // A Location's Piercing for the event's Attack: held in that Attack's record until its strike.
        if (scope === "eventAttack") { const record = game.sceneAttack(ctx.attackCard?.instanceId ?? ctx.attackCardId); if (record && game.isCurrentScene(run)) record.piercing += amount; return; }
        if (ctx.attackCard) ctx.piercing = (ctx.piercing ?? 0) + amount; else game.addStatus(seat(run.actorId), { action: "piercing", amount, duration: "nextAttack", sourceId: run.sourceId }); },
      grantFlow: (run, scope) => {
        const ctx = strike(run);
        if (scope === "eventAttack") { const record = game.sceneAttack(ctx.attackCard?.instanceId ?? ctx.attackCardId); if (record) record.flow = true; return; }
        if (ctx.attackCard) ctx.flow = true; else seat(run.actorId).nextAttackFlow = true;
      },
      exhaustSource: (run) => {
        const player = seat(run.actorId);
        const card = game.findInstance(player, run.sourceId);
        if (!card || !player.equipment.includes(card) || game.equipmentIsExhausted(player, card)) return false;
        game.setEquipmentReady(player, card, false); game.markUse(player, card);
        // "Exhaust this: ..." is the item paying its own cost.
        game.queueSceneEvent("equipmentExhaust", player, { eventCard: card, paidCost: true });
        return true;
      },
      destroySource: (run) => { const player = seat(run.actorId); const card = game.findInstance(player, run.sourceId); if (card) { game.withdrawContribution(run, card); player.equipment = player.equipment.filter((entry) => entry !== card); game.destroyCard(player, card); } },
      discard: (id, ids) => { const player = seat(id); for (const instanceId of ids) { const card = player.hand.find((entry) => entry.instanceId === instanceId); if (card) game.discardCard(player, card); } },
      bottomDeck: (id, ids) => { const player = seat(id); for (const instanceId of ids) { const card = player.hand.find((entry) => entry.instanceId === instanceId); if (card) { player.hand.splice(player.hand.indexOf(card), 1); player.deck.unshift(card); } } },
      destroyJunk: (id, ids) => {
        const player = seat(id);
        const cards = ids.map((instanceId) => game.findInstance(player, instanceId)).filter(Boolean);
        for (const card of cards) game.destroyCard(player, card);
        if (cards.length) game.locationEvent("junkDestroyed", player, { junkCount: cards.length });
      },
      /** A Location's shared count for this scene entry; at its threshold the scene asks to change. Only the current
       * Location counts (an effect of a Location that has just left play changes nothing). */
      countSceneEvent: (run, key, amount, threshold) => {
        if (!game.isCurrentScene(run)) return;
        const scene = game.scene();
        scene.counts[key] = (scene.counts[key] ?? 0) + amount;
        game.emitSceneEvent("scene-count", { key, count: scene.counts[key], threshold });
        if (scene.counts[key] >= threshold) game.requestSceneChange();
      },
      requestSceneChange: (run) => { if (game.isCurrentScene(run)) game.requestSceneChange(); },
      // Locations at strike time: the event's Attack record, the scene's own values, and this turn's facts.
      markEventAttack: (run, key) => {
        const record = game.sceneAttack(run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId);
        if (!record || !game.isCurrentScene(run)) return false;
        if (!record.marks.includes(key)) record.marks.push(key);
        game.emitSceneEvent("scene-mark", { key, player: run.actorId });
        return true;
      },
      // Card unlocks wave 6.
      eventAttackIsCombo: (run) => Boolean(game.sp().comboAttacks?.[run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId]),
      previousZoneAgainstTarget: (run) => game.sceneAttack(run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId)?.previousZone ?? null,
      strikeArmorCoverage: (run, name) => game.sp().strikeMods[run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId]?.coverage?.[name] ?? 0,
      blockedHereBefore: (defenseId) => (game._sp?.scene?.blockedDefenses ?? []).includes(defenseId),
      /** The follow-up waits until the enclosing action (an Attack, a Combo's whole payoff) is over. */
      afterEnclosingAction: (run, ops) => {
        if (!game.isCurrentScene(run)) return false;
        (game.sp().sceneQueue ??= []).push({ event: run.ctx.locationEvent ?? null, playerId: run.actorId, locationId: run.sourceId, context: {}, ops });
        return true;
      },
      /** "May generate 0 printed Focus": the event Attack's printed Focus gain is replaced. */
      replaceEventPrintedFocus: (run) => {
        const record = game.sceneAttack(run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId);
        if (!record || !game.isCurrentScene(run)) return false;
        record.printedFocusReplaced = true;
        return true;
      },
      skipEventKata: (run) => {
        const card = run.ctx.eventCard ?? (run.ctx.eventCardId ? game.findInstance(seat(run.actorId), run.ctx.eventCardId) : null);
        if (!card) return false;
        game.sp().skippedKata = card.instanceId;
        return true;
      },
      /** A bet: one Attack in hand, revealed and remembered for its player while this scene entry lasts. */
      markHandBet: (run, cardId) => {
        const player = seat(run.actorId);
        const card = player.hand.find((entry) => entry.instanceId === cardId);
        if (!card || !game.isCurrentScene(run)) return false;
        (game.scene().bets ??= {})[player.id] = cardId;
        game.emitSceneEvent("scene-bet", { player: player.id, card: card.catalogId, cardName: card.name });
        return true;
      },
      isMarkedBet: (run, cardId) => Boolean(cardId) && game._sp?.scene?.bets?.[run.actorId] === cardId,
      settleHandBet: (run, cardId) => {
        const bets = game.scene().bets ?? {};
        if (!cardId || bets[run.actorId] !== cardId) return false;
        delete bets[run.actorId];
        game.emitSceneEvent("scene-bet-settled", { player: run.actorId });
        return true;
      },
      /** "Mark your active fighter": its next played Defense gains Guard (a new mark replaces the old one). */
      markNextDefenseGuard: (run, guard) => {
        if (!game.isCurrentScene(run)) return false;
        (game.scene().defenseMarks ??= {})[run.actorId] = { guard, fighter: seat(run.actorId).activeIndex ?? 0 };
        game.emitSceneEvent("scene-defense-mark", { player: run.actorId, guard });
        return true;
      },
      eventAttackFlowAtPlay: (run) => Boolean(game.sceneAttack(run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId)?.flowAtPlay),
      eventAttackMarked: (run, key) => Boolean(game.sceneAttack(run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId)?.marks.includes(key)),
      sceneState: (key) => game.scene().state?.[key] ?? null,
      /** A count of the scene's own counters ("the puddle"), and spending them as a payment. */
      sceneCounter: (key) => { const value = game.scene().state?.[key]; return Number.isInteger(value) ? value : 0; },
      spendSceneCounter: (run, key, amount) => {
        const state = game.scene().state ??= {};
        if (!game.isCurrentScene(run) || !(Number.isInteger(state[key]) && state[key] >= amount)) return null;
        state[key] -= amount;
        game.emitSceneEvent("scene-state", { key, value: state[key] });
        return true;
      },
      /** A zone a player chose for this scene entry. The choices stay secret until every player in the scene has made
       * theirs, then are revealed together (one event). */
      playerSceneValue: (playerId, key) => game.scene().players?.[key]?.[playerId] ?? null,
      setPlayerSceneValue: (run, key, value) => {
        if (!game.isCurrentScene(run)) return;
        const values = ((game.scene().players ??= {})[key] ??= {});
        values[run.actorId] = value;
        if (game.scenePlayers().every((player) => values[player.id] !== undefined)) game.emitSceneEvent("scene-choices", { key, values: { ...values } });
      },
      /** The event strike's zone, collected for this scene entry; once every required zone is in, the scene changes. */
      collectSceneZone: (run, key, required) => {
        const zone = run.ctx.zone;
        if (!game.isCurrentScene(run) || !ZONES.includes(zone)) return;
        const state = game.scene().state ??= {};
        const collected = Array.isArray(state[key]) ? state[key] : [];
        if (!collected.includes(zone)) state[key] = [...collected, zone];
        game.emitSceneEvent("scene-collected", { key, values: [...state[key]], required: [...required] });
        if (required.every((value) => state[key].includes(value))) game.requestSceneChange();
      },
      /** "May go to their deck top instead": the event's Defense is offered back once the enclosing Attack is over. */
      offerDefenseTopdeck: (run, ops) => {
        const card = run.ctx.defenseCard;
        if (!card || !game.isCurrentScene(run)) return false;
        (game.sp().defenseTopdecks ??= []).push({ playerId: run.actorId, defenseId: card.instanceId, locationId: run.sourceId, catalogId: run.catalogId, ops });
        return true;
      },
      setSceneState: (run, key, value) => { if (game.isCurrentScene(run)) { (game.scene().state ??= {})[key] = clone(value); game.emitSceneEvent("scene-state", { key, value: clone(value) }); } },
      advanceSceneCycle: (run, key, cycle) => {
        if (!game.isCurrentScene(run)) return;
        const state = game.scene().state ??= {};
        state[key] = cycle[(cycle.indexOf(state[key]) + 1) % cycle.length];
        game.emitSceneEvent("scene-state", { key, value: state[key] });
      },
      /** Take the declared zone's marker, if it is still here; the last one taken changes the scene. */
      claimZoneMarker: (run, key) => {
        const state = game.scene().state ??= {};
        const markers = Array.isArray(state[key]) ? state[key] : [];
        if (!game.isCurrentScene(run) || !markers.includes(run.ctx.zone)) return false;
        state[key] = markers.filter((zone) => zone !== run.ctx.zone);
        game.emitSceneEvent("scene-state", { key, value: [...state[key]] });
        if (!state[key].length) game.requestSceneChange();
        return true;
      },
      /** The declared zones of this player's first Attack cards against the event's target this turn and scene entry,
       * up to and including this one; null once `max` are recorded (a later Attack card is not part of the sequence). */
      recordAttackSequence: (run, key, max) => {
        const sequences = game.scene().sequences ??= {};
        const id = `${key}|${run.actorId}|${run.bindings?.fighters?.target ?? ""}|${game.round}:${game.turns}`;
        const zones = sequences[id] ??= [];
        if (zones.length >= max || !run.ctx.zone) return null;
        zones.push(run.ctx.zone);
        return [...zones];
      },
      sceneSpeed: (run, amount) => { if (game.isCurrentScene(run)) { const speed = game.scene().speed ??= {}; speed[run.actorId] = (speed[run.actorId] ?? 0) + amount; } },
      speed: (id) => (seat(id) ? game.currentSpeed(seat(id)) : 0),
      /** A fighter's Speed as the event's Attack was declared (the scene's record of it), or undefined. */
      speedAtDeclaration: (run, id) => (run.ctx.declaredSpeeds ?? game.sceneAttack(run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId)?.speeds)?.[id],
      /** Does an Armor equipped to this fighter cover the zone? */
      armorCovers: (id, zone) => Boolean(zone) && (seat(id)?.equipment ?? []).some((card) => game.armorZones(card).includes(zone)),
      /** A different Attack card this player played against that fighter earlier this Yell dealt no actual HP loss. */
      blockedEarlierThisYell: (run, targetId) => {
        const current = run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId;
        return (game.sp().yellStrikes?.[run.actorId] ?? []).some((strike) => strike.blocked && strike.targetId === targetId && strike.cardId !== current);
      },
      turnFact: (id, kind) => {
        const stats = seat(id)?.turnStats ?? {};
        if (kind === "drewInYell") return Boolean(game.sp().yellDraws?.[id]);
        if (kind === "playedKata") return (game.sp().played[id] ?? []).some(isKataCard);
        if (kind === "usedConsumable") return Boolean(stats.usedConsumableThisTurn) && id === game.activePlayer;
        if (kind === "equipped") return Boolean(stats.equippedThisTurn) && id === game.activePlayer;
        return false;
      },
      canGainStatus: (id, name) => {
        const player = seat(id);
        if (!player || player.hp <= 0) return false;
        const canonical = statusName(game.statusRules, name);
        return game.host().statusApplicable(id, canonical) && game.statusStacks(player, canonical) < (game.statusRules.caps[canonical] ?? Infinity);
      },
      /** The follow-up once for each player in turn, each as its own actor (their choices queue in that order). */
      forEachPlayer: (run, ops) => {
        const location = game.currentLocation;
        for (const player of game.scenePlayers()) {
          const outcome = runOps({ host: game.host(), actorId: player.id, sourceId: run.sourceId, catalogId: run.catalogId, ctx: game.sceneContext(player, location, run.ctx.locationEvent), actionKey: game.sp().action, trigger: run.trigger }, ops);
          if (!outcome.done) game.queueProgramChoice(outcome.continuation);
        }
      },
      lookAtTop: (id, amount) => {
        // The deck draws from its end: the top card is the last one.
        const player = seat(id);
        const seen = player.deck.slice(-amount).reverse();
        player.spLooked = seen;
        return seen;
      },
      settleLook: (id, seenIds, takenIds, remainder) => {
        const player = seat(id);
        const seen = seenIds.map((instanceId) => player.deck.find((card) => card.instanceId === instanceId)).filter(Boolean);
        player.deck = player.deck.filter((card) => !seen.includes(card));
        const taken = seen.filter((card) => takenIds.includes(card.instanceId));
        const rest = seen.filter((card) => !takenIds.includes(card.instanceId));
        player.hand.push(...taken);
        if (remainder?.destination === "splitTopBottom") {
          const top = rest.filter((card) => remainder.top.includes(card.instanceId));
          player.deck.unshift(...rest.filter((card) => !top.includes(card)));
          player.deck.push(...top.reverse());
        } else if (remainder === "deckBottom") player.deck.unshift(...rest);
        else if (remainder === "discard") player.discard.push(...rest);
        else player.deck.push(...rest.reverse());
        player.spLooked = null;
      },
      spendTempo: (id) => { seat(id).tempo = false; },
      tempoSpent: (id) => Boolean(game.tableOptions.tempo) && !seat(id)?.tempo,
      statusSnapshot: (id) => Object.fromEntries(statusesOf(game.sp().ledger, id).map((token) => [token.name, token.stacks])),
      isReserved: (instanceId) => (game.sp().reserved ?? []).includes(instanceId),
      reserve: (run, ids) => { game.sp().reserved = [...(game.sp().reserved ?? []), ...ids]; game.emit({ type: "cards-revealed", player: run.actorId, cards: ids.map((id) => game.cardByInstance(run.actorId, id)?.catalogId ?? id), source: run.catalogId }); },
      findCard: (id, instanceId) => game.findInstance(seat(id), instanceId),
      moveCard: (run, ownerId, instanceId, from, to) => {
        const owner = seat(ownerId);
        const zones = from === "source" ? ["played", "discard", "hand"] : from === "play" ? ["played"] : [from];
        for (const zone of zones) {
          const index = (owner[zone] ?? []).findIndex((card) => card.instanceId === instanceId);
          if (index < 0) continue;
          const [card] = owner[zone].splice(index, 1);
          if (to === "sourceEscrow") game.sp().escrow.push({ player: ownerId, card });
          else if (to === "deckBottom") owner.deck.unshift(card);
          else owner.deck.push(card); // the deck draws from its end: that end is the top
          return;
        }
      },
      equipment: (id) => seat(id)?.equipment ?? [],
      /** A Learned Combo's choice of your own cards: from the piles it prints, the ones its filter accepts. */
      selectableCards: (run, options) => {
        const player = seat(run.actorId);
        const piles = selectPiles(options.from).map((pile) => SELECT_ZONES[pile]);
        const cards = piles.flatMap((pile) => (player[pile] ?? []).filter((card) => pile !== "played" || !player.equipment.includes(card)));
        const enabling = run.ctx?.defenseCard?.instanceId;
        return cards.filter((card) => cardSelectAccepts(card, options.filter, { ...game.selectFacts(player, card), enablingDefense: Boolean(enabling) && card.instanceId === enabling }));
      },
      /** The chosen cards, wherever they are among your own piles, to Destroyed, your hand, your discard pile, or the top
       * or bottom of your deck. A Weapon leaving play takes back the ATK it gave a strike in progress. */
      moveBoundCards: (run, ids, to) => {
        const player = seat(run.actorId);
        for (const instanceId of ids) {
          const card = game.findInstance(player, instanceId);
          if (!card) continue;
          if (player.equipment.includes(card)) game.withdrawContribution(run, card);
          if (to === "destroyed") game.destroyCard(player, card);
          else if (to === "discard") game.discardCard(player, card);
          else if (to === "hand") game.moveCard(player, card, "hand");
          else { game.removeFromPlayerZones(player, card); if (to === "deckBottom") player.deck.unshift(card); else player.deck.push(card); }
        }
      },
      /** "Your next Kata this turn grants N bonus Focus" (one at a time: copies do not stack). */
      nextKataBonus: (run, focus) => { game.sp().kataBonus[run.actorId] = { focus, sourceId: run.sourceId }; },
      focus: (id) => seat(id)?.focus ?? 0,
      spendFocus: (id, amount) => { const player = seat(id); if (!player || player.focus < amount) return false; player.focus -= amount; return true; },
      /** A Weapon's printed Attack Bonus: the amount its program contributes while equipped. */
      printedWeaponBonus: (catalogId) => {
        const op = plainProgram(game.data.secondPrinting.programs.get(catalogId) ?? [])?.find((entry) => entry.options?.handler === "paperfu.weaponContribution");
        return Number(op?.options?.amount) || 0;
      },
      addNextAttackRider: (run, rider) => { game.sp().riders.push({ player: run.actorId, sourceId: run.sourceId, ...rider }); },
      addNextDefenseGuard: (run, guard) => { (game.sp().defenseRiders ??= []).push({ player: run.actorId, sourceId: run.sourceId, guard }); },
      /** Did this Attack card (by instance), played by this player this Yell, cost that fighter HP? */
      hitTargetThisYell: (id, cardId, targetId) => (game.sp().yellStrikes?.[id] ?? []).some((strike) => strike.cardId === cardId && strike.targetId === targetId && !strike.blocked),
      /** Spend Tempo for Guard "instead of its normal benefit": when the normal benefit applies anyway (Tempo held and
       * unspent), only the difference is added; otherwise the Tempo is spent here. Returns the Guard to add. */
      spendTempoForGuard: (run, guard) => {
        const player = seat(run.actorId);
        if (!player?.tempo) return 0;
        const attacker = game.opponentOf(player);
        const normal = game.hasTempoAdvantage(player, attacker) ? game.tempoAmount(player, attacker, "guard") : 0;
        if (!normal) player.tempo = false;
        return guard - normal;
      },
      reversalAvailable: (id) => !seat(id)?.reversalUsedThisRound && !game.restricted(id, "normalReversal"),
      spendReversal: (id) => { seat(id).reversalUsedThisRound = true; },
      guardStamp: (run, zone, guard) => { game.sp().guardStamps.push({ player: run.actorId, zone, guard }); },
      /** Move the card itself (wherever it went after resolving) to the bottom of its owner's deck. */
      moveSourceTo: (run, destination) => {
        const player = seat(run.actorId);
        const zone = ["played", "discard", "hand"].find((name) => player[name].some((card) => card.instanceId === run.sourceId));
        if (!zone || zone === destination) return false;
        const card = player[zone].find((entry) => entry.instanceId === run.sourceId);
        player[zone].splice(player[zone].indexOf(card), 1);
        if (destination === "hand") player.hand.push(card); else player.deck.unshift(card);
        return true;
      },
      /** An equipped Weapon back to its owner's hand, keeping its instance and condition; how many Hands it took. */
      returnWeaponToHand: (run, instanceId) => {
        const player = seat(run.actorId);
        const card = player.equipment.find((entry) => entry.instanceId === instanceId);
        if (!card) return 0;
        const hands = game.handsOccupiedBy(card);
        game.returnEquipmentToHand(player, card);
        return hands;
      },
      /** Hold effects for the incoming strike a Reaction answered: when it is Blocked, or once it has resolved. */
      deferToStrike: (run, event, ops) => {
        const attackId = run.ctx.attackCard?.instanceId;
        if (!attackId) return false;
        game.sp().deferred.push({ player: run.actorId, attackId, event, ops: structuredClone(ops), sourceId: run.sourceId, catalogId: run.catalogId });
        return true;
      },
      /** Set a card (from hand or the play area) aside face down until a later moment: after the next Hide draw, or the
       * next Initiate. A bonus Focus rides along for a card played on that next turn. */
      setAside: (run, instanceId, release, bonusFocus = 0, onReturn = null) => {
        const player = seat(run.actorId);
        // A played Defense has already gone to the discard pile by the time its after-strike effects run.
        const zone = ["hand", "played", "discard"].find((name) => player[name].some((card) => card.instanceId === instanceId));
        if (!zone) return false;
        const card = player[zone].find((entry) => entry.instanceId === instanceId);
        player[zone].splice(player[zone].indexOf(card), 1);
        game.sp().escrow.push({ player: player.id, card, release, ...(bonusFocus ? { bonusFocus } : {}), ...(onReturn ? { onReturn: structuredClone(onReturn), catalogId: run.catalogId } : {}) });
        return true;
      },
      /** Set these cards aside together until a later moment; when they come back, the player keeps `keep` of them in
       * hand and discards the rest. */
      reserveGroup: (run, ids, release, keep) => {
        const player = seat(run.actorId);
        const group = `${run.catalogId}:${game.sp().action}:${ids.join(",")}`;
        for (const instanceId of ids) {
          const card = game.findInstance(player, instanceId);
          if (!card) continue;
          game.removeFromPlayerZones(player, card);
          game.sp().escrow.push({ player: player.id, card, release, group, keep, catalogId: run.catalogId, sourceId: run.sourceId });
        }
      },
      statusName: (name) => { try { return statusName(game.statusRules, name); } catch { return name; } },
      /** "If this strike would deal exactly N after all other prevention, prevent it": read where the strike's damage is final. */
      preventExactStrikeDamage: (run, exact) => { if (game.sp().attack) game.sp().attack.preventExact = exact; },
      revealCards: (run, ids) => game.emit({ type: "cards-revealed", player: run.actorId, cards: ids.map((id) => game.findInstance(seat(run.actorId), id)?.catalogId ?? game.lookedCard(seat(run.actorId), id)?.catalogId ?? id), source: run.catalogId }),
      blockedAttacksThisTurn: (id) => (seat(id)?.played ?? []).filter((card) => (game.sp().blockedAttacks[id] ?? []).includes(card.instanceId)),
      whollyBlockedAttacksThisTurn: (id) => (seat(id)?.played ?? []).filter((card) => (game.sp().whollyBlocked?.[id] ?? []).includes(card.instanceId)),
      returnPlayedToHand: (id, ids) => { const player = seat(id); for (const instanceId of ids) { const card = player.played.find((entry) => entry.instanceId === instanceId); if (card && !player.equipment.includes(card)) { player.played.splice(player.played.indexOf(card), 1); player.hand.push(card); } } },
      blockingDefenses: (id) => game.sp().blockingDefenses[id] ?? [],
      registerDiscount: (run, discount) => {
        if (discount.notStacking && game.sp().discounts.some((entry) => entry.player === run.actorId && entry.catalogId === run.catalogId)) return;
        game.sp().discounts.push({ ...discount, player: run.actorId, catalogId: run.catalogId, sourceId: run.sourceId });
      },
      handAtDeclaration: (id) => game.sp().declaredHand[id] ?? null,
      /** The hand of the run's Attack's target as that Attack was declared (its current hand when none was recorded). */
      targetHandAtDeclaration: (run) => {
        const id = run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId;
        const recorded = id ? game.sp().declaredTargetHand?.[id] : undefined;
        const target = run.bindings?.fighters?.target ?? game.opponentOf(seat(run.actorId))?.id;
        return recorded ?? seat(target)?.hand.length ?? 0;
      },
      /** Has this player begun a turn this round (its own Initiate has come, or is in progress)? */
      turnBegunThisRound: (id) => { const at = game.turnOrder.indexOf(id); return game.phase !== "Honor" && at >= 0 && at <= game.turnOrderPosition; },
      cleansedThisTurn: (id) => Boolean(game.sp().cleansed[id]),
      /** Exhausted, unbroken equipped items. */
      exhaustedItems: (id, type) => (seat(id)?.equipment ?? []).filter((card) => game.equipmentIsExhausted(seat(id), card) && !game.wear.isBroken(game, card) && (!type || card.subtype === type || card.designType === type)),
      /** Ready an exhausted item: its condition and its use limits stay as they are. The scene hears an actual ready once
       * the action is over. */
      readyItem: (id, instanceId) => {
        const card = seat(id)?.equipment.find((entry) => entry.instanceId === instanceId);
        if (!card || !game.equipmentIsExhausted(seat(id), card)) return;
        game.setEquipmentReady(seat(id), card, true);
        game.queueSceneEvent("equipmentReadied", seat(id), { eventCard: card, changedExhaustedToReady: true });
      },
      /** Ready, unbroken equipped items of a type (any type when none is named). */
      readyItems: (id, type, hands) => (seat(id)?.equipment ?? []).filter((card) => !game.equipmentIsExhausted(seat(id), card) && !game.wear.isBroken(game, card) && (!type || card.subtype === type || card.designType === type) && (hands === undefined || game.handsOccupiedBy(card) === hands)),
      /** Exhaust a chosen item as a cost; a "qualifying use" wears it like any use. */
      exhaustItem: (run, instanceId, wears) => {
        const player = seat(run.actorId);
        const card = player.equipment.find((entry) => entry.instanceId === instanceId);
        if (!card || game.equipmentIsExhausted(player, card)) return false;
        game.setEquipmentReady(player, card, false);
        if (wears) game.markUse(player, card);
        game.queueSceneEvent("equipmentExhaust", player, { eventCard: card, paidCost: true });
        return true;
      },
      revealHand: (run, ids) => game.emit({ type: "cards-revealed", player: run.actorId, cards: ids.map((id) => game.cardByInstance(run.actorId, id)?.catalogId ?? id), source: run.catalogId }),
      attackFacts: (id) => seat(id)?.comboFacts?.turnAttacks ?? [],
      blocksThisRound: (id) => seat(id)?.comboFacts?.roundBlocks ?? [],
      /** Whether applying a status now would take (Laminate's reapplication lock refuses it). */
      statusApplicable: (id, name) => statusName(game.statusRules, name) !== "Laminate" || game.sp().ledger.honor >= (game.sp().ledger.seats[id]?.laminateLockedUntilHonor ?? 0),
      returnToHand: (id, ids) => { const player = seat(id); for (const instanceId of ids) { const card = player.discard.find((entry) => entry.instanceId === instanceId); if (card) { player.discard.splice(player.discard.indexOf(card), 1); player.hand.push(card); } } },
      freeHands: (id) => game.freeHands(seat(id)),
      promotedThisTurn: (id) => game.sp().promoted?.[id] === `${game.round}:${game.turns}`,
      canEquipFromHand: (id, instanceId) => game.canEquipFromHand(seat(id), seat(id)?.hand.find((card) => card.instanceId === instanceId)),
      /** The ways this hand card can be equipped: the equipped cards each would replace (none when it fits). */
      equipWays: (id, instanceId) => {
        const player = seat(id);
        const card = player?.hand.find((entry) => entry.instanceId === instanceId);
        return card ? game.equipReplacementOptions(player, card).map((ids) => ({ replace: ids, names: ids.map((replaced) => game.findInstance(player, replaced)?.name ?? replaced) })) : [];
      },
      /** Equip a hand card as a normal hand equip (its printed Focus, its equip effects; the replaced cards go first). */
      equipFromHand: (run, instanceId, replaceCardIds = []) => {
        const player = seat(run.actorId);
        const card = player.hand.find((entry) => entry.instanceId === instanceId);
        return Boolean(card) && game.canEquipFromHand(player, card) && game.resolvePlayedCard(player, card, { replaceCardIds }) !== null;
      },
      returnEquipmentToHand: (run, instanceId) => { const player = seat(run.actorId); const card = player.equipment.find((entry) => entry.instanceId === instanceId); if (card) { game.withdrawContribution(run, card); game.returnEquipmentToHand(player, card); } },
      marketCards: () => [...game.market],
      attackUsedBinding: (run, key) => (game.sp().attackBindings?.[run.ctx.attackCard?.instanceId ?? run.ctx.attackCardId] ?? []).includes(key),
      /** Discard an equipped item as a payment (what it gave the current strike is taken back first). */
      discardEquipment: (run, instanceId) => {
        const player = seat(run.actorId);
        const card = player.equipment.find((entry) => entry.instanceId === instanceId);
        if (!card) return;
        game.withdrawContribution(run, card);
        game.discardCard(player, card);
      },
      replaceMarketCard: (run, instanceId) => game.replaceRevealedCard(seat(run.actorId), { kind: "market", cardId: instanceId }),
      /** A completed purchase spends the Location discount it was priced with (purchaseDiscount, purchasePrice); the log
       * names it when it lowered that price. */
      notePurchaseDiscount: (run, discount) => {
        const at = (run.ctx.sceneDiscounts ?? []).indexOf(discount.bind ?? null);
        if (at >= 0) game.emitSceneEvent("scene-discount", { player: run.actorId, amount: run.ctx.sceneDiscountSavings?.[at] ?? discount.amount, card: run.ctx.eventCard?.catalogId ?? null });
      },
      occupiedHands: (id) => game.handsOccupied(seat(id)),
      /** A strike procedure (engine/effects/strike-procedures.mjs): the game performs it. */
      performProcedure: (run, options) => performStrikeProcedure(game, run, options),
      /** "The target's controller ...": these operations run as that fighter's controller. */
      actAsFighter: (run, fighterId, ops) => game.actAsFighter(run, fighterId, ops),
      attacksThisTurn: (id) => seat(id)?.comboFacts?.turnAttacks?.length ?? 0,
      hitSinceOwnHide: (id) => Boolean(game.sp().hitSinceHide[id]),
      playedThisTurn: (id, exceptId) => (game.sp().played[id] ?? []).filter((card) => card.instanceId !== exceptId),
      yellFact: (id, kind) => {
        const stats = seat(id)?.turnStats ?? {};
        if (kind === "completedActualAttackThisYell") return Boolean(stats.attacked);
        if (kind === "completedConsumableUseThisYell") return (stats.consumableCount ?? 0) > 0;
        return false;
      },
      restrictActions: (run, options) => { game.sp().restrictions.push({ player: run.actorId, actions: [...options.actions], expires: options.expires, release: options.releaseEvent ?? null, source: run.catalogId, round: game.round }); },
      registerFiniteEffect: (run, options, ops) => {
        // "Only 1 such delivery from this card may be pending": one per controller and catalog entry.
        if (options.maxPending && game.sp().finite.filter((entry) => entry.player === run.actorId && entry.catalogId === run.catalogId && entry.event === options.event).length >= options.maxPending) return;
        game.sp().finite.push({ player: run.actorId, event: options.event, expires: options.expires, ops: structuredClone(ops), sourceId: run.sourceId, catalogId: run.catalogId });
      },
      moveFromHand: (id, ids, destination) => {
        const player = seat(id);
        for (const instanceId of ids) {
          const card = player.hand.find((entry) => entry.instanceId === instanceId);
          if (!card) continue;
          if (destination === "discard") { game.discardCard(player, card); continue; }
          if (destination === "Destroyed") { game.destroyCard(player, card); continue; }
          player.hand.splice(player.hand.indexOf(card), 1);
          // The deck draws from its end: the top is the end of the array.
          if (destination === "deckTop") player.deck.push(card); else player.deck.unshift(card);
        }
      },
      repair: (run, amount, options) => game.wear.repair(game, seat(run.actorId), amount, options),
      /** Learned Combos: the fighters a Combo may choose, the Attacks it may play, and that play. */
      targetableOpponents: (id) => game.legalTargets(seat(id)).filter((target) => game.isOpponent(seat(id), target)).map((target) => target.id),
      fighterName: (id) => seat(id)?.character?.name ?? seat(id)?.name ?? `Player ${id + 1}`,
      comboAttackCandidates: (run, filter, targetId, flags) => game.comboAttackCandidates(run.actorId, filter, targetId, flags),
      playComboAttack: (run, cardId, play) => game.playComboAttack(run, cardId, play),
      replayZones: (run, cardId, options) => game.replayZones(run.actorId, cardId, options),
      replayComboAttack: (run, cardId, play) => game.replayComboAttack(run, cardId, play),
      freeHands: (id) => (seat(id) ? game.freeHands(seat(id)) : 0),
      opposingEquipment: (run, ownerId, filter) => game.opposingEquipment(ownerId, filter),
      returnOpposingEquipment: (run, ownerId, ids) => game.returnOpposingEquipment(ownerId, ids),
      discardOpposingEquipment: (run, ownerId, ids) => game.discardOpposingEquipment(ownerId, ids),
      /** The fighter's own equipped cards of a type covering a zone ("your Armor covering that zone"). */
      ownEquipmentCovering: (id, filter, zone) => (seat(id)?.equipment ?? []).filter((card) => actualCardType(card) === filter.actualType && (!filter.coversStrikeZone || game.armorZones(card).includes(zone))),
      comboDefenseCandidates: (run, options) => game.comboDefenseCandidates(run.actorId, run.ctx.defenseWindow, options),
      commitComboDefense: (run, defenseId, commit) => game.commitComboDefense(run, defenseId, commit),
      procurementLegal: (run, oldId, newId) => game.procurementLegal(run.actorId, oldId, newId),
      procurementSwap: (run, oldId, newId) => game.procurementSwap(run, oldId, newId),
    };
  }

  // ---------- State ----------

  getState() {
    const state = super.getState();
    state.edition = "second-printing";
    for (const player of state.players) {
      player.speed = this.currentSpeed(this.players[player.id]);
      player.knownCombos = this.knownCombos(this.players[player.id]).map((card) => card.catalogId);
      player.momentum = this.momentum(this.players[player.id]);
      player.statuses = [...(player.statuses ?? []), ...statusesOf(this.sp().ledger, player.id).map((token) => ({ id: `status:${token.name}`, action: token.name, amount: token.stacks, ...(token.zone ? { zone: token.zone } : {}) }))];
    }
    return state;
  }

  checkInvariants() {
    const failures = super.checkInvariants();
    for (const player of this.players) for (const token of statusesOf(this.sp().ledger, player.id)) if (token.stacks < 1 || token.stacks > this.statusRules.caps[token.name]) failures.push(`Invalid ${token.name} stacks`);
    return failures;
  }
}

// ---------- Wear policies ----------
// Durability is a house rule: the table's effective definition picks one of these two policies (SecondPrintingGame.wear).
// Neither holds a game or any state of its own: item wear lives in the game's sp() record, so a cloned or saved game
// carries it.

/** The quality key an item wears by (engine/durability.mjs), or null for an item that never wears (Gear). */
const wearQuality = (card) => QUALITY[card.quality] ?? null;

/** Durability on: Weapons and Armor wear with each qualifying use and may break (today's seeded combat-v3 rule). */
const ITEM_WEAR = Object.freeze({
  itemState(game, card) {
    const quality = wearQuality(card);
    if (!quality) return null;
    return game.sp().items[card.instanceId] ??= createDurabilityState({ instanceId: card.instanceId, quality, zone: "Equipped" });
  },
  markUse(game, player, card) { if (this.itemState(game, card)) game.sp().used[card.instanceId] = player.id; },
  /** Each item used in the action just resolved wears once and may break: one d100 from the game's RNG per item. */
  settle(game) {
    const used = game.sp().used;
    game.sp().used = {};
    for (const [instanceId, playerId] of Object.entries(used)) {
      const player = game.players[playerId];
      const card = player.equipment.find((entry) => entry.instanceId === instanceId);
      const state = game.sp().items[instanceId];
      if (!card || !state || state.broken) continue;
      const settled = settleDurabilityUse(state, { actionId: `action-${game.sp().action}`, qualifies: true, effectResolved: true }, () => 1 + Math.floor(game.rng.next() * 100));
      game.sp().items[instanceId] = settled.state;
      if (settled.transition?.broke) {
        player.equipment = player.equipment.filter((entry) => entry !== card);
        game.destroyCard(player, card);
        game.emit({ type: "equipment-broke", player: player.id, card: card.catalogId });
        game.withdrawOfferFrom(card);
      }
    }
  },
  isBroken(game, card) { return Boolean(game.sp().items[card.instanceId]?.broken); },
  /** Restore condition to the first worn, unbroken item of the named types; the condition it had, or undefined. */
  repair(game, player, amount, options) {
    const types = options.types ?? ["Weapon", "Defense Equipment"];
    const target = player.equipment.find((card) => types.includes(card.subtype) && game.sp().items[card.instanceId] && !game.sp().items[card.instanceId].broken);
    if (!target) return undefined;
    const state = game.sp().items[target.instanceId];
    game.sp().items[target.instanceId] = Object.freeze({ ...state, condition: Math.min(options.cap ?? 100, state.condition + amount) });
    return state.condition;
  },
});

/** Durability off (the default): items last the whole match. No wear state, no d100, no break. */
const PERMANENT_ITEMS = Object.freeze({
  markUse() {},
  settle() {},
  isBroken() { return false; },
  /** Nothing is worn, so nothing is repaired. */
  repair() { return undefined; },
});

/** A Kata, the starter Katas included (they print subtype "Starter" and a Kata tag). */
const isKataCard = (card) => Boolean(card) && (card.subtype === "Kata" || card.designType === "Kata" || (card.subtype === "Starter" && Boolean(card.tags?.includes("Kata"))));

/** Statuses that help their fighter: removing one is not "removing a negative status". */
export const POSITIVE_STATUSES = new Set(["Barrier", "Rush Order"]);
