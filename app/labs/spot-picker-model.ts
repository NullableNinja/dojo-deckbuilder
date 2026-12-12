// The spot picker's arithmetic (SM2-245, dev only): where a pointer lands on the art as board percentages, nudging a
// spot, spots too close to tap, and the board.json the picker exports. Pure, so it is tested without a browser.

export type Spot = { x: number; y: number };
type Rect = { left: number; top: number; width: number; height: number };
type IndexedBoard = { tiles: Map<string, { id: string; x: number; y: number }>; exits?: unknown; [key: string]: unknown };

/** Board positions are kept to one decimal place, between 0 and 100. */
const tidy = (value: number) => Math.round(Math.min(100, Math.max(0, value)) * 10) / 10;

/** Where a pointer is on the art, as percentages of its width and height. */
export const percentAt = (rect: Rect, clientX: number, clientY: number): Spot => ({
  x: tidy(((clientX - rect.left) / rect.width) * 100),
  y: tidy(((clientY - rect.top) / rect.height) * 100),
});

/** A spot moved by (dx, dy) percent, kept on the board. */
export const nudge = (spot: Spot, dx: number, dy: number): Spot => ({ x: tidy(spot.x + dx), y: tidy(spot.y + dy) });

/**
 * Pairs of spots closer than `minimum` percent of the board's width: on a 390 px phone the board is about 340 px wide,
 * so 13% is about one 44 px space, the smallest gap that still taps cleanly.
 */
export function crowded(spots: Record<string, Spot>, { aspect = 1.6, minimum = 13 } = {}): [string, string][] {
  const ids = Object.keys(spots);
  const pairs: [string, string][] = [];
  for (let at = 0; at < ids.length; at += 1) for (const other of ids.slice(at + 1)) {
    const a = spots[ids[at]];
    const b = spots[other];
    // A percent of height is `aspect` times a percent of width on a portrait board.
    if (Math.hypot(a.x - b.x, (a.y - b.y) * aspect) < minimum) pairs.push([ids[at], other]);
  }
  return pairs;
}

/** The board file with the picked spots: the package's board as written (its key order kept), each tile at its new place, and the art. */
export function boardFile(board: IndexedBoard, spots: Record<string, Spot>, art?: string | null): Record<string, unknown> {
  const file: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(board)) {
    if (key === "exits") continue;
    if (key === "tiles") {
      if (art && !("art" in board)) file.art = art;
      file.tiles = [...board.tiles.values()].map((tile) => ({ ...tile, ...(spots[tile.id] ?? {}) }));
      continue;
    }
    file[key] = key === "art" && art ? art : value;
  }
  return file;
}
