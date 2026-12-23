// Turns canonical engine state into what the mat shows: phase labels, status chips, the latest
// combat receipt, fight-log lines and decision prompts. Presentation only: no rules live here.
import type { EngineCard } from "./clash-engine.ts";
import { sessionCard, type CardNameSource } from "./session-card-name.ts";
import arenaEffectsJson from "../../content/experimental/status-effects.json" with { type: "json" };
import type { EngineAction, EngineGame, EnginePending, EngineSeat, EngineStatus } from "./engine-session.ts";
import { previewAttack, previewDefense } from "../../engine/preview.mjs";
import { cloneGame } from "../../engine/game-clone.mjs";
import { softFailure } from "../platform/soft-failure.ts";
const ARENA_EFFECTS = arenaEffectsJson.effects as { id: string; name: string; durationUnit?: string }[];

/** A step of the Upgrade desk: the Market and the Belt Check. */
export type DeskView = "market" | "belt";

export type MatPhase = "player-initiate" | "player-yell" | "player-ascend" | "defense-window" | "reversal-window" | "ai-ready";

export type Exchange = {
  key: string; attacker: number; defender: number; attackCard: EngineCard | null; defenseCard: EngineCard | null;
  zone: string | null; attack: number; block: number; damage: number; reversal: boolean; notes: string[];
};

/** A card by catalog ID, in the printing the game deals (app/mat/session-card-name.ts). */
const cardIn = (game: EngineGame, catalogId: unknown) => sessionCard(game as unknown as CardNameSource, catalogId);

/** The mat's phase vocabulary (its CSS keys) for the human seat. */
export function matPhase(game: EngineGame, human: number): MatPhase {
  const pending = game.pendingChoice;
  if (pending?.playerId === human) return pending.kind === "reversal" ? "reversal-window" : "defense-window";
  if (game.activePlayer !== human || game.winner !== null) return "ai-ready";
  if (game.phase === "Initiate") return "player-initiate";
  if (game.phase === "Yell") return "player-yell";
  if (game.phase === "Ascend" || game.phase === "Hide") return "player-ascend";
  return "ai-ready";
}

/** Open choices that answer the other seat's move. Every other kind is a decision your own card asked for. */
const REACTION_KINDS = new Set(["defense", "reaction", "reversal", "incoming-attack-choice"]);
/** Whether the open choice is one your own card asked for (Wild Swing's pick), not a reaction to the other seat. */
export function isOwnChoice(game: EngineGame): boolean {
  const kind = game.pendingChoice?.kind;
  return Boolean(kind) && !REACTION_KINDS.has(String(kind));
}

/** The numbers on the fighter panel: the totals from the loadout ledger, so ATK includes Weapons and SPD every modifier. */
export function seatStats(game: EngineGame, seat: EngineSeat) {
  const ledger = loadoutLedger(game, seat);
  return { atk: ledger.atk.total, def: seat.def + game.statusValue(seat, "modifyDefense"), speed: ledger.speed.total };
}

type LedgerPart = { label: string; value: number; detail?: string };
export type LedgerLine = { total: number; parts: LedgerPart[] };
type LedgerEngine = EngineGame & {
  weaponAttackBonus?: (seat: EngineSeat, context: object) => number;
  printedArmorDefense?: (seat: EngineSeat, zone: string) => number;
  currentSpeed?: (seat: EngineSeat) => number;
  staticEquipmentSpeed?: (card: EngineCard) => { modifier: number; floor: number };
  applyPassiveEquipment?: (seat: EngineSeat, opponent: EngineSeat, context: object) => { attackPowerModifier?: number; defenseModifier?: number; armorDefense?: number };
};
type PassiveTotals = { attack: number; armor: Record<string, number>; defense: Record<string, number> };

/**
 * What the Equipment's always-on ("passive") effects add, per zone, exactly as combat computes it. Evaluating an
 * effect can mark it used, so this runs on a private copy of the game and the real table is never touched.
 */
function passiveEquipmentTotals(game: EngineGame, seat: EngineSeat): PassiveTotals {
  const none: PassiveTotals = { attack: 0, armor: { High: 0, Mid: 0, Low: 0 }, defense: { High: 0, Mid: 0, Low: 0 } };
  if (!seat.equipment.length || typeof (game as LedgerEngine).applyPassiveEquipment !== "function") return none;
  try {
    const seatIndex = game.players.indexOf(seat);
    const attempt = () => {
      const copy = cloneGame(game) as LedgerEngine;
      const own = copy.players[seatIndex];
      const opponent = copy.players.find((player) => player !== own) ?? own;
      return { copy, own, opponent };
    };
    const attackRun = attempt();
    const attack = attackRun.copy.applyPassiveEquipment!(attackRun.own, attackRun.opponent, { opponent: attackRun.opponent, attacking: true }).attackPowerModifier ?? 0;
    const totals: PassiveTotals = { attack, armor: {}, defense: {} };
    for (const zone of ["High", "Mid", "Low"]) {
      const run = attempt();
      const result = run.copy.applyPassiveEquipment!(run.own, run.opponent, { opponent: run.opponent, zone, defensePlayed: false });
      totals.armor[zone] = result.armorDefense ?? 0;
      totals.defense[zone] = result.defenseModifier ?? 0;
    }
    return totals;
  } catch (error) { softFailure("mat-view-totals", error);
    return none;
  }
}
const num = (value: unknown) => Number.parseInt(String(value ?? 0), 10) || 0;

/**
 * Where every number on a fighter comes from: printed fighter stat, Belt bonus, Equipment, active effects. Every
 * line sums to the engine's own total; whatever the parts do not explain is shown as "Other effects", so nothing is
 * hidden. ATK is the Attack Power before the Attack card's own Power; DEF is per zone because Armor covers zones.
 */
export function loadoutLedger(game: EngineGame, seat: EngineSeat, { equipmentEffects = false } = {}) {
  const engine = game as LedgerEngine;
  const passive = equipmentEffects ? passiveEquipmentTotals(game, seat) : null;
  const fighter = seat.character as EngineCard;
  const belt = (seat as EngineSeat & { beltBonus?: { atk: number; def: number; speed: number } }).beltBonus ?? { atk: 0, def: 0, speed: 0 };
  const weapons = seat.equipment.filter((card) => card.subtype === "Weapon");
  const printedWeapons = weapons.reduce((total, card) => total + num(card.stats?.["Attack Bonus"]), 0);
  const weaponTotal = engine.weaponAttackBonus ? engine.weaponAttackBonus(seat, {}) : printedWeapons;
  const line = (total: number, parts: LedgerPart[]): LedgerLine => {
    const shown = parts.filter((part) => part.value !== 0 || part.label === "Fighter");
    const rest = total - shown.reduce((sum, part) => sum + part.value, 0);
    return { total, parts: rest ? [...shown, { label: "Other effects", value: rest }] : shown };
  };
  const atkEffects = game.statusValue(seat, "modifyAttackPower");
  const atk = line(seat.atk + weaponTotal + atkEffects + (passive?.attack ?? 0), [
    { label: "Fighter", value: num(fighter.stats?.ATK) },
    { label: "Belt", value: belt.atk },
    ...weapons.map((card) => ({ label: card.name, value: num(card.stats?.["Attack Bonus"]), detail: "Weapon" })),
    { label: "Location on Weapons", value: weaponTotal - printedWeapons },
    { label: "Equipment effects", value: passive?.attack ?? 0 },
    { label: "Active effects", value: atkEffects },
  ]);
  const defEffects = game.statusValue(seat, "modifyDefense");
  const def = Object.fromEntries(["High", "Mid", "Low"].map((zone) => {
    const armor = (engine.printedArmorDefense ? engine.printedArmorDefense(seat, zone) : 0) + (passive?.armor[zone] ?? 0);
    const gear = passive?.defense[zone] ?? 0;
    return [zone, line(seat.def + armor + gear + defEffects, [
      { label: "Fighter", value: num(fighter.stats?.DEF) },
      { label: "Belt", value: belt.def },
      { label: "Armor", value: armor },
      { label: "Equipment effects", value: gear },
      { label: "Active effects", value: defEffects },
    ])];
  })) as Record<"High" | "Mid" | "Low", LedgerLine>;
  const equipmentSpeed = seat.equipment.reduce((total, card) => total + (engine.staticEquipmentSpeed?.(card).modifier ?? 0), 0);
  const speedEffects = game.statusValue(seat, "modifySpeed") + (seat.tempSpeed ?? 0);
  const speed = line(engine.currentSpeed ? engine.currentSpeed(seat) : seat.speed + (seat.tempSpeed ?? 0), [
    { label: "Fighter", value: num(fighter.stats?.Speed) },
    { label: "Belt", value: belt.speed },
    { label: "Equipment", value: equipmentSpeed },
    { label: "Active effects", value: speedEffects },
  ]);
  return { atk, def, speed, effects: statusLabels(seat, game) };
}

const DURATION_LABEL: Record<string, string> = {
  nextAttack: "next Attack", nextDefense: "next Defense", nextIncomingAttack: "next incoming Attack", endOfTurn: "this turn",
  endOfRound: "this round", nextHonor: "until Honor", nextTurn: "next turn", nextPurchase: "next purchase", whileEquipped: "while equipped", game: "this game", turn: "this turn",
};
const STATUS_LABEL: Record<string, (amount: number, value: unknown) => string> = {
  modifyAttackPower: (amount) => `${signed(amount)} Attack Power`,
  modifyDefense: (amount) => `${signed(amount)} DEF`,
  modifyGuard: (amount) => `${signed(amount)} Guard`,
  modifyCost: (amount) => `${signed(amount)} cost`,
  preventDamage: (amount) => `Prevent ${amount}`,
  piercing: (amount) => `Pierce ${amount}`,
  restrictAttack: () => "Cannot attack",
  restrictReaction: () => "No Reactions",
  restrictConsumable: () => "No Consumables",
  restrictWeapon: () => "No Weapons",
  untargetable: () => "Untargetable",
  nextAttackZone: (_amount, value) => `Next Attack: ${String(value ?? "zone")}`,
  kataFocusBonus: (amount) => `+${amount} Focus from Kata`,
  tempoLocked: () => "Tempo locked",
};
/** Each status's badge on a phone strip: a word or two that keeps what tells it apart ("Tempo lock", "No Weapons",
 *  "ATK +2"), never a cut word. The full label (above, with its duration) is in the strip's names and in Stats. */
const STATUS_SHORT: Record<string, (amount: number, value: unknown) => string> = {
  modifyAttackPower: (amount) => `ATK ${signed(amount)}`,
  modifyDefense: (amount) => `DEF ${signed(amount)}`,
  modifyGuard: (amount) => `Guard ${signed(amount)}`,
  modifyCost: (amount) => `Cost ${signed(amount)}`,
  preventDamage: (amount) => `Prevent ${amount}`,
  piercing: (amount) => `Pierce ${amount}`,
  restrictAttack: () => "No attacks",
  restrictReaction: () => "No Reactions",
  restrictConsumable: () => "No Consumables",
  restrictWeapon: () => "No Weapons",
  untargetable: () => "Untargetable",
  nextAttackZone: (_amount, value) => `Next: ${String(value ?? "zone")}`,
  kataFocusBonus: (amount) => `Kata +${amount}`,
  tempoLocked: () => "Tempo lock",
};
const signed = (amount: number) => `${amount >= 0 ? "+" : ""}${amount}`;
const humanize = (value: string) => value.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/^./, (letter) => letter.toUpperCase());

/**
 * A seat's chips. "Tempo ready" shows only on a fighter who holds unspent Tempo this round (the engine deals it at Honor
 * to whoever goes first); with the game, it names a bigger bonus ("Tempo +2 ready") when a Speed lead grows it.
 */
export function statusLabels(seat: EngineSeat, game?: EngineGame, limit = 6): string[] {
  return statusChips(seat, game, limit).map((chip) => chip.full);
}

/** A seat's chips as pairs: the full label (with its duration) and its badge for a phone strip. */
export type StatusChip = { full: string; short: string };
export function statusChips(seat: EngineSeat, game?: EngineGame, limit = 6): StatusChip[] {
  const chips: StatusChip[] = (seat.statuses ?? []).map((status: EngineStatus) => {
    const amount = Number(status.amount ?? 0);
    const label = STATUS_LABEL[status.action]?.(amount, status.value) ?? humanize(status.action);
    const duration = status.duration ? DURATION_LABEL[status.duration] : null;
    return { full: duration ? `${label} · ${duration}` : label, short: STATUS_SHORT[status.action]?.(amount, status.value) ?? humanize(status.action) };
  });
  // Status effects read as ordinary status chips: Second Printing statuses arrive by the ids of the retired v1.7
  // draft, with their own names (Crumpled, Laminate) and no round count.
  for (const entry of seat.arena?.effects ?? []) {
    const rule = ARENA_EFFECTS.find((effect) => effect.id === entry.id);
    const named = `${entry.name ?? rule?.name ?? entry.id}${entry.stacks > 1 ? ` ×${entry.stacks}` : ""}`;
    chips.push({ full: `${named}${entry.turns !== null ? ` · ${entry.turns} ${rule?.durationUnit === "ownTurns" ? "turn" : "rd"}` : ""}`, short: named });
  }
  if (seat.tempo) chips.unshift(tempoChip(seat, game));
  const seen = new Set<string>();
  return chips.filter((chip) => !seen.has(chip.full) && seen.add(chip.full)).slice(0, limit);
}

/** Tempo's chip: its size against the opposing fighter, named only when it is more than +1. */
function tempoChip(seat: EngineSeat, game?: EngineGame): StatusChip {
  const team = (fighter: EngineSeat) => (fighter as EngineSeat & { team?: number }).team ?? fighter.id;
  const opposing = game?.players.find((other) => team(other) !== team(seat) && !other.eliminated && game.turnOrder.includes(other.id));
  const size = opposing && game?.tempoAmount ? game.tempoAmount(seat, opposing, "attack") : 1;
  return size > 1 ? { full: `Tempo +${size} ready`, short: `Tempo +${size}` } : { full: "Tempo ready", short: "Tempo" };
}

/** Whether a chip is the Tempo chip (any size). */
export const isTempoChip = (label: string) => /^Tempo (\+\d+ )?ready$/.test(label);

/** Who goes first this round between two seats, and why: the order Honor locked and the Speeds it read. */
type FirstSeat = { firstId: number; name: string; reason: string; spoken: string };
export function goesFirst(game: EngineGame, me: number, them: number): FirstSeat | null {
  const firstId = (game.turnOrder ?? []).find((id) => id === me || id === them);
  const speeds = game.turnOrderSpeeds;
  if (firstId === undefined || !speeds) return null;
  const otherId = firstId === me ? them : me;
  const [lead, trail] = [speeds[firstId], speeds[otherId]];
  if (!Number.isFinite(lead) || !Number.isFinite(trail)) return null;
  const first = game.players[firstId], other = game.players[otherId];
  const name = first.isBoss ? "The Boss" : firstId === me ? "You" : fighterShortName(first);
  const goes = firstId === me && !first.isBoss ? "go first" : "goes first";
  if (lead !== trail) return { firstId, name, reason: `Speed ${lead} vs ${trail}`, spoken: `${name} ${goes} this round: Speed ${lead} against ${trail}.` };
  // A player wins a Speed tie against a Boss; between players the first seat passes round by round.
  const reason = other.isBoss ? "Speed tied: players go before a Boss" : "Speed tied: first seat alternates";
  return { firstId, name, reason, spoken: `${name} ${goes} this round. ${reason}, at ${lead}.` };
}

const fighterShortName = (seat: EngineSeat) => String((seat.character as { name?: string })?.name ?? "Fighter").split(",")[0];

/** The most recent attack, as a receipt for the combat stage. */
export function latestExchange(game: EngineGame): Exchange | null {
  for (let index = game.events.length - 1; index >= 0; index -= 1) {
    const event = game.events[index];
    if (event.type !== "attack") continue;
    const breakdown = event.breakdown as { attackParts?: { label: string; value: number }[]; blockParts?: { label: string; value: number }[] } | undefined;
    const notes = [...(breakdown?.attackParts ?? []), ...(breakdown?.blockParts ?? [])].filter((part) => part.value).map((part) => `${part.label} ${signed(part.value)}`);
    return {
      key: `${index}`, attacker: Number(event.attacker), defender: Number(event.defender),
      attackCard: cardIn(game, event.card), defenseCard: cardIn(game, event.defense),
      zone: typeof event.zone === "string" ? event.zone : null, attack: Number(event.attack), block: Number(event.block), damage: Number(event.damage),
      reversal: Boolean(event.reversal), notes,
    };
  }
  return null;
}

/** The card an opponent has declared against you while you decide how to respond. */
export function incomingAttack(game: EngineGame, human: number): EngineCard | null {
  const pending = game.pendingChoice;
  if (!pending || pending.playerId !== human || pending.attackerId === undefined || !pending.cardId) return null;
  const attacker = game.players[pending.attackerId];
  return [...attacker.hand, ...attacker.played].find((card) => card.instanceId === pending.cardId) ?? null;
}

const CHOICE_TITLE: Record<string, string> = {
  escalation: "Escalated to HR", "boss-break-call": "Coach's call", defense: "Defend or take the hit", reaction: "Play a Reaction?", "denied-attack": "DENIED: pay or cancel", "status-reward": "Choose your payout", "card-boxed": "Card returned to the box", reversal: "Reversal window", "attack-zone": "Declare the zone",
  "card-movement": "Choose a card", "cycle-discard-draw": "Discard to draw?", "field-prep": "Field Prep: redraw a card?", "deck-look": "Choose from the revealed cards",
  "discard-or-destroy": "Discard or destroy", "equipment-toggle": "Choose Equipment", "hit-choice": "Choose the hit effect",
  "incoming-attack-choice": "Answer the incoming Attack", "zone-choice": "Choose a zone", structured: "Resolve the printed effect",
  "sp-declare-use": "Use an item as you attack?", "combo-window": "Use a Combo?", "sp-costed-purchase": "Pay for the purchase",
};

/** The option prefixes of a window's answers that are not a hand card, with the kicker each is shown under. */
const WINDOW_ANSWER_KINDS: { prefix: string; kicker: string }[] = [
  // An Equipment's activation that answers the window.
  { prefix: "activate:", kicker: "Equipment" },
  // A Learned Combo that makes this Reversal ("Reversal with <Combo>", Second Printing).
  { prefix: "combo:", kicker: "Learned Combo" },
];
type WindowAnswer = { id: string; kicker: string; label: string; title?: string };

/** A Defense, Reaction or Reversal window's answers besides the hand cards, each named by the card it uses. */
export function windowAnswers(game: EngineGame, pending: EnginePending | null): WindowAnswer[] {
  return (pending?.options ?? []).flatMap((option) => {
    const kind = WINDOW_ANSWER_KINDS.find((entry) => option.id.startsWith(entry.prefix));
    if (!kind) return [];
    const card = findInstance(game, option.id.slice(kind.prefix.length));
    return [{ id: option.id, kicker: kind.kicker, label: option.label, title: card?.rulesText ?? undefined }];
  });
}

export function choiceTitle(pending: EnginePending) {
  // Learned Combos (Second Printing): a Belt promotion's draft, a Breakthrough, and the Combo forgotten to make room.
  if (pending.kind === "combo-draft") return (pending as { source?: string }).source === "breakthrough" ? "Breakthrough!" : "Promotion: learn a Combo";
  if (pending.kind === "combo-forget") return "Make room for the new Combo";
  return CHOICE_TITLE[pending.kind] ?? "Your decision";
}

export function choicePrompt(game: EngineGame, pending: EnginePending, human: number) {
  const incoming = incomingAttack(game, human);
  const attacker = pending.attackerId !== undefined ? game.players[pending.attackerId]?.character.name : null;
  if (pending.kind === "defense") return `${attacker ?? "Your opponent"} attacks ${pending.zone ? `${pending.zone} ` : ""}with ${incoming?.name ?? "an Attack"}. Play a Defense that covers that zone, or take the hit.`;
  if (pending.kind === "reaction" && pending.window === "after-block") return "You blocked it. You may play a Reaction that works after a Block, or pass.";
  if (pending.kind === "reaction") return `${attacker ?? "Your opponent"} declared ${incoming?.name ?? "an Attack"}. You may play a Reaction before choosing a Defense.`;
  if (pending.kind === "reversal") return "You blocked it. Strike back with a Reversal Attack, or let the moment pass.";
  if (pending.kind === "attack-zone") return "This Attack can go High, Mid or Low. Choose where it lands.";
  if (pending.kind === "zone-choice") return "Choose a zone for this effect.";
  if (typeof pending.prompt === "string") return pending.prompt;
  const source = typeof pending.sourceCardId === "string" ? findInstance(game, pending.sourceCardId)?.name : null;
  return source ? `${source} asks you to choose.` : "Choose one option.";
}

/**
 * A Combo offer as one sheet (Second Printing): the Combos on offer and, when the player already knows the most they
 * may, the known Combos one of them replaces. `answer` turns a pick into what the engine takes: a draft's option id, or
 * a standing Breakthrough's action. `decline` is the "no thanks" answer, if any.
 */
export type ComboOfferSheet<Answer> = { offers: EngineCard[]; forget: EngineCard[]; answer: (offerId: string, forgetId: string | null) => Answer | null; decline: { label: string; answer: Answer } | null };

const uniqueCards = (game: EngineGame, ids: (string | undefined)[]) => [...new Set(ids.filter((id): id is string => Boolean(id)))].map((id) => findInstance(game, id)).filter((card): card is EngineCard => Boolean(card));

/** A Belt promotion's draft (a pending "combo-draft"): one sheet, with what to forget on it when the player is full. */
export function draftSheet(game: EngineGame, pending: EnginePending): ComboOfferSheet<string> {
  const learn = pending.options.filter((option) => option.cardId);
  const keep = pending.options.find((option) => !option.cardId);
  return {
    offers: uniqueCards(game, learn.map((option) => option.cardId)),
    forget: uniqueCards(game, learn.map((option) => option.forgetId)),
    answer: (offerId, forgetId) => learn.find((option) => option.cardId === offerId && (option.forgetId ?? null) === forgetId)?.id ?? null,
    decline: keep ? { label: keep.label, answer: keep.id } : null,
  };
}

/** A quiet Breakthrough standing beside the mat (legal "answer-combo-offer" actions), or null when none stands. */
export function standingOfferSheet(game: EngineGame, legal: EngineAction[]): ComboOfferSheet<EngineAction> | null {
  const answers = legal.filter((action) => action.type === "answer-combo-offer");
  const learn = answers.filter((action) => !action.decline);
  const decline = answers.find((action) => action.decline);
  if (!learn.length) return null;
  return {
    offers: uniqueCards(game, learn.map((action) => action.cardId)),
    forget: uniqueCards(game, learn.map((action) => action.forgetId)),
    answer: (offerId, forgetId) => learn.find((action) => action.cardId === offerId && (action.forgetId ?? null) === forgetId) ?? null,
    decline: decline ? { label: "Not this match", answer: decline } : null,
  };
}

/** The Learned Combos a fighter knows (engine/combos/learned-combos.mjs), oldest first. */
export function knownCombos(game: EngineGame, seat: EngineSeat): EngineCard[] {
  return game.knownCombos?.(seat) ?? [];
}

/** The Upgrade desk's steps, in order: Buy, then Belt. Combos are learned by the Belt draft and by Breakthrough. */
export const ASCEND_STATIONS: readonly DeskView[] = Object.freeze(["market", "belt"]);

/** How many Combos a fighter may know at once (the rules' known.max), or 0 at a table without Combo learning. */
export const comboLimit = (game: EngineGame) => game.comboRules?.known.max ?? 0;

/**
 * The mat's Combos chip: known Combos of the slots the rules allow, and Momentum of the meter's cap, live from the
 * engine ("Combos 1/2 · Momentum 50/100"). Null at a table without Combo learning.
 */
export function comboChip(game: EngineGame, seat: EngineSeat): { known: number; slots: number; momentum: number; cap: number; text: string; label: string } | null {
  const meter = momentumMeter(game, seat);
  if (!meter) return null;
  const known = knownCombos(game, seat).length;
  const slots = comboLimit(game);
  return {
    known, slots, momentum: meter.value, cap: meter.cap,
    text: `Combos ${known}/${slots} · Momentum ${meter.value}/${meter.cap}`,
    label: `Known Combos: ${known} of ${slots} learned, Momentum ${meter.value} of ${meter.cap}. Open the list.`,
  };
}

/** What a Belt promotion pays in Combos, from the rules' draft (comboLearningRules().draft), or null without one. */
export function promotionComboReward(game: EngineGame): string | null {
  const offers = game.comboRules?.draft?.offers;
  return offers ? `Promotion: draft a Combo (choose 1 of ${offers})` : null;
}

const COMBO_WINDOW_WORDS: Record<string, string> = {
  ownYell: "Your Yell",
  ownAscend: "Your Ascend",
  afterBlock: "Right after your Defense Blocks",
  reversal: "As your Reversal",
  defenseCommit: "As you commit a Defense",
};

/** When a Learned Combo may be used, in words (its printed window, as the engine reads it). */
export function comboWindowText(card: EngineCard): string {
  const window = (card as { comboWindow?: { kind?: string; defenseTag?: string; blockZone?: string } }).comboWindow;
  const words = COMBO_WINDOW_WORDS[window?.kind ?? "ownYell"] ?? "Your Yell";
  const detail = window?.defenseTag ? ` (${window.defenseTag})` : window?.blockZone ? ` (a ${window.blockZone} Block)` : "";
  return `${words}${detail}`;
}

/** A fighter's Momentum meter (Second Printing Combo learning), or null at a table without one. */
export function momentumMeter(game: EngineGame, seat: EngineSeat): { value: number; cap: number; ready: boolean } | null {
  if (!game.comboRules || !game.momentum) return null;
  const value = game.momentum(seat);
  const costs = knownCombos(game, seat).map((card) => Number((card as { stats?: Record<string, string> }).stats?.Momentum ?? 0));
  return { value, cap: game.comboRules.momentum.cap, ready: costs.length > 0 && costs.some((cost) => value >= cost) };
}

export function findInstance(game: EngineGame, instanceId: string): EngineCard | null {
  const combo = game.comboCard?.(instanceId);
  if (combo) return combo;
  for (const seat of game.players) {
    for (const zone of [seat.hand, seat.played, seat.equipment, seat.deck, seat.discard, seat.destroyed ?? []]) {
      const card = zone.find((entry) => entry.instanceId === instanceId);
      if (card) return card;
    }
  }
  return game.market.find((card) => card.instanceId === instanceId) ?? null;
}

// ---- Live damage previews ------------------------------------------------------------------
// "What would this card do right now?", read from the engine's own combat numbers (engine/preview.mjs)
// and worded for the hand and the combat stage. Nothing here decides a rule.

export type PreviewTone = "hit" | "stopped" | "lethal" | "avoided";
export type PreviewLine = {
  /** Whose HP it concerns: the opponent for an Attack, you for a Defense or Reaction. */
  whose: "opponent" | "you";
  tone: PreviewTone;
  /** Damage this would deal to that fighter. */
  amount: number;
  /** Total ATK before the defender's block, when an incoming strike resolves in the preview. */
  attackTotal?: number;
  /** Short badge text, e.g. "4 dmg" or "You take 0". */
  headline: string;
  /** The numbers behind it, e.g. "6 ATK vs 2 DEF". */
  detail: string;
  /** Labelled contributions, e.g. "Card +3 · ATK +2 · Tempo +1 vs Guard +2 · DEF +3". */
  breakdown: string;
  hpBefore: number | null;
  hpAfter: number | null;
  /** Any-zone Attacks: damage in each zone, best first. */
  zones?: { zone: string; amount: number }[];
  zone?: string | null;
};
type MatPreviews = {
  /** Keyed by the hand card's instanceId. */
  byCard: Record<string, PreviewLine>;
  /** While a strike is incoming: what taking it leaves you with. */
  takeTheHit: PreviewLine | null;
};

type Part = { label: string; value: number };
const partsText = (parts: Part[] = []) => parts.map((part) => `${part.label} ${part.value > 0 ? "+" : ""}${part.value}`).join(" · ");

function breakdownText(strike: { attackParts?: Part[]; blockParts?: Part[]; prevented?: number; lastStand?: number; status?: { bonus?: number } }) {
  const attack = partsText(strike.attackParts);
  const block = partsText(strike.blockParts);
  const prevented = strike.prevented ? ` · prevents ${strike.prevented}` : "";
  // Crumpled and a Laminate tear add damage after the Defense (engine noteStatusDamage), so the line still adds up.
  const statusBonus = strike.status?.bonus ? ` · statuses +${strike.status.bonus} damage` : "";
  // Last Stand's saved damage is its own line, never counted as damage the Defense prevented.
  const lastStand = strike.lastStand ? ` · Last Stand saves ${strike.lastStand}` : "";
  return `${attack || "no Attack"} vs ${block || "no Defense"}${prevented}${statusBonus}${lastStand}`;
}

function attackLine(preview: any): PreviewLine {
  const amount = Number(preview.damage ?? 0);
  const tone: PreviewTone = preview.lethal ? "lethal" : amount > 0 ? "hit" : "stopped";
  const zones = preview.byZone?.map((entry: any) => ({ zone: String(entry.zone), amount: Number(entry.damage) })).sort((left: any, right: any) => right.amount - left.amount);
  return {
    whose: "opponent", tone, amount,
    headline: preview.lethal ? `${amount} dmg · K.O.!` : amount > 0 ? `${amount} dmg` : "0 dmg",
    detail: preview.resolved ? `${preview.attack} ATK vs ${preview.block} DEF if unblocked` : "Resolves with a choice",
    breakdown: breakdownText(preview),
    hpBefore: preview.targetHp ?? null, hpAfter: preview.targetHpAfter ?? null,
    zones, zone: preview.zone ?? null,
  };
}

function defenseLine(option: any, isPass: boolean): PreviewLine {
  const amount = Number(option.damage ?? 0);
  const tone: PreviewTone = option.lethal ? "lethal" : option.avoided ? "avoided" : amount > 0 ? "hit" : "stopped";
  const headline = option.lethal ? `You take ${amount} · K.O.!` : option.avoided ? "Strike avoided" : amount > 0 ? `You take ${amount}` : isPass ? "You take 0" : "Blocked · take 0";
  return {
    whose: "you", tone, amount, headline,
    attackTotal: option.resolved && Number.isFinite(option.attack) ? option.attack : undefined,
    detail: option.resolved ? `${option.attack} ATK vs ${option.block} DEF` : "The Attack does not land",
    breakdown: option.resolved ? breakdownText(option) : "",
    hpBefore: option.hp ?? null, hpAfter: option.hpAfter ?? null,
  };
}

/** Previews for the human seat: Attack cards during their Yell, every answer during a Reaction or Defense window. */
export function livePreviews(game: EngineGame, human: number, targetId?: number): MatPreviews {
  const empty: MatPreviews = { byCard: {}, takeTheHit: null };
  if (game.winner !== null) return empty;
  try {
    const pending = game.pendingChoice;
    if (pending?.playerId === human && (pending.kind === "defense" || pending.kind === "reaction")) {
      const preview = previewDefense(game, human);
      if (!preview) return empty;
      const byCard: Record<string, PreviewLine> = {};
      for (const option of preview.options as any[]) if (option.optionId !== "pass") byCard[option.optionId] = defenseLine(option, false);
      return { byCard, takeTheHit: preview.takeTheHit ? defenseLine(preview.takeTheHit, true) : null };
    }
    if (pending || game.activePlayer !== human || game.phase !== "Yell") return empty;
    const byCard: Record<string, PreviewLine> = {};
    for (const action of game.getLegalActions(human)) {
      if (action.type !== "play-attack" || !action.cardId) continue;
      const preview = previewAttack(game, human, action.cardId, { targetId });
      if (preview) byCard[action.cardId] = attackLine(preview);
    }
    return { byCard, takeTheHit: null };
  } catch (error) { softFailure("mat-view-damage-by-card", error);
    return empty;
  }
}
