// Seeds for a run's own draws. The same formulas as app/ladder/run-seeds.ts (stepRng, seedFromText), kept here so the run
// engine stays framework-free and needs nothing from app/. The same seed, step and salt always give the same numbers.
import { Rng } from "../rng.mjs";

/** FNV-1a: a stable, non-zero number from text (a date key, an event id). */
export function hashText(text) {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) { hash ^= text.charCodeAt(index); hash = Math.imul(hash, 0x01000193); }
  return (hash >>> 0) || 1;
}

/** A warmed-up generator seeded from text (a day key, a contract id): the same text always draws the same numbers. */
export function textRng(text) {
  const rng = new Rng(hashText(text));
  for (let warm = 0; warm < 3; warm += 1) rng.next();
  return rng;
}

/** A stable share in [0, 1) for a piece of text: the same text always lands in the same place. */
export const hashShare = (text) => hashText(text) / 2 ** 32;

/** A generator for one step of a run, identical to app/ladder/run-seeds.ts stepRng. */
export function stepRng(seed, step, salt = 0) {
  const rng = new Rng(((seed >>> 0) ^ Math.imul(step + 1, 0x9e3779b1) ^ Math.imul(salt + 7, 0x85ebca6b)) >>> 0 || 1);
  for (let warm = 0; warm < 3; warm += 1) rng.next();
  return rng;
}

/** Draws one item by weight (`weightOf`), or null from an empty list. */
export function pickByWeight(rng, items, weightOf) {
  if (!items.length) return null;
  const total = items.reduce((sum, item) => sum + Math.max(0, weightOf(item)), 0);
  if (total <= 0) return items[Math.floor(rng.next() * items.length)];
  let roll = rng.next() * total;
  return items.find((item) => (roll -= Math.max(0, weightOf(item))) < 0) ?? items[items.length - 1];
}
