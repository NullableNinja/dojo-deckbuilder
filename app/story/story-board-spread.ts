// Board spaces sit at the package's percentages, so on a narrow phone two neighbours can come closer than one 44px
// target (UX-04: 39px apart at 360 wide). This nudges such pairs apart, along the axis they are already furthest apart
// on, by just enough that their hit areas stop overlapping. Presentation only: the board's data and its art are untouched,
// and a nudge is a few pixels. The arithmetic is pure, so it is unit tested (tests/story/story-board-spread.test.mjs).

export type Spot = { id: string; x: number; y: number };
export type Nudge = { dx: number; dy: number };

type Placed = { id: string; x: number; y: number; dx: number; dy: number };
type Axis = "x" | "y";

/**
 * Pixel nudges (by space id) that keep every pair of `size`-pixel targets on a `width` x `height` board apart, each
 * target still wholly on the board (the board clips what pokes out, so a nudge never pushes a target past an edge).
 * A pair moves apart along the axis it is already furthest apart on; where one target is held by an edge the other
 * takes the whole move, and where both are held, they part along the other axis.
 */
export function spreadTargets(spots: readonly Spot[], width: number, height: number, size = 44, rounds = 24): Map<string, Nudge> {
  const at: Placed[] = spots.map((spot) => ({ id: spot.id, x: (spot.x / 100) * width, y: (spot.y / 100) * height, dx: 0, dy: 0 }));
  const half = size / 2;
  const where = (spot: Placed, axis: Axis) => (axis === "x" ? spot.x + spot.dx : spot.y + spot.dy);
  /** Moves a target along an axis, as far as the board allows; returns how far it went. */
  const shift = (spot: Placed, axis: Axis, by: number) => {
    const edge = axis === "x" ? width : height;
    const now = where(spot, axis);
    // A target already over an edge (not in the package's data today) may stay there, but is never pushed further out.
    const next = Math.min(Math.max(now + by, Math.min(now, half)), Math.max(now, edge - half));
    if (axis === "x") spot.dx += next - now; else spot.dy += next - now;
    return Math.abs(next - now);
  };
  // Half a pixel of slack, so rounding the nudges to a tenth (at most 0.2px between two targets) never re-opens a pair.
  const clear = size + 0.5;
  const apart = (a: Placed, b: Placed) => Math.abs(where(b, "x") - where(a, "x")) >= clear || Math.abs(where(b, "y") - where(a, "y")) >= clear;
  const part = (a: Placed, b: Placed, axis: Axis) => {
    const gap = where(b, axis) - where(a, axis);
    const need = size + 1 - Math.abs(gap);
    if (need <= 0) return;
    const sign = gap < 0 ? -1 : 1;
    let left = need - shift(a, axis, -sign * need / 2) - shift(b, axis, sign * need / 2);
    if (left > 0.01) left -= shift(b, axis, sign * left);
    if (left > 0.01) shift(a, axis, -sign * left);
  };
  for (let round = 0; round < rounds; round += 1) {
    let moved = false;
    for (let i = 0; i < at.length; i += 1) for (let j = i + 1; j < at.length; j += 1) {
      const a = at[i], b = at[j];
      if (apart(a, b)) continue;
      const first: Axis = Math.abs(where(b, "x") - where(a, "x")) >= Math.abs(where(b, "y") - where(a, "y")) ? "x" : "y";
      part(a, b, first);
      if (!apart(a, b)) part(a, b, first === "x" ? "y" : "x");
      moved = true;
    }
    if (!moved) break;
  }
  // Rounded toward the package's spot, so rounding never carries a target over an edge.
  const tenth = (value: number) => Math.trunc(value * 10) / 10;
  return new Map(at.filter((spot) => spot.dx || spot.dy).map((spot) => [spot.id, { dx: tenth(spot.dx), dy: tenth(spot.dy) }]));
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
