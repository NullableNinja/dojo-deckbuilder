// The Card Forge's sparring report: a quick, seeded check of a forged card's balance before (or after) it joins real
// matches. Certified bots play paired Second Printing Quick Duels (the card plays as its effect program): each seed
// once with the card guaranteed in the opening Market row and once without it, so the same deal shows what the card
// changed. The report gives the buy rate, how the buyer fared, what it did per play, and how printed cards of the same
// kind and cost fared in the Field Data (app/data/field-data-second-printing.json; scripts/measure/field-data.mjs), with a
// verdict: under, on or over budget. Bots, not people.
//
// Framework-free and deterministic: the study plays the card under one fixed sparring ID and seeds from its rules hash
// alone (no Math.random), so the same rules always get the same report, whoever made the card and whoever it was shared
// with. The browser runs it in a worker (app/forge/forge-sparring.worker.ts); Node tests it directly.
import cardsJson from "../data/cards.json" with { type: "json" };
import secondPrintingPack from "../../content/editions/second-printing/runtime.json" with { type: "json" };
import { FIELD_DATA } from "../cards/field-data-files.ts";
import { Rng } from "../../engine/rng.mjs";
import { customCardCost } from "../../engine/custom-cards.mjs";
import { FORGE_MENU } from "./card-forge.ts";
import { EngineSession } from "../mat/engine-session.ts";
import { withEdition } from "../play/editions.ts";
import { rulesHash } from "./forge-ledger.ts";

/** How far the buyer's win rate may sit from its printed peers' and still be on budget, with plenty of matches. */
const BUDGET_BAND = 0.12;
/** With few matches bought, chance alone moves a win rate a long way: the band is never narrower than two standard
 * errors of a coin-flip rate over that many matches, so a short study calls Over or Under only when the gap is clear. */
const NOISE_ERRORS = 2;
const MAX_ROUNDS_GUARD = 4000;
/** The ID every card spars under, so neither its binder uid nor its name changes the matches. */
const SPARRING_ID = "FORGE-SPARRING";

export type SparringSpec = { catalogId: string; name: string; kind: string; zone?: string; power?: number; effects: { id: string; amount: number }[] };
export type Verdict = "under" | "on" | "over";
type PeerFigures = { count: number; cost: number; buyRate: number; winRate: number; damagePerPlay: number; preventedPerPlay: number };
export type SparringReport = {
  pairs: number; bought: number; buyRate: number;
  /** How often the seat that bought it won, and how often that same seat won the same deal without the card. */
  winWhenBought: number; winWithout: number;
  plays: number; damagePerPlay: number; preventedPerPlay: number;
  peers: PeerFigures | null; verdict: Verdict;
  /** How far from its printed peers still counted as on budget, given how many matches it was bought in. */
  band: number;
};

type PrintedCard = { catalogId: string; cardType: string; subtype: string; fpCost?: number | string | null };
type FieldCard = { bought: number; buyRate: number; winRate: number; damagePerPlay: number; preventedPerPlay: number };
/** The printed cards (a card's family is its subtype) and their Field Data. */
const PRINTED = { cards: (secondPrintingPack as unknown as { cards: PrintedCard[] }).cards, field: FIELD_DATA.cards as Record<string, FieldCard> };
/** The fighters: the roster's Characters (app/data/cards.json), which the Second Printing deals as they are. */
const FIGHTERS = (cardsJson as unknown as { cards: PrintedCard[] }).cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);
const TABLE = { ...withEdition({ tempo: true, locations: true, balancedMarket: true, houseRules: [] as string[] }, "second-printing"), cardPool: null };

/** A whole number from text (FNV-1a), to seed the study from the card's uid and rules hash. */
function seedOf(text: string) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) hash = Math.imul(hash ^ text.charCodeAt(index), 0x01000193) >>> 0;
  return hash || 1;
}

/** Each pair's deal: a seed and two different fighters, the same for the same rules every time. */
export function sparringDeals(spec: SparringSpec, pairs: number) {
  const rng = new Rng(seedOf(`sparring:${rulesHash(spec)}`));
  return Array.from({ length: pairs }, () => {
    const seed = Math.floor(rng.next() * 2 ** 31) || 1;
    const first = Math.floor(rng.next() * FIGHTERS.length);
    const second = (first + 1 + Math.floor(rng.next() * (FIGHTERS.length - 1))) % FIGHTERS.length;
    return { seed, fighters: [FIGHTERS[first], FIGHTERS[second]] };
  });
}

/** One bot match to the end; null if it did not finish. */
function playOut(deal: { seed: number; fighters: string[] }, table: object) {
  const session = new EngineSession({ mode: "quick-duel", seed: deal.seed, fighters: deal.fighters, humanSeats: [], rulesVersion: "forge-sparring", difficulty: "certified", table, career: false });
  for (let guard = 0; guard < MAX_ROUNDS_GUARD && session.game.winner === null; guard += 1) session.stepBots(200);
  return session.game.winner === null ? null : session.game as unknown as { winner: number; events: { type: string; player?: number; card?: string }[]; cardStats?: Map<string, { played?: number; damageDealt?: number; damagePrevented?: number }> };
}

/**
 * Printed Market cards of the same kind at the same Focus cost (or within one, when fewer than three match), with their
 * Field Data.
 */
export function printedPeers(spec: SparringSpec): PeerFigures | null {
  const cost = customCardCost(FORGE_MENU, spec) as number;
  const { cards, field: FIELD } = PRINTED;
  const sameKind = cards.filter((card) => card.subtype === spec.kind && FIELD[card.catalogId]);
  const near = (width: number) => sameKind.filter((card) => Math.abs(Number(card.fpCost) - cost) <= width);
  const peers = near(0).length >= 3 ? near(0) : near(1);
  if (!peers.length) return null;
  const mean = (key: keyof FieldCard) => peers.reduce((sum, card) => sum + FIELD[card.catalogId][key], 0) / peers.length;
  return { count: peers.length, cost, buyRate: mean("buyRate"), winRate: mean("winRate"), damagePerPlay: mean("damagePerPlay"), preventedPerPlay: mean("preventedPerPlay") };
}

/** The on-budget band for a study in which the card was bought `bought` times. */
const budgetBand = (bought: number) => Math.max(BUDGET_BAND, NOISE_ERRORS * Math.sqrt(0.25 / Math.max(1, bought)));

/**
 * Under, on or over budget: the buyer's win rate against its printed peers', within the band for how many matches it
 * was bought in. A card no bot bought is under budget: nobody wanted it at that price.
 */
export function verdictOf(winWhenBought: number, peers: PeerFigures | null, bought = Infinity): Verdict {
  if (bought === 0) return "under";
  const baseline = peers?.winRate ?? 0.5;
  const band = budgetBand(bought);
  if (winWhenBought > baseline + band) return "over";
  if (winWhenBought < baseline - band) return "under";
  return "on";
}

const ratio = (part: number, whole: number) => whole ? part / whole : 0;

/**
 * Play the study and report. `onProgress(done, total)` is called after every match, so the page can show a bar; the
 * worker is simply terminated to cancel.
 */
export function runSparring(design: SparringSpec, pairs: number, onProgress: (done: number, total: number) => void = () => {}): SparringReport {
  const spec = { ...design, catalogId: SPARRING_ID, name: "Sparring card" };
  const withCard = { ...TABLE, customCards: [spec], customCardPlacement: "market" as const };
  let bought = 0, buyerWins = 0, buyerWinsWithout = 0, plays = 0, damage = 0, prevented = 0, done = 0;
  const total = pairs * 2;
  for (const deal of sparringDeals(spec, pairs)) {
    const played = playOut(deal, withCard);
    onProgress(++done, total);
    const without = playOut(deal, TABLE);
    onProgress(++done, total);
    if (!played) continue;
    const stats = played.cardStats?.get(spec.catalogId) ?? {};
    plays += Number(stats.played ?? 0); damage += Number(stats.damageDealt ?? 0); prevented += Number(stats.damagePrevented ?? 0);
    const buyer = played.events.find((event) => event.type === "purchase" && event.card === spec.catalogId)?.player;
    if (buyer === undefined) continue;
    bought += 1;
    if (played.winner === buyer) buyerWins += 1;
    if (without?.winner === buyer) buyerWinsWithout += 1;
  }
  const peers = printedPeers(spec);
  const winWhenBought = ratio(buyerWins, bought);
  return {
    pairs, bought, buyRate: ratio(bought, pairs),
    winWhenBought, winWithout: ratio(buyerWinsWithout, bought),
    plays, damagePerPlay: ratio(damage, plays), preventedPerPlay: ratio(prevented, plays),
    peers, verdict: verdictOf(winWhenBought, peers, bought), band: budgetBand(bought),
  };
}
