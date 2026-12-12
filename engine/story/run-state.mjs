// The chapter run's shared bookkeeping: the facts conditions read, the pending queue, the run deck and the next-bout
// adjustments. Every function here works on the run's working copy inside one `step` (chapter-run.mjs clones the
// state first, so `step` stays pure from the outside).

/** The facts a condition reads (conditions.mjs), from a run and the package it plays. */
export function runFacts(env, state) {
  const chapter = env.pkg.chapters.get(state.chapterId);
  const stops = chapter.storyStops ?? [];
  return {
    flags: new Set(state.flags), worldFlags: new Set(state.worldFlags), protagonistTags: new Set(state.protagonistTags),
    arcsComplete: new Set(state.arcsComplete), chaptersWon: new Set(state.chaptersWon),
    lapsDone: state.lapsDone, storyStopsSeen: stops.filter((stop) => state.seenScenes.includes(stop.scene)).length, storyStopsTotal: stops.length,
    level: state.level, hp: state.hp, maxHp: state.maxHp, receipts: state.receipts, objectiveDone: state.objective.done,
  };
}

/** Adds a pending decision to the back of the queue (a choice, a scene, a bout, a branch). */
export function enqueue(state, pending) { state.queue.push(pending); }

/** Adds a pending decision to the front of the queue (a step of a multi-step event follows its parent at once). */
export function enqueueFirst(state, pending) { state.queue.unshift(pending); }

/** The run deck: the starter deck plus cards added, minus cards removed (one copy each). */
export function runDeck(env, state) {
  const deck = [...env.catalog.starterDeck, ...state.deck.added];
  for (const cardId of state.deck.removed) { const at = deck.indexOf(cardId); if (at >= 0) deck.splice(at, 1); }
  return deck;
}

/** Distinct cards in the run deck, in first-seen order. */
export const deckChoices = (env, state) => [...new Set(runDeck(env, state))];

/** A card pool by name: the package's own lists first, then the catalog's (market, equipment). */
export function cardPool(env, name) {
  const pool = env.pkg.cardPools[name] ?? env.catalog.pools[name];
  if (!pool) throw new Error(`Unknown card pool ${name}`);
  return pool;
}

export const emptyBoutNext = () => ({ you: { hp: 0, focus: 0, hand: [], deckTop: [], equipment: [] }, opponent: { hp: 0, focus: 0 } });

/** Whether the run is waiting for nothing: no pending decision, no move in flight, no thrown dice. */
export const idle = (state) => state.status === "active" && !state.queue.length && !state.move && !state.thrown;

export const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
