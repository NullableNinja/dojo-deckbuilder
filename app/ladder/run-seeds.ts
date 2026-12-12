// Seeds for runs (the Corporate Ladder, Story Mode) and weekly tables (the Quarterly Review): the typed app side of
// engine/run/seeds.mjs, plus the one place a new run's randomness starts. app/ladder/run-kit.ts re-exports everything here.
export { keyedRng, seedFromText, stepRng, type SeededRng } from "../../engine/run/seeds.mjs";

/** A fresh seed for a new run: the one place a run's randomness starts (everything after it is seeded). */
export const newRunSeed = () => (Math.random() * 2 ** 31) >>> 0 || 1;
