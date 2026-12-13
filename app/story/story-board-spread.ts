// Board spaces sit at the package's percentages, so on a narrow phone two neighbours can come closer than one 44px
// target (UX-04: 39px apart at 360 wide). This nudges such pairs apart, along the axis they are already furthest apart
// on, by just enough that their hit areas stop overlapping. Presentation only: the board's data and its art are untouched,
// and a nudge is a few pixels. The arithmetic is pure, so it is unit tested (tests/story/story-board-spread.test.mjs).

export type Spot = { id: string; x: number; y: number };
export type Nudge = { dx: number; dy: number };

/** Pixel nudges (by space id) that keep every pair of `size`-pixel targets on a `width` x `height` board apart. */
export function spreadTargets(spots: readonly Spot[], width: number, height: number, size = 44, rounds = 8): Map<string, Nudge> {
  const at = spots.map((spot) => ({ id: spot.id, x: (spot.x / 100) * width, y: (spot.y / 100) * height, dx: 0, dy: 0 }));
  for (let round = 0; round < rounds; round += 1) {
    let moved = false;
    for (let i = 0; i < at.length; i += 1) for (let j = i + 1; j < at.length; j += 1) {
      const a = at[i], b = at[j];
      const gapX = (b.x + b.dx) - (a.x + a.dx), gapY = (b.y + b.dy) - (a.y + a.dy);
      if (Math.abs(gapX) >= size || Math.abs(gapY) >= size) continue;
      // Push along the axis they are further apart on: the smaller move that separates them.
      const horizontal = Math.abs(gapX) >= Math.abs(gapY);
      const gap = horizontal ? gapX : gapY;
      const push = (size - Math.abs(gap)) / 2 + 1;
      const sign = gap < 0 ? -1 : 1;
      if (horizontal) { a.dx -= sign * push; b.dx += sign * push; } else { a.dy -= sign * push; b.dy += sign * push; }
      moved = true;
    }
    if (!moved) break;
  }
  return new Map(at.filter((spot) => spot.dx || spot.dy).map((spot) => [spot.id, { dx: Math.round(spot.dx * 10) / 10, dy: Math.round(spot.dy * 10) / 10 }]));
}

/**
 * Nudges the board's spaces (the `li[data-spot]` children of `list`, placed by their --x and --y percentages) apart
 * by writing --dx and --dy on each, and again whenever the board is resized. Loaded on demand by the board, so the
 * board's first paint carries none of this. Returns the stop function.
 */
export function spreadSpaces(list: HTMLElement): () => void {
  const apply = () => {
    const items = [...list.querySelectorAll<HTMLElement>(":scope > li")];
    const size = parseFloat(getComputedStyle(list).getPropertyValue("--saga-space")) || 44;
    const spots = items.map((item, index) => ({ id: String(index), x: parseFloat(item.style.getPropertyValue("--x")), y: parseFloat(item.style.getPropertyValue("--y")) }));
    const nudges = spreadTargets(spots, list.clientWidth, list.clientHeight, size);
    items.forEach((item, index) => {
      const nudge = nudges.get(String(index));
      item.style.setProperty("--dx", `${nudge?.dx ?? 0}px`);
      item.style.setProperty("--dy", `${nudge?.dy ?? 0}px`);
    });
  };
  apply();
  if (typeof ResizeObserver === "undefined") return () => {};
  const observer = new ResizeObserver(apply);
  observer.observe(list);
  return () => observer.disconnect();
}
