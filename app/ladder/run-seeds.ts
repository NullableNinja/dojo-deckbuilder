// Seeds for runs (the Corporate Ladder, Story Mode) and weekly tables (the Quarterly Review). Tiny on purpose: it
// needs only the engine's seeded RNG (engine/rng.mjs), so a page that only wants a seed does not load the card data
// that app/ladder/run-kit.ts carries. app/ladder/run-kit.ts re-exports everything here.
import { Rng } from "../../engine/rng.mjs";

export type SeededRng = { next(): number; pick<T>(array: T[]): T | undefined; shuffle<T>(array: T[]): T[] };

/** FNV-1a: a stable, non-zero seed from text (a week key, a page id). */
export function seedFromText(text: string): number {
  let hash = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) { hash ^= text.charCodeAt(index); hash = Math.imul(hash, 0x01000193); }
  return (hash >>> 0) || 1;
}

/** A generator for one step of a run: the same seed, step and salt always give the same numbers. */
export function stepRng(seed: number, step: number, salt = 0): SeededRng {
  const rng = new Rng(((seed >>> 0) ^ Math.imul(step + 1, 0x9e3779b1) ^ Math.imul(salt + 7, 0x85ebca6b)) >>> 0 || 1);
  for (let warm = 0; warm < 3; warm += 1) rng.next();
  return rng as SeededRng;
}

/** A generator keyed by text instead of a step number ("DDB-CHR-CORE-006:stretch-2"). */
export const keyedRng = (seed: number, key: string, salt = 0): SeededRng => stepRng(seed, seedFromText(key), salt);

/** A fresh seed for a new run: the one place a run's randomness starts (everything after it is seeded). */
export const newRunSeed = () => (Math.random() * 2 ** 31) >>> 0 || 1;
