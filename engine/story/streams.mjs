// Named, seeded random streams for a Story Mode chapter run. Every draw is keyed by (seed, stream name, counter), so a
// draw on one stream never shifts another: choosing event option A or B never changes the dice that follow, and a
// run replays identically from its seed and action log. Framework-free; the only randomness a chapter run uses.
import { Rng } from "../rng.mjs";

/** The stream names a chapter run draws from. */
const STREAMS = /* @__PURE__ */ Object.freeze(["dice", "events", "offers", "shop", "board", "bouts", "gamble"]);

/** FNV-1a over text: a stable, non-zero 32-bit number. */
export function hashText(text) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) { hash ^= text.charCodeAt(index); hash = Math.imul(hash, 0x01000193); }
  return (hash >>> 0) || 1;
}

/** A generator for draw number `counter` of stream `name` in a run seeded with `seed`. */
export function stream(seed, name, counter) {
  const mixed = (Math.imul((seed >>> 0) ^ hashText(name), 0x9e3779b1) ^ Math.imul(counter + 1, 0x85ebca6b)) >>> 0;
  const rng = new Rng(mixed || 1);
  for (let warm = 0; warm < 4; warm += 1) rng.next();
  return rng;
}

/** The next generator on a run's stream; advances that stream's counter in `state.counters` (the state is the run's working copy). */
export function nextRng(state, name) {
  if (!STREAMS.includes(name)) throw new Error(`Unknown stream ${name}`);
  const counter = state.counters[name] ?? 0;
  state.counters[name] = counter + 1;
  return stream(state.seed, name, counter);
}

/** A whole number from min to max inclusive. */
export const intBetween = (rng, min, max) => min + Math.floor(rng.next() * (max - min + 1));

/** One item by weight (`weightOf(item)`), or undefined from an empty list. */
export function pickWeighted(rng, items, weightOf) {
  const total = items.reduce((sum, item) => sum + Math.max(0, weightOf(item)), 0);
  if (!items.length || total <= 0) return items[0];
  let roll = rng.next() * total;
  for (const item of items) { roll -= Math.max(0, weightOf(item)); if (roll < 0) return item; }
  return items.at(-1);
}

/** `count` distinct items, drawn by weight without replacement. */
export function sampleWeighted(rng, items, count, weightOf = () => 1) {
  const left = [...items];
  const chosen = [];
  while (chosen.length < count && left.length) {
    const item = pickWeighted(rng, left, weightOf);
    chosen.push(item);
    left.splice(left.indexOf(item), 1);
  }
  return chosen;
}
