// The ghost shape (idea foundation F4): a fighter and deck someone once ran, filed so a later run can meet it.
// A ghost is `{ handle, fighter, deck: CatalogId[], floor, seed }`. Consumers: Former Employees (your own past
// runs), the Temp Agency's authored staff and, later, cloud ghosts. The engine never trusts a ghost: every ghost is
// checked against the card pool before it is used, and an invalid one is dropped with the reasons it failed.
// Legality is read from data (the definition's Market decks and the Character cards), never from a card's ID or name.

/** Caps that match the planned cloud table (docs/cleanup/pages-combo-ideas.md, idea 5+8). */
export const GHOST_LIMITS = /* @__PURE__ */ Object.freeze({ maxDeck: 40, minFloor: 1, maxFloor: 7, maxHandle: 32 });

/**
 * @typedef {{ handle: string, fighter: string, deck: string[], floor: number, seed: number }} Ghost
 * @typedef {{ cards: Array<{ catalogId: string, cardType?: string, deck?: string }>, definition: { economy: { market: { decks: string[] } } } }} GhostPool
 */

// Handles are profile handles (already word-list checked where they are made): letters, digits, spaces, - _ . and '.
const HANDLE_PATTERN = /^[\p{L}\p{N}][\p{L}\p{N} _.'-]*$/u;

function handleProblems(handle, limits) {
  if (typeof handle !== "string") return ["handle is not text"];
  const trimmed = handle.trim();
  if (!trimmed) return ["handle is empty"];
  if (trimmed.length > limits.maxHandle) return [`handle is longer than ${limits.maxHandle} characters`];
  return HANDLE_PATTERN.test(trimmed) ? [] : ["handle has characters a profile handle cannot hold"];
}

function fighterProblems(fighter, byId) {
  if (typeof fighter !== "string") return ["fighter is not a Catalog ID"];
  const card = byId.get(fighter);
  if (!card) return [`fighter ${fighter} is not a known card`];
  return card.cardType === "Character" ? [] : [`fighter ${fighter} is not a Character`];
}

function deckProblems(deck, byId, legalDecks, limits) {
  if (!Array.isArray(deck)) return ["deck is not a list"];
  if (deck.length > limits.maxDeck) return [`deck holds ${deck.length} cards; the cap is ${limits.maxDeck}`];
  const problems = [];
  deck.forEach((catalogId, index) => {
    if (typeof catalogId !== "string") { problems.push(`deck[${index}] is not a Catalog ID`); return; }
    const card = byId.get(catalogId);
    if (!card) problems.push(`deck[${index}] ${catalogId} is not a known card`);
    else if (!legalDecks.has(card.deck)) problems.push(`deck[${index}] ${catalogId} is a ${card.deck ?? "deckless"} card, which a deck may not hold`);
  });
  return problems;
}

function floorProblems(floor, limits) {
  return Number.isInteger(floor) && floor >= limits.minFloor && floor <= limits.maxFloor ? [] : [`floor must be a whole number from ${limits.minFloor} to ${limits.maxFloor}`];
}

const seedProblems = (seed) => (Number.isInteger(seed) && seed >= 0 && seed <= Number.MAX_SAFE_INTEGER ? [] : ["seed is not a whole number"]);

/** Every reason a ghost may not be used against this pool; an empty list means it is legal. */
export function ghostProblems(ghost, pool, limits = GHOST_LIMITS) {
  if (!ghost || typeof ghost !== "object" || Array.isArray(ghost)) return ["ghost is not an object"];
  const byId = new Map(pool.cards.map((card) => [card.catalogId, card]));
  const legalDecks = new Set(pool.definition?.economy?.market?.decks ?? []);
  return [
    ...handleProblems(ghost.handle, limits),
    ...fighterProblems(ghost.fighter, byId),
    ...deckProblems(ghost.deck, byId, legalDecks, limits),
    ...floorProblems(ghost.floor, limits),
    ...seedProblems(ghost.seed),
  ];
}

/** A clean copy of a legal ghost: only the five known fields, the handle trimmed. */
const cleanGhost = (ghost) => ({ handle: ghost.handle.trim(), fighter: ghost.fighter, deck: [...ghost.deck], floor: ghost.floor, seed: ghost.seed });

/**
 * Splits incoming ghosts into the legal ones (clean copies) and the dropped ones with their reasons. Nothing is
 * thrown: a bad ghost from a save or a download never stops a run.
 */
export function sortGhosts(ghosts, pool, limits = GHOST_LIMITS) {
  const kept = [];
  const dropped = [];
  (Array.isArray(ghosts) ? ghosts : []).forEach((ghost, index) => {
    const problems = ghostProblems(ghost, pool, limits);
    if (problems.length) dropped.push({ index, problems });
    else kept.push(cleanGhost(ghost));
  });
  return { kept, dropped };
}

/** Files a ghost from a finished run. Throws when the run's own record is not a legal ghost. */
export function fileGhost({ handle, fighter, deck, floor, seed }, pool, limits = GHOST_LIMITS) {
  const ghost = { handle, fighter, deck, floor, seed };
  const problems = ghostProblems(ghost, pool, limits);
  if (problems.length) throw new Error(`Not a legal ghost: ${problems.join("; ")}`);
  return cleanGhost(ghost);
}

/**
 * Seats a legal ghost as an opponent: the fighter for that seat's roster and the seat's deck position (its cards are
 * shuffled into the seat's deck by engine/positions.mjs). `seat` is the seat index the ghost takes.
 * Returns `{ roster, position }` where `position.seats[seat].deck` holds the ghost's cards.
 */
export function ghostOpponent(ghost, pool, { seat = 1, limits = GHOST_LIMITS } = {}) {
  const problems = ghostProblems(ghost, pool, limits);
  if (problems.length) throw new Error(`Not a legal ghost: ${problems.join("; ")}`);
  const seats = Array.from({ length: seat + 1 }, () => ({}));
  seats[seat] = { deck: [...ghost.deck] };
  return { roster: [ghost.fighter], position: { seats } };
}
