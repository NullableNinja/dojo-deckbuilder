// Run event decks (content/ladder-events.json): the board-free part of Story v2's event layer (engine/story/events.mjs)
// for the Corporate Ladder. One schema for every deck; a deal filters by deck, band, place, flags and what this run has
// already seen, then draws by rarity, preferring events this player has never met. Held-back tiers open with finished
// runs, picked by a stable hash of the event's id (never by naming an id). Seeded only; no repeats inside a run.
import { conditionMet } from "../story/conditions.mjs";
import { hashShare, pickByWeight } from "./seeds.mjs";

const DEFAULT_RARITY_WEIGHTS = /* @__PURE__ */ Object.freeze({ C: 3, U: 2, R: 1 });

/** The run facts a `requires` reads: run flags and world flags. */
const factsFrom = (flags, worldFlags) => ({ flags: new Set(flags ?? []), worldFlags: new Set(worldFlags ?? []) });

/**
 * Finished runs before an event can be dealt. An explicit `heldBack` wins; otherwise, with `pacing` (a list of
 * `[share, runs]` tiers whose shares add up to 1), the event's stable hash picks its tier. No pacing: open at once.
 */
export function unlockAfter(event, pacing) {
  if (Number.isFinite(event.heldBack)) return event.heldBack;
  if (!pacing?.length) return 0;
  const at = hashShare(`${event.deck}:${event.id}`);
  let edge = 0;
  for (const [share, runs] of pacing) { edge += share; if (at < edge) return runs; }
  return pacing[pacing.length - 1][1];
}

/** Whether an event fits this stop: its deck, band, place and `requires`, and not already seen this run. */
function eventFits(event, { deck, band, place, flags, worldFlags, seen }) {
  if (event.deck !== deck) return false;
  if (seen && (seen instanceof Set ? seen.has(event.id) : seen.includes(event.id))) return false;
  if (band && event.bands?.length && !event.bands.includes(band)) return false;
  if (event.places?.length && !event.places.includes(place)) return false;
  return conditionMet(event.requires, factsFrom(flags, worldFlags));
}

/**
 * Deals one event for a stop, or null when the deck has nothing left that fits. Weight = rarity weight × unseenWeight
 * for an event in `fresh` (never met by this player). Held-back events wait for `runsFinished`; if every fitting event
 * is still held back, the deal falls back to them rather than leave the stop empty.
 */
export function dealEvent({ events, deck, band, place, flags = [], worldFlags = [], seen = [], fresh = [], runsFinished = 0, rarityWeights = DEFAULT_RARITY_WEIGHTS, unseenWeight = 1, pacing = null }, rng) {
  const fitting = events.filter((event) => eventFits(event, { deck, band, place, flags, worldFlags, seen }));
  const open = fitting.filter((event) => unlockAfter(event, pacing) <= runsFinished);
  const pool = open.length ? open : fitting;
  const freshSet = fresh instanceof Set ? fresh : new Set(fresh);
  return pickByWeight(rng, pool, (event) => (rarityWeights[event.rarity ?? "C"] ?? 1) * (freshSet.has(event.id) ? unseenWeight : 1));
}

/** The errand flags an event's options can set (from `sets` and from `flag.set` effects, second beats included). */
export function flagsSetBy(event) {
  const found = new Set(event.sets ? [event.sets] : []);
  const walk = (effects) => {
    for (const effect of effects ?? []) {
      if (effect.kind === "flag.set") found.add(effect.flag);
      if (effect.kind === "gamble") { walk(effect.win); walk(effect.lose); }
    }
  };
  const options = (list) => { for (const option of list ?? []) { walk(option.effects); options(option.then?.options); } };
  options(event.options);
  return [...found];
}

/**
 * The payoff due at this stop (`at`: "door" or "next-landing"): an unseen payoff event whose required flag is held and
 * was set by an errand that pays off here. Null when none is due; the stop then deals from its own deck.
 */
export function duePayoff({ events, flags = [], seen = [], at }) {
  const held = new Set(flags);
  const seenSet = seen instanceof Set ? seen : new Set(seen);
  const waiting = new Set(events.filter((event) => event.payoff === at).flatMap(flagsSetBy).filter((flag) => held.has(flag)));
  return events.find((event) => event.deck === "payoff" && !seenSet.has(event.id) && waiting.has(event.requires?.flag)) ?? null;
}

/** An option's next step: its second beat (`then`) when it has one, else null (the event is over). */
export const secondBeat = (event, optionIndex) => event.options?.[optionIndex]?.then ?? null;
