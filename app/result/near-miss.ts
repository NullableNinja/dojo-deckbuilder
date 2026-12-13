// The "So close" band (content/loss-lines.json, Overhaul v2): a lost bout whose opponent finished within a few HP of
// the knockout says how close it was. Presentation only: it pays nothing and changes no rule. Pure, so Node tests it.
import lines from "../../content/loss-lines.json" with { type: "json" };

/** A loss counts as a near miss when the opponent was left on this much HP or less. */
export const NEAR_MISS_HP = 3;

const hash = (text: string) => [...text].reduce((value, letter) => Math.imul(value ^ letter.charCodeAt(0), 0x01000193) >>> 0, 0x811c9dc5);

/** The near-miss line for a loss that left the opponent on `gap` HP (rotated by `seedText`), or null when it does not qualify. */
export function nearMissLine(gap: number | undefined, seedText: string): string | null {
  if (gap === undefined || !Number.isFinite(gap) || gap < 1 || gap > NEAR_MISS_HP) return null;
  const pool = lines.nearMissLines;
  return pool[hash(seedText) % pool.length].replace("{gap}", String(gap));
}
