/**
 * A private copy of a running game, for trying a decision without touching the real table
 * (computer look-ahead, and the damage previews shown to players). Rules data is shared
 * read-only; draw piles nobody draws from within a turn are shared by array copy; everything
 * else is cloned, including the random-number state, so the real game's dice never advance.
 */
const SHARED_KEYS = new Set(["data", "definition", "effects", "mode", "rng", "events", "decisions", "lastPresentedChoice", "cardStats", "marketDeck", "locationDeck"]);

export function cloneGame(game) {
  const mutable = {};
  for (const [key, value] of Object.entries(game)) if (!SHARED_KEYS.has(key) && typeof value !== "function") mutable[key] = value;
  const copy = Object.assign(Object.create(Object.getPrototypeOf(game)), structuredClone(mutable));
  Object.assign(copy, { data: game.data, definition: game.definition, effects: game.effects, mode: game.mode, events: [], decisions: [], lastPresentedChoice: null, cardStats: new Map() });
  // The copy reports shuffles into its own (empty) event log, so it counts them from zero too.
  if (game.shuffleStats) copy.shuffleStats = game.constructor.emptyShuffleStats();
  copy.reportOnlyEvents = 0; // and its report-only lines
  for (const key of ["marketDeck", "locationDeck"]) copy[key] = Array.isArray(game[key]) ? game[key].slice() : game[key];
  copy.rng = Object.assign(Object.create(Object.getPrototypeOf(game.rng)), game.rng);
  return copy;
}
