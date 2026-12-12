// The Ideas Lab's one door to the real engine (ideas-lab.html, dev only). Every prototype that shows a fight plays it
// here: a seeded EngineSession on the Second Printing, bots on every seat, run to the end. Nothing here decides a rule;
// the prototypes only read what the engine did (its seats and its event log).
import { EngineSession, type EngineEvent, type SessionSetup } from "../engine-session.ts";
import { withEdition } from "../editions.ts";
import secondPrinting from "../../content/editions/second-printing/cards.json" with { type: "json" };

export type LabCard = {
  catalogId: string; name: string; cardType: string; designType: string; rarity?: string; fpCost?: number | null;
  focusValue?: number | null; zone?: string | null; rulesText?: string; flavorText?: string | null; rail?: { label: string; value: string | number; role?: string }[];
  tags?: string[]; stats?: Record<string, string>; archetypes?: string[];
};

export const CATALOG = (secondPrinting as unknown as { cards: LabCard[] }).cards;
export const CARD_BY_ID = new Map(CATALOG.map((card) => [card.catalogId, card]));
export const FIGHTERS = CATALOG.filter((card) => card.designType === "Fighter");
/** Cards a player can own and deal into a deck: no Fighters, Bosses, Combos, Locations or Junk. */
export const DECK_CARDS = CATALOG.filter((card) => ["Attack", "Defense", "Kata", "Consumable", "Weapon", "Armor", "Gear", "Reaction Item"].includes(card.designType));

/** A card instance id ("DDB-…#9") or a Catalog ID, as its printed name. */
export const cardName = (id: string) => CARD_BY_ID.get(id.split("#")[0])?.name ?? id.split("#")[0];
export const shortName = (catalogId: string) => cardName(catalogId).split(",")[0];

/** A seeded pick that never touches Math.random: the same seed shows the same prototype every time. */
export function seededRng(seed: number) {
  let state = seed >>> 0 || 1;
  return () => { state ^= state << 13; state ^= state >>> 17; state ^= state << 5; return (state >>> 0) / 4294967296; };
}
export function pickSome<T>(list: readonly T[], count: number, seed: number): T[] {
  const rng = seededRng(seed);
  const pool = [...list];
  for (let i = pool.length - 1; i > 0; i -= 1) { const j = Math.floor(rng() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  return pool.slice(0, count);
}

export type BoutSeat = { name: string; catalogId: string; hp: number; maxHp: number };
export type Bout = {
  seed: number; winner: number | null; rounds: number; reason: string; seats: [BoutSeat, BoutSeat];
  events: EngineEvent[];
  /** Damage dealt by each seat in each round (index = round - 1). */
  damageByRound: [number[], number[]];
};

export type BoutOptions = {
  seed: number; fighters: [string, string];
  /** Extra cards shuffled into each seat's deck (a drafted deck), by Catalog ID. */
  decks?: [string[]?, string[]?];
  difficulty?: "student" | "certified" | "master";
  /** Anything else a position may set per seat (HP, max HP, Focus): the burdens of a Pay Grade. */
  seats?: [SeatTweak?, SeatTweak?];
  /** House rules from content/dojo-game.json tableOptions (ids only; the engine owns what they do). */
  houseRules?: string[];
};
export type SeatTweak = { hp?: number; maxHp?: number; focus?: number };

export function setupFor({ seed, fighters, decks, difficulty = "certified", seats: tweaks, houseRules = [] }: BoutOptions): SessionSetup {
  const table = withEdition({ tempo: true, locations: true, balancedMarket: true, houseRules }, "second-printing");
  const seats = [0, 1].map((seat) => ({ ...(decks?.[seat]?.length ? { deck: decks[seat] } : {}), ...(tweaks?.[seat] ?? {}) }));
  const position = seats.some((seat) => Object.keys(seat).length) ? { seats } : undefined;
  return { mode: "quick-duel", seed, fighters, humanSeats: [], rulesVersion: "ideas-lab", table, difficulty, edition: "second-printing", ...(position ? { position } : {}) } as SessionSetup;
}

export function newSession(options: BoutOptions, humanSeats: number[] = []) {
  return new EngineSession({ ...setupFor(options), humanSeats });
}

export function summarize(session: EngineSession): Bout {
  const { game } = session;
  const damageByRound: [number[], number[]] = [[], []];
  for (const event of game.events) {
    if (event.type !== "attack" || typeof event.damage !== "number") continue;
    const seat = Number(event.attacker) === 0 ? 0 : 1;
    const round = Math.max(1, Number(event.round) || 1);
    damageByRound[seat][round - 1] = (damageByRound[seat][round - 1] ?? 0) + event.damage;
  }
  const seats = game.players.slice(0, 2).map((seat) => ({ name: seat.character.name, catalogId: seat.character.catalogId, hp: seat.hp, maxHp: seat.maxHp })) as [BoutSeat, BoutSeat];
  return { seed: game.seed, winner: game.winner, rounds: game.round, reason: game.reason, seats, events: game.events, damageByRound };
}

const cache = new Map<string, Bout>();
/** Plays a whole bout bot-against-bot and remembers it (the lab replays the same seeds often). */
export function playBout(options: BoutOptions): Bout {
  const key = JSON.stringify(options);
  const known = cache.get(key);
  if (known) return known;
  const session = newSession(options);
  session.runToEnd(4000);
  const bout = summarize(session);
  cache.set(key, bout);
  return bout;
}

export const totalDamage = (bout: Bout, seat: 0 | 1) => bout.damageByRound[seat].reduce((sum, value) => sum + (value ?? 0), 0);
export const biggestHit = (bout: Bout, seat: 0 | 1) => Math.max(0, ...bout.events.filter((event) => event.type === "attack" && Number(event.attacker) === seat).map((event) => Number(event.damage) || 0));

export type RoundSnapshot = { round: number; hp: [number, number]; log: string[] };
/** The same bout, paused at the end of every round: both fighters' HP and what happened that round, in words. */
export function roundByRound(options: BoutOptions): { bout: Bout; rounds: RoundSnapshot[] } {
  const session = newSession(options);
  const { game } = session;
  const rounds: RoundSnapshot[] = [];
  let seen = 0;
  const names = game.players.map((seat) => seat.character.name.split(",")[0]);
  const close = () => {
    const log = game.events.slice(seen).flatMap((event) => describe(event, names));
    seen = game.events.length;
    rounds.push({ round: rounds.length + 1, hp: [game.players[0].hp, game.players[1].hp], log });
  };
  let round = game.round;
  for (let guard = 0; guard < 4000 && game.winner === null; guard += 1) {
    const before = game.events.length;
    session.stepBots(1);
    if (game.round !== round) { close(); round = game.round; }
    if (game.events.length === before && game.winner === null && session.waitingOn() === null) break;
  }
  close();
  return { bout: summarize(session), rounds };
}

/** One engine event as a line a player can read, or nothing for the bookkeeping ones. */
export function describe(event: EngineEvent, names: string[] = ["You", "They"]): string[] {
  const who = (seat: unknown) => names[Number(seat)] ?? `Seat ${Number(seat) + 1}`;
  switch (event.type) {
    case "attack": return [`${who(event.attacker)} hits with ${cardName(String(event.card))}${event.zone ? ` (${event.zone})` : ""}: ${event.damage} damage${event.defense ? `, ${cardName(String(event.defense))} blocks ${event.block}` : ""}.`];
    case "purchase": return [`${who(event.player)} buys ${cardName(String(event.card))} for ${event.cost} Focus.`];
    case "knockout": return ["K.O.!"];
    case "scene-change": return event.card ? [`The scene moves to ${cardName(String(event.card))}.`] : [];
    case "combo-completed": return [`${who(event.player)} lands a Combo.`];
    default: return [];
  }
}
