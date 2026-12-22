// The reel's payoff beat (docs/decisions/gold-stars/reel-payoff.md): its shape and its words, for the reel and the
// pop-up that draw it (app/mat/reel-payoff.tsx). Kept free of the career store so a reel loads nothing more to draw one;
// app/career/reel-payoff.ts builds a Payoff from a filing.

/** A seal's count moving: "Bronze Seal · 2 → 3 of 3 matches", `earned` once it reached it. `needs`: what is still
 * missing once the count is full but the seal is not earned (the Gold Seal's win inside 6 rounds). */
export type SealTick = { name: string; from: number; to: number; of: number; unit: "matches" | "wins"; earned: boolean; needs?: string };
/** The Clearance Level bar's run: where it was and where it is, each as a level and a filled percentage. */
export type LevelRun = { from: { level: number; pct: number }; to: { level: number; pct: number } };
export type Payoff = { fighter: string; seal: SealTick | null; stars: number; level: LevelRun | null };

const plural = (count: number, word: string) => `${count === 1 ? "One" : count} ${word}${count === 1 ? "" : "s"}`;

/** The seal line as drawn: "Bronze Seal · 2 → 3 of 3 matches", or one count where it stood before the tick or did not move
 * (a Gold Seal earned by a fast win with twelve wins already: "Gold Seal · 12 of 12 wins"). */
export const sealWords = (seal: Omit<SealTick, "earned">, ticked = true) => `${seal.name} · ${ticked && seal.to !== seal.from ? `${seal.from} → ${seal.to}` : seal.from} of ${seal.of} ${seal.unit}`;

/** The bar's label in the badge's short form (NM-1): "CL 12", or "CL 12 → 13" on a level-up. Spoken in full by payoffSentence. */
export const levelWords = (run: LevelRun, shown = run.to.level) => (run.to.level > run.from.level && shown === run.to.level ? `CL ${run.from.level} → ${run.to.level}` : `CL ${shown}`);

/** The one sentence a screen reader hears: "Auntie Parry: Bronze Seal earned, 3 of 3 matches. One Gold Star. Clearance Level 13." */
export function payoffSentence(payoff: Payoff) {
  const parts = [
    payoff.seal && `${payoff.seal.name}${payoff.seal.earned ? " earned" : ""}, ${payoff.seal.to} of ${payoff.seal.of} ${payoff.seal.unit}${payoff.seal.needs ? `; it still needs ${payoff.seal.needs}` : ""}.`,
    payoff.stars > 0 && `${plural(payoff.stars, "Gold Star")}.`,
    payoff.level && (payoff.level.to.level > payoff.level.from.level ? `Clearance Level ${payoff.level.to.level}.` : `Clearance Level ${payoff.level.to.level}, ${payoff.level.to.pct}% of the way to the next.`),
  ].filter(Boolean);
  return `${payoff.fighter ? `${payoff.fighter}: ` : ""}${parts.join(" ")}`;
}
