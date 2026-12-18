// The stand card's damage preview drawn on a health bar (design study W2-14): the chunk of the bar the card would take
// off, as percentages of the bar, on the bar of the fighter it hits (the opponent for an Attack, you for a Defense or
// Reaction). Presentation only; the numbers come from the mat's preview (app/mat/mat-view.ts).
import type { PreviewLine } from "./mat-view.ts";

export type HpGhost = { from: number; width: number; after: number };

const round = (value: number) => Math.round(value * 100) / 100;

/** The ghost chunk for `side`'s bar, or null when the preview is for the other fighter or takes nothing off. */
export function hpGhost(line: PreviewLine | null, side: "player" | "ai", maxHp: number): HpGhost | null {
  if (!line || line.hpBefore === null || line.hpAfter === null) return null;
  if (line.whose !== (side === "ai" ? "opponent" : "you")) return null;
  const after = Math.max(0, line.hpAfter);
  if (after >= line.hpBefore) return null;
  const scale = 100 / Math.max(1, maxHp);
  return { from: round(after * scale), width: round((line.hpBefore - after) * scale), after };
}
