// The opponent of a practice match (the Forge's test bench, Personnel's "fight as"): drawn from the match's own seed
// by the engine's seeded Rng, so the same seed always deals the same opponent. A rematch keeps the previous one.
import { Rng } from "../../engine/rng.mjs";
import { newSeed } from "../mat/engine-session.ts";

/** Any fighter in `roster` but `fighterId`: `previous` when it is one of them, else the seed's pick. */
export function practiceOpponent(roster: readonly string[], fighterId: string, seed: number, previous?: string): string {
  const others = roster.filter((id) => id !== fighterId);
  if (previous && others.includes(previous)) return previous;
  const rng = new Rng(seed);
  // The generator's first draws barely move between neighbouring seeds; two warm-up draws spread them.
  rng.next(); rng.next();
  return rng.pick(others) as string;
}

/** A fresh practice match's seed and the opponent that seed deals. */
export function practiceDraw(roster: readonly string[], fighterId: string, previous?: string) {
  const seed = newSeed();
  return { seed, opponentId: practiceOpponent(roster, fighterId, seed, previous) };
}
