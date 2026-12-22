// Where the spotlight's cut-outs, rings and note go (docs/spotlight-tutorial-plan.md §4.2). Pure arithmetic on boxes,
// so the placement rules are tested without a browser: the note never covers what it points at, keeps 16px from the
// edges on a phone, sits beside the target where a wide screen has room, and folds to a strip when nothing fits.

export type Box = { left: number; top: number; width: number; height: number };
export type Size = { width: number; height: number };
type NoteSide = "above" | "below" | "between" | "left" | "right" | "centre" | "strip-top" | "strip-bottom" | "coach-top" | "coach-bottom";
export type NotePlace = { side: NoteSide; left: number; top: number; width: number; /** Where the pointer meets the note, from its left edge. */ pointer: number | null };

export const GUTTER = 16;
export const GAP = 14;
/** The ring stands this far outside the control it lights. */
export const RING_PAD = 6;
/** From this width the note may sit beside its target (tablet landscape and desktop). */
const WIDE = 900;
/** Narrower than this, a note beside its target reads badly; below it the note folds to a strip instead. */
const NARROW_NOTE = 280;

export const padBox = (box: Box, pad: number): Box => ({ left: box.left - pad, top: box.top - pad, width: box.width + 2 * pad, height: box.height + 2 * pad });

/**
 * Keeps a ring on screen (4px in from every edge): a target taller than a short screen (a phone held sideways) is ringed
 * where it can be seen instead of the ring running off the bottom (mobile audit shell-11). A box wholly off screen is
 * left alone; the overlay scrolls it into view first.
 */
export function clampBox(box: Box, layer: Size, inset = 4): Box {
  const left = Math.max(inset, box.left), top = Math.max(inset, box.top);
  const right = Math.min(layer.width - inset, box.left + box.width), bottom = Math.min(layer.height - inset, box.top + box.height);
  if (right <= left || bottom <= top) return box;
  return { left, top, width: right - left, height: bottom - top };
}

/** The smallest box around all of them, or null for none. */
export function unionBox(boxes: readonly Box[]): Box | null {
  if (!boxes.length) return null;
  const left = Math.min(...boxes.map((box) => box.left));
  const top = Math.min(...boxes.map((box) => box.top));
  const right = Math.max(...boxes.map((box) => box.left + box.width));
  const bottom = Math.max(...boxes.map((box) => box.top + box.height));
  return { left, top, width: right - left, height: bottom - top };
}

const touches = (a: Box, b: Box) => a.left <= b.left + b.width && b.left <= a.left + a.width && a.top <= b.top + b.height && b.top <= a.top + a.height;

/**
 * Overlapping boxes merged into one, so the scrim's holes never overlap: with an even-odd fill, two holes over the same
 * spot would fill it in again and cover the very control they are meant to show.
 */
function mergeBoxes(boxes: readonly Box[]): Box[] {
  const merged = [...boxes];
  for (let changed = true; changed;) {
    changed = false;
    outer: for (let first = 0; first < merged.length; first += 1) {
      for (let second = first + 1; second < merged.length; second += 1) {
        if (!touches(merged[first], merged[second])) continue;
        merged[first] = unionBox([merged[first], merged[second]])!;
        merged.splice(second, 1);
        changed = true;
        break outer;
      }
    }
  }
  return merged;
}

const round = (value: number) => Math.round(value * 10) / 10;

/**
 * The scrim's shape: the whole layer with a hole per box (even-odd fill), for `clip-path: path(evenodd, ...)`. Where
 * the scrim is cut away the page shows through, undimmed and reachable.
 */
export function holePath(layer: Size, boxes: readonly Box[]) {
  const outer = `M0 0H${round(layer.width)}V${round(layer.height)}H0Z`;
  return [outer, ...mergeBoxes(boxes).map((box) => `M${round(box.left)} ${round(box.top)}h${round(box.width)}v${round(box.height)}h${round(-box.width)}Z`)].join("");
}

const clamp = (value: number, low: number, high: number) => Math.max(low, Math.min(high, value));

type Gap = { top: number; bottom: number; side: "above" | "below" | "between" };

/** The free bands of the layer, top to bottom, between the targets' vertical extents. */
function verticalGaps(layer: Size, boxes: readonly Box[]): Gap[] {
  const spans = [...boxes].map((box) => ({ top: box.top, bottom: box.top + box.height })).sort((a, b) => a.top - b.top);
  const merged: { top: number; bottom: number }[] = [];
  for (const span of spans) {
    const last = merged.at(-1);
    if (last && span.top <= last.bottom) last.bottom = Math.max(last.bottom, span.bottom); else merged.push({ ...span });
  }
  const gaps: Gap[] = [{ top: GUTTER, bottom: merged[0].top - GAP, side: "above" }];
  for (let index = 1; index < merged.length; index += 1) gaps.push({ top: merged[index - 1].bottom + GAP, bottom: merged[index].top - GAP, side: "between" });
  gaps.push({ top: merged.at(-1)!.bottom + GAP, bottom: layer.height - GUTTER, side: "below" });
  return gaps;
}

/**
 * Where the note goes for the lit boxes (or none) in a layer, given the note's full size: beside them on a wide
 * screen, else in the largest free band above, between or below them, else folded to a strip at the far edge.
 */
export function placeNote(layer: Size, boxes: readonly Box[], note: Size): NotePlace {
  const width = Math.min(note.width, layer.width - 2 * GUTTER);
  const centreLeft = (layer.width - width) / 2;
  const target = unionBox(boxes);
  if (!target) return { side: "centre", left: centreLeft, top: clamp((layer.height - note.height) / 2, GUTTER, layer.height), width, pointer: null };
  const middleX = target.left + target.width / 2;
  const middleY = target.top + target.height / 2;
  const besideTop = clamp(middleY - note.height / 2, GUTTER, Math.max(GUTTER, layer.height - GUTTER - note.height));
  if (layer.width >= WIDE) {
    const right = layer.width - (target.left + target.width) - GAP - GUTTER;
    const left = target.left - GAP - GUTTER;
    if (right >= width && right >= left) return { side: "right", left: target.left + target.width + GAP, top: besideTop, width, pointer: null };
    if (left >= width) return { side: "left", left: target.left - GAP - width, top: besideTop, width, pointer: null };
  }
  const noteLeft = clamp(middleX - width / 2, GUTTER, layer.width - GUTTER - width);
  const pointer = clamp(middleX - noteLeft, 18, width - 18);
  const roomiest = verticalGaps(layer, boxes).filter((gap) => gap.bottom - gap.top >= note.height).sort((a, b) => (b.bottom - b.top) - (a.bottom - a.top))[0];
  if (roomiest?.side === "above") return { side: "above", left: noteLeft, top: roomiest.bottom - note.height, width, pointer };
  if (roomiest?.side === "below") return { side: "below", left: noteLeft, top: roomiest.top, width, pointer };
  if (roomiest) return { side: "between", left: centreLeft, top: roomiest.top + (roomiest.bottom - roomiest.top - note.height) / 2, width, pointer: null };
  // No band is tall enough, but a short wide screen (a phone on its side) may have a column beside the targets: a
  // narrower note there keeps its words in view instead of folding over the card it points at.
  const narrow = besideNarrow(layer, target, note, width);
  if (narrow) return narrow;
  // Nothing fits on either side (a tall card on a short phone): a one-line strip at the far edge, with "More".
  return middleY > layer.height / 2 ? { side: "strip-top", left: centreLeft, top: GUTTER, width, pointer: null } : { side: "strip-bottom", left: centreLeft, top: layer.height - GUTTER, width, pointer: null };
}

/** The coach strip is never wider than this, so on a wide screen it reads as one line, not a banner. */
export const COACH_WIDTH = 560;

/** How much of the boxes a band of the layer covers, in square pixels. */
const coveredBy = (top: number, height: number, boxes: readonly Box[]) =>
  boxes.reduce((sum, box) => sum + Math.max(0, Math.min(top + height, box.top + box.height) - Math.max(top, box.top)) * box.width, 0);

/**
 * Where the coach strip goes (the mat's guided match): just above `floor` (the top of the dock's main button, so the
 * strip covers the dock's own prompt line, never its button), or at the bottom edge when there is no floor; at the top
 * edge instead when the bottom would cover a lit control and the top covers less of them.
 */
export function placeCoach(layer: Size, boxes: readonly Box[], height: number, floor: number | null): NotePlace {
  const width = Math.min(COACH_WIDTH, layer.width - 2 * GUTTER);
  const left = (layer.width - width) / 2;
  const lowest = Math.min(layer.height - GUTTER, floor === null ? Infinity : floor - GAP / 2);
  const bottom = Math.max(GUTTER, lowest - height);
  const covered = coveredBy(bottom, height, boxes);
  if (covered > 0 && coveredBy(GUTTER, height, boxes) < covered) return { side: "coach-top", left, top: GUTTER, width, pointer: null };
  return { side: "coach-bottom", left, top: bottom, width, pointer: null };
}

/** A note narrowed to the free column beside the targets, when that column is wide enough and the taller note fits. */
function besideNarrow(layer: Size, target: Box, note: Size, width: number): NotePlace | null {
  const rightRoom = layer.width - (target.left + target.width) - GAP - GUTTER;
  const leftRoom = target.left - GAP - GUTTER;
  const room = Math.max(rightRoom, leftRoom);
  if (room < NARROW_NOTE) return null;
  const narrowWidth = Math.min(width, room);
  const height = note.height * (width / narrowWidth); // the same words, wrapped into a narrower column
  if (height > layer.height - 2 * GUTTER) return null;
  const top = clamp(target.top + target.height / 2 - height / 2, GUTTER, layer.height - GUTTER - height);
  return rightRoom >= leftRoom
    ? { side: "right", left: target.left + target.width + GAP, top, width: narrowWidth, pointer: null }
    : { side: "left", left: target.left - GAP - narrowWidth, top, width: narrowWidth, pointer: null };
}

/** The selector for a tour target: its data-tour hook, narrowed by catalog card and card kind. */
export function targetSelector(target: { tour: string; card?: string; kind?: string; value?: string }) {
  const quote = (value: string) => value.replace(/["\\]/g, "\\$&");
  const narrow = (attribute: string, value: string | undefined) => (value ? `[${attribute}="${quote(value)}"]` : "");
  return `[data-tour~="${quote(target.tour)}"]${narrow("data-tour-card", target.card)}${narrow("data-tour-kind", target.kind)}${narrow("data-tour-value", target.value)}`;
}
