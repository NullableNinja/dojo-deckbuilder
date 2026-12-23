// The fight log: the engine's event log as the plain sentences the mat lists, newest first ("You hit Kenji with Basic
// Jab for 3."). One line-maker per event type in EVENT_LINES; an event type without one stays out of the log.
// Presentation only: it reads what the engine logged and decides nothing.
import type { EngineEvent, EngineGame } from "./engine-session.ts";
import { sessionCard, type CardNameSource } from "./session-card-name.ts";
import whyWords from "../../content/why-chips.json" with { type: "json" };

export function fightLog(game: EngineGame, human: number, limit = 32): string[] {
  return fightLogEntries(game, human, limit).map((entry) => entry.line);
}

/**
 * One fight-log line with where it sits in the engine's event log (`at`), the event type it came from (`kind`), and
 * whose choices it records (`seats`: the striker of an attack and a defender who played a Defense; the player of
 * anything else; none for the table's own events), so the mat can mark the plays Auto made for you
 * (app/mat/auto-battle-controls.ts).
 */
export type FightLogEntry = { at: number; line: string; kind: string; seats: number[] };

/** The words a log line is built from, seen from the human seat ("You hit" / "Kenji hits"). */
type LogWords = {
  human: number;
  name: (seat: unknown) => string;
  possessive: (seat: unknown) => string;
  /** The possessive that starts a sentence: "Your" / "Kenji's". */
  Possessive: (seat: unknown) => string;
  verb: (seat: unknown, you: string, other: string) => string;
  cardName: (catalogId: unknown) => string;
  placeName: (event: EngineEvent) => string;
};

function logWords(game: EngineGame, human: number): LogWords {
  const name = (id: unknown) => typeof id === "number" && game.players[id] ? (id === human ? "You" : game.players[id].character.name) : "Someone";
  const possessive = (id: unknown) => id === human ? "your" : `${name(id)}'s`;
  // A card by catalog ID, in the printing the game deals (app/mat/session-card-name.ts).
  const cardName = (catalogId: unknown) => sessionCard(game as unknown as CardNameSource, catalogId)?.name ?? (typeof catalogId === "string" ? catalogId : "a card");
  return {
    human, name, possessive, cardName,
    Possessive: (id) => possessive(id).replace(/^./, (letter) => letter.toUpperCase()),
    verb: (id, you, other) => id === human ? you : other,
    // A Second Printing Location shares its catalog ID with a First Printing one, so its events carry its own name.
    placeName: (event) => typeof event.name === "string" ? event.name : cardName(event.location),
  };
}

/** How each logged event type reads in the fight log; null leaves that event out. */
const EVENT_LINES: Record<string, (event: EngineEvent, w: LogWords) => string | null> = {
  "attack": (event, w) => Number(event.damage) > 0
    ? `${w.name(event.attacker)} ${w.verb(event.attacker, "hit", "hits")} ${w.name(event.defender)} with ${w.cardName(event.card)} for ${event.damage}. Attack ${event.attack} vs Defense ${event.block}.`
    : `${w.name(event.defender)} ${w.verb(event.defender, "block", "blocks")} ${w.possessive(event.attacker)} ${w.cardName(event.card)}${event.defense ? ` with ${w.cardName(event.defense)}` : ""}. Attack ${event.attack} vs Defense ${event.block}.`,
  "knockout": (event, w) => `K.O.! ${w.name(event.player)} ${w.verb(event.player, "are", "is")} down.`,
  // Tag Team and Free-for-All: who comes in, who is out, and whom a player names as their target.
  "tag": (event, w) => `${w.name(event.player)} ${w.verb(event.player, "tag", "tags")} in ${w.cardName(event.character)}.`,
  "replacement": (event, w) => `${w.cardName(event.character)} ${w.verb(event.player, "steps in for you", "steps in")}.`,
  "elimination": (event, w) => `${w.name(event.player)} ${w.verb(event.player, "are", "is")} out of the match.`,
  "target": (event, w) => `${w.name(event.player)} ${w.verb(event.player, "target", "targets")} ${w.name(event.target)}.`,
  "promotion": (event, w) => `${w.name(event.player)} ${w.verb(event.player, "promote", "promotes")} to ${event.belt} Belt.`,
  "belt-exam": (event, w) => `${w.name(event.player)} ${w.verb(event.player, "complete", "completes")} a Belt Exam.`,
  "scene-change": (event, w) => `Scene Change: ${w.placeName(event)}.`,
  "location-used": (event, w) => `${w.name(event.player)} ${w.verb(event.player, "use", "uses")} the scene: ${w.placeName(event)}.`,
  "scene-exit-requested": () => "The scene is wrapping up: it changes once this action is done.",
  "scene-state": (event, w) => sceneStateLine(w.placeName(event), event.value, event.key),
  // A choice each player made for the scene, revealed together ("each player secretly chooses a zone").
  "scene-choices": (event, w) => sceneChoicesLine(w.placeName(event), event.values, w.name),
  "scene-collected": (event, w) => Array.isArray(event.values) ? `${w.placeName(event)}: Hits so far in ${event.values.join(", ")}.` : null,
  "purchase": (event, w) => `${w.name(event.player)} ${w.verb(event.player, "buy", "buys")} ${w.cardName(event.card)} for ${event.cost} Focus.`,
  // What Gold Stars bought (engine/seat-upgrades.mjs): a Personnel Track perk firing, a refined copy bought.
  "perk": (event, w) => perkLine(event, w),
  // A Signature Move landing: the Attack that spent the bonus (engine game-base takeStatuses, a status's `announce`).
  // Field Prep (a card under the deck for a fresh draw) and Read the Room (the opponent's likeliest opening Attack).
  "field-prep": (event, w) => `Field Prep: ${w.name(event.player)} ${w.verb(event.player, "redraw", "redraws")} a card.`,
  "perk-read": (event, w) => event.card ? `Read the Room: ${w.name(event.opponent)} will likely open with ${w.cardName(event.card)}${event.zone ? ` (${event.zone})` : ""}.` : `Read the Room: ${w.name(event.opponent)} has no Attack in hand.`,
  "perk-landed": (event, w) => event.action === "signatureMove" ? `Signature Move! ${w.Possessive(event.player)} Attack lands with +${event.amount} Attack Power.` : null,
  "refined": (event, w) => `${w.Possessive(event.player)} ${w.cardName(event.card)} is refined: +${event.amount} ${event.stat}.`,
  "combo-learned": (event, w) => `${w.name(event.player)} ${w.verb(event.player, "learn", "learns")} ${w.cardName(event.combo)}.`,
  // A quiet Breakthrough: the offer waits as a chip beside the mat; an unanswered one lapses.
  "combo-breakthrough": (event, w) => event.standing ? `Breakthrough! ${w.name(event.player)} ${w.verb(event.player, "find", "finds")} ${w.cardName((event.offers as string[])[0])}${event.player === w.human ? ": open the chip to learn it" : ""}.` : null,
  "combo-offer-lapsed": (event, w) => `${w.Possessive(event.player)} Breakthrough offer for ${w.cardName(event.combo)} lapses.`,
  "combo-completed": (event, w) => `Combo! ${w.Possessive(event.player)} ${w.cardName(event.combo)} fires.`,
  "defense-practice": (event, w) => `${w.name(event.player)} ${w.verb(event.player, "practice", "practices")} ${w.cardName(event.card)} for ${event.focus} Focus.`,
  "bad-habit-focus": (event, w) => `${w.name(event.player)} ${w.verb(event.player, "cash", "cashes")} in a Bad Habit for ${event.focus} Focus.`,
  "equipment-broke": (event, w) => `Snap! ${w.Possessive(event.player)} ${w.cardName(event.card)} breaks and goes to Scrap.`,
  "card-destroyed": (event, w) => `${w.Possessive(event.player)} ${w.cardName(event.card)} is destroyed.`,
  "training-stripe-awarded": (event, w) => `${w.name(event.player)} ${w.verb(event.player, "earn", "earns")} a Training Stripe.`,
  // Boss Blitz: a Boss falls before the last stage and the whole team heals (owner decision Dec 21).
  "boss-stage-heal": (event) => `Between stages: your team heals up to ${event.amount}.`,
  "boss-stage-patch": (event) => `Coach's call: ${event.name ?? "your fighter"} is back in at ${event.hp} HP; everyone else heals up to ${event.othersHeal}.`,
  "training-stripe-spent": (event, w) => `${w.name(event.player)} ${w.verb(event.player, "spend", "spends")} a Training Stripe to heal.`,
  "victory": (event, w) => `${w.name(event.player)} ${w.verb(event.player, "win", "wins")}.`,
  // A deck shuffle (docs/deck-shuffle.md): the opening deal stays quiet; a refill or an effect gets a line.
  "shuffle": (event, w) => shuffleLine(event, w.name(event.player), w.possessive(event.player), event.player === w.human),
  "card-boxed": (event, w) => `${w.Possessive(event.player)} ${w.cardName(event.card)} is used up and returns to the box.`,
  "reaction": (event, w) => `${w.name(event.player)} ${w.verb(event.player, "react", "reacts")} with ${w.cardName(event.card)}.`,
  "attack-spent": (event, w) => `${w.Possessive(event.attacker)} ${w.cardName(event.card)} finds nobody there: ${w.name(event.defender)} ${w.verb(event.defender, "are", "is")} untargetable.`,
  "unsupported-effect": (event, w) => `${w.cardName(event.card)}: part of this effect is not automated yet.`,
  "cards-revealed": (event, w) => `${w.cardName(event.source)}: ${w.name(event.player)} ${w.verb(event.player, "reveal", "reveals")} ${revealedList((Array.isArray(event.cards) ? event.cards : []).map(w.cardName))}.`,
  "scene-discount": (event, w) => `${w.placeName(event)}: ${w.possessive(event.player)} ${w.cardName(event.card)} costs ${event.amount} less Focus.`,
  "equipment-returned": (event, w) => `${w.name(event.player)} ${w.verb(event.player, "take", "takes")} ${w.cardName(event.card)} back to hand.`,
  // A Learned Combo that replays an Attack or commits a Defense, and Armor a Combo's Hit knocks off a fighter.
  "combo-replay": (event, w) => `${w.cardName(event.combo)}: ${w.name(event.player)} ${w.verb(event.player, "replay", "replays")} ${w.cardName(event.card)} against ${w.name(event.target)}.`,
  // A bounded repeat's next strike, a bet marked and a Kata skipped at a Location (card unlocks wave 6).
  "repeat-strike": (event, w) => `${w.Possessive(event.player)} ${w.cardName(event.card)} strikes again (strike ${event.strike}).`,
  "scene-bet": (event, w) => `${w.placeName(event)}: ${w.name(event.player)} ${w.verb(event.player, "bet", "bets")} on ${w.cardName(event.card)}.`,
  "scene-kata-skipped": (event, w) => `${w.placeName(event)}: ${w.name(event.player)} ${w.verb(event.player, "skip", "skips")} the effect of ${w.cardName(event.card)} for bonus Focus.`,
  // A scene mark on a fighter, and an Attack's printed Focus traded for Flow: the mat says so (nothing else shows them).
  "scene-defense-mark": (event, w) => `${w.placeName(event)}: ${w.possessive(event.player)} fighter is marked; the next Defense they play gains +${event.guard} Guard.`,
  "scene-focus-replaced": (event, w) => `${w.placeName(event)}: ${w.possessive(event.player)} ${w.cardName(event.card)} makes no printed Focus; it gains Flow instead.`,
  "combo-defense": (event, w) => `${w.cardName(event.combo)}: ${w.name(event.player)} ${w.verb(event.player, "defend", "defends")} with ${w.cardName(event.card)}.`,
  "equipment-discarded": (event, w) => `${w.Possessive(event.player)} ${w.cardName(event.card)} is knocked off and discarded.`,
  "reveal-replaced": (event, w) => event.kind === "market" ? `${w.name(event.player)} ${w.verb(event.player, "discard", "discards")} ${w.cardName(event.card)} from the Market; its slot refills.` : null,
  "purchase-surcharge": (event, w) => `${w.cardName(event.card)}: ${w.possessive(event.player)} next paid Market purchase this round costs ${event.amount} more Focus.`,
  "fighter-restricted": (event, w) => restrictionLine(w.cardName(event.source), w.name(event.player), event.actions, event.expires),
  // Stapled says where it pins the next Attack (mat-clunky PR 3): nothing else on the mat says why Attacks lock.
  "status": (event, w) => event.kind === "applied" && event.status === "Stapled" && event.zone ? `${w.name(event.player)} ${w.verb(event.player, "are", "is")} Stapled to ${event.zone}: ${w.possessive(event.player)} next Attack must go ${event.zone}.` : null,
};

/** One event's fight-log line as the human seat reads it, or null for an event the log leaves out. */
export function fightLogLine(game: EngineGame, human: number, event: EngineEvent): string | null {
  return Object.hasOwn(EVENT_LINES, event.type) ? EVENT_LINES[event.type](event, logWords(game, human)) : null;
}

/** The fight log, newest first, as entries. */
export function fightLogEntries(game: EngineGame, human: number, limit = 32): FightLogEntry[] {
  const words = logWords(game, human);
  const entries: FightLogEntry[] = [];
  const from = Math.max(0, game.events.length - 160);
  game.events.slice(from).forEach((event, index) => {
    const line = Object.hasOwn(EVENT_LINES, event.type) ? EVENT_LINES[event.type](event, words) : null;
    if (line) entries.push({ at: from + index, line, kind: event.type, seats: choosersOf(event) });
  });
  return entries.slice(-limit).reverse();
}

/** The seats whose choices a logged event records: an attack's striker, and its defender when they played a Defense. */
function choosersOf(event: EngineEvent): number[] {
  // A shuffle is something the table does to a deck, never a choice Auto made.
  if (event.type === "shuffle") return [];
  const seats = event.type === "attack" ? [event.attacker, event.defense ? event.defender : null] : [event.player];
  return seats.filter((seat): seat is number => typeof seat === "number");
}

/** A Personnel Track perk firing (engine/seat-upgrades.mjs runPerkAbility), in the fight log's words. */
function perkLine(event: EngineEvent, w: LogWords): string | null {
  if (event.action === "surviveAtOne") return `Last Stand! ${w.name(event.player)} ${w.verb(event.player, "stay", "stays")} up at 1 HP.`;
  if (event.action === "heal") return `Second Wind: ${w.name(event.player)} ${w.verb(event.player, "heal", "heals")} ${event.amount}.`;
  if (event.action === "nextAttackPower") return `Personnel Track: ${w.Possessive(event.player)} next Attack gets +${event.amount} Attack Power.`;
  if (event.action === "nextDefenseGuard") return `Personnel Track: ${w.Possessive(event.player)} next Defense gets +${event.amount} Guard.`;
  if (event.action === "signatureMove") return `Personnel Track: ${w.Possessive(event.player)} Signature Move is ready. Their next Attack gets +${event.amount} Attack Power.`;
  if (event.action === "signatureFinisher") return `Personnel Track: ${w.Possessive(event.player)} Signature Finisher is ready. Their next Attack gets +${event.amount} Attack Power, unblockable while the opponent is at a third of their HP or less.`;
  return null;
}

/** A deck shuffle as the log says it: "Parry shuffles the discard pile back into the deck (18 cards)." */
export function shuffleLine(event: EngineEvent, who: string, whose: string, isYou: boolean): string | null {
  const count = Number(event.cards) || 0;
  const cards = `${count} card${count === 1 ? "" : "s"}`;
  if (event.reason === "refill") return isYou ? `You shuffle your discard pile back into your deck (${cards}).` : `${who} shuffles the discard pile back into the deck (${cards}).`;
  if (event.reason === "effect") return `${whose.replace(/^./, (letter) => letter.toUpperCase())} deck is shuffled (${cards}).`;
  return null;
}

/** What a restriction stops, as the log says it (engine restrictFighter and restrictActions actions). */
const RESTRICTED_ACTIONS: Record<string, string> = { normalReversal: "make a Reversal before the next Honor", voluntaryTag: "tag out at the next Initiate" };
/** A played card's ban on Attacks or Katas, in the hand's own words ("no more Attacks this Yell", content/why-chips.json `until`). */
const BANNED: Record<string, string> = { playAttack: "no more Attacks", playKata: "no Katas" };
const UNTIL = whyWords.until as Record<string, string>;
function restrictionLine(source: string, who: string, actions: unknown, expires?: unknown): string | null {
  const list = (Array.isArray(actions) ? actions : []).map(String);
  const banned = list.map((action) => BANNED[action]).filter(Boolean);
  if (banned.length) return `${source}: ${banned.join(" and ")} ${UNTIL[String(expires)] ?? UNTIL.other}${who === "You" ? "" : ` for ${who}`}.`;
  const stopped = list.map((action) => RESTRICTED_ACTIONS[action]).filter(Boolean);
  return stopped.length ? `${source}: ${who} cannot ${stopped.join(" or ")}.` : null;
}

/** Each player's revealed scene choice, in seat order ("you chose Low; Kenji chose High"). */
function sceneChoicesLine(place: string, values: unknown, name: (seat: unknown) => string): string | null {
  if (!values || typeof values !== "object") return null;
  const picks = Object.entries(values as Record<string, unknown>).map(([seat, value]) => `${name(Number(seat))} chose ${String(value)}`);
  return picks.length ? `${place}: ${picks.join("; ")}.` : null;
}

/** Revealed cards by name ("Center Guard, Basic Jab"), or an empty hand. */
function revealedList(names: string[]): string { return names.length ? names.join(", ") : "an empty hand"; }

/** A Location's scene value as the log reads it: a marked zone ("Mark Mid"), the zone markers still here, or how many of
 * its counters are left ("the puddle"). */
function sceneStateLine(place: string, value: unknown, key?: unknown): string | null {
  if (typeof value === "string") return `${place}: the mark is on ${value}.`;
  if (typeof value === "number") return `${place}: ${value ? `${value} ${String(key ?? "counter")} here` : `the ${String(key ?? "counter")} is used up`}.`;
  if (!Array.isArray(value)) return null;
  return value.length ? `${place}: markers still here: ${value.join(", ")}.` : `${place}: the last marker is taken.`;
}
