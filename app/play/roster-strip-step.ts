// The roster strip's keys (app/play/roster-strip.tsx), on their own so they can be tested without a browser.

/** The tile to focus for a key in a row of `count` tiles, from `at`: -1 when the key is not the strip's. */
export function stripStep(key: string, at: number, count: number): number {
  if (count < 1) return -1;
  if (key === "ArrowRight") return Math.min(count - 1, at + 1);
  if (key === "ArrowLeft") return Math.max(0, at - 1);
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return -1;
}
