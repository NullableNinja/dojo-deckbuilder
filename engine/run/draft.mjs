// A draft run (idea foundation F3): seeded "pick 1 of N from a pool filter" plus a "wins W / strikes S" record.
// Consumer: the Hiring Round (and later Ladder draft stops). Everything here is pure and framework-free: a run is
// plain JSON, every function returns a new run and never changes the one it was given, and the same seed always
// offers the same cards. The pool is chosen by card data (deck, type, subtype, edition, rarity, tags, price), never
// by a card's ID or name, so new cards join a draft by their data alone.
import { stepRng } from "./seeds.mjs";

export const DRAFT_RUN_VERSION = 1;

/** Salt that keeps a draft's offers apart from every other stream drawn from the same run seed. */
const OFFER_SALT = 0x0d4a;

/**
 * @typedef {{ decks?: string[], cardTypes?: string[], subtypes?: string[], editions?: string[], rarities?: string[], tagsAny?: string[], maxFpCost?: number }} PoolFilter
 * @typedef {{ picks: number, offerSize: number, winsNeeded: number, strikesAllowed: number }} DraftRules
 * @typedef {"drafting" | "fighting" | "won" | "lost"} DraftStatus
 * @typedef {{ version: number, seed: number, filter: PoolFilter, rules: DraftRules, picks: string[], offer: string[], wins: number, strikes: number, status: DraftStatus }} DraftRun
 */

/** The Hiring Round's shape: 8 picks of 1-of-3, until 3 hires or 2 warning slips. */
export const DEFAULT_DRAFT_RULES = /* @__PURE__ */ Object.freeze({ picks: 8, offerSize: 3, winsNeeded: 3, strikesAllowed: 2 });

/** A pool filter for the cards a deck may hold at this table: the Market decks the definition names. */
export function marketDraftFilter(definition, extra = {}) {
  return { ...extra, decks: [...(definition?.economy?.market?.decks ?? [])] };
}

const listed = (allowed, value) => !allowed?.length || allowed.includes(value);
const tagged = (wanted, tags) => !wanted?.length || (tags ?? []).some((tag) => wanted.includes(tag));
const affordable = (maxFpCost, fpCost) => !Number.isFinite(maxFpCost) || (Number.isFinite(fpCost) && fpCost <= maxFpCost);

/** True when a card's data passes the filter. An empty or missing field lets every card through. */
export function matchesPoolFilter(card, filter = {}) {
  return listed(filter.decks, card.deck) && listed(filter.cardTypes, card.cardType) && listed(filter.subtypes, card.subtype)
    && listed(filter.editions, card.edition) && listed(filter.rarities, card.rarity)
    && tagged(filter.tagsAny, card.tags) && affordable(filter.maxFpCost, card.fpCost);
}

/** The Catalog IDs a draft may offer, in catalog order, each once. */
export function draftPool(cards, filter = {}) {
  const seen = new Set();
  return cards.filter((card) => matchesPoolFilter(card, filter)).map((card) => card.catalogId).filter((id) => !seen.has(id) && seen.add(id));
}

/** The offer for one pick: `size` different cards of the pool, drawn from the run seed and the pick number. */
export function offerFor(pool, seed, step, size) {
  const rng = stepRng(seed >>> 0, step, OFFER_SALT);
  const deck = [...pool];
  const count = Math.min(size, deck.length);
  // A partial Fisher-Yates: only the first `count` places are drawn.
  for (let index = 0; index < count; index += 1) {
    const other = index + Math.floor(rng.next() * (deck.length - index));
    [deck[index], deck[other]] = [deck[other], deck[index]];
  }
  return deck.slice(0, count);
}

function checkRules(rules) {
  for (const key of ["picks", "offerSize", "winsNeeded", "strikesAllowed"]) {
    if (!Number.isInteger(rules[key]) || rules[key] < 1) throw new Error(`Draft rule ${key} must be a whole number of at least 1`);
  }
}

/** Starts a draft run. `cards` is the card catalog the pool is filtered from; it is not stored in the run. */
export function createDraftRun(cards, { seed, filter = {}, rules = {} } = {}) {
  const fullRules = { ...DEFAULT_DRAFT_RULES, ...rules };
  checkRules(fullRules);
  if (!Number.isFinite(seed)) throw new Error("A draft run needs a numeric seed");
  const pool = draftPool(cards, filter);
  if (pool.length < fullRules.offerSize) throw new Error(`The draft pool holds ${pool.length} cards; an offer needs ${fullRules.offerSize}`);
  const run = { version: DRAFT_RUN_VERSION, seed: seed >>> 0, filter: structuredClone(filter), rules: fullRules, picks: [], offer: [], wins: 0, strikes: 0, status: "drafting" };
  return { ...run, offer: offerFor(pool, run.seed, 0, fullRules.offerSize) };
}

/** Takes one card of the current offer. Returns the next run; throws when the card was not offered. */
export function pickCard(run, cards, catalogId) {
  if (run.status !== "drafting") throw new Error(`No pick is open: the run is ${run.status}`);
  if (!run.offer.includes(catalogId)) throw new Error(`${catalogId} is not in the current offer`);
  const picks = [...run.picks, catalogId];
  if (picks.length >= run.rules.picks) return { ...run, picks, offer: [], status: "fighting" };
  const offer = offerFor(draftPool(cards, run.filter), run.seed, picks.length, run.rules.offerSize);
  return { ...run, picks, offer };
}

/** Records one bout's result ("win" or "loss"). The run ends at the wins needed or the strikes allowed. */
export function recordBout(run, result) {
  if (run.status !== "fighting") throw new Error(`No bout is open: the run is ${run.status}`);
  if (result !== "win" && result !== "loss") throw new Error(`Unknown bout result ${result}`);
  const wins = run.wins + (result === "win" ? 1 : 0);
  const strikes = run.strikes + (result === "loss" ? 1 : 0);
  const status = wins >= run.rules.winsNeeded ? "won" : strikes >= run.rules.strikesAllowed ? "lost" : "fighting";
  return { ...run, wins, strikes, status };
}

/** Abandoning a run counts as a strike on an open bout, and ends a run still drafting. */
export function abandonDraftRun(run) {
  if (run.status === "won" || run.status === "lost") return run;
  return { ...run, offer: [], strikes: run.strikes + 1, status: "lost" };
}

/** The drafted cards as a seat position: they are shuffled into the seat's deck (engine/positions.mjs). */
export const draftSeatPosition = (run) => ({ deck: [...run.picks] });

/**
 * Checks a stored run before it is trusted (a save, a sync). Returns the problems found; an empty list means the
 * run is well formed. It does not need the catalog: offers are re-derived when the next pick is taken.
 */
export function draftRunProblems(run) {
  if (!run || typeof run !== "object") return ["not an object"];
  const problems = [];
  if (run.version !== DRAFT_RUN_VERSION) problems.push(`version ${run.version} is not ${DRAFT_RUN_VERSION}`);
  if (!Number.isInteger(run.seed) || run.seed < 0) problems.push("seed is not a whole number");
  if (!Array.isArray(run.picks) || !run.picks.every((id) => typeof id === "string")) problems.push("picks are not Catalog IDs");
  if (!Array.isArray(run.offer)) problems.push("offer is not a list");
  if (!["drafting", "fighting", "won", "lost"].includes(run.status)) problems.push(`status ${run.status} is unknown`);
  for (const key of ["wins", "strikes"]) if (!Number.isInteger(run[key]) || run[key] < 0) problems.push(`${key} is not a whole number`);
  try { checkRules({ ...run.rules }); } catch (error) { problems.push(error.message); }
  return problems;
}
