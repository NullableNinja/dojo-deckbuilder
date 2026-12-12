// The swipe decisions for the page tabs (app/ui/page-tabs.tsx), kept pure so they can be tested without a browser: a touch
// swipe, and below it a two-finger trackpad swipe on desktop.
// A swipe turns the page when it is mostly sideways, long enough (or a quick flick), and did not start at the screen
// edge (the iOS back gesture) or inside something that owns horizontal drags ([data-pager-ignore]: carousels, charts,
// the hand fan).

type SwipeInput = {
  /** Horizontal and vertical travel in CSS pixels (end minus start). */
  dx: number;
  dy: number;
  /** How long the touch lasted, in milliseconds. */
  ms: number;
  /** Where the touch started, and the viewport width, to ignore edge gestures. */
  startX: number;
  viewportWidth: number;
  /** True when the touch started inside an element that handles its own horizontal drags. */
  ignored?: boolean;
};

export const SWIPE = { distance: 50, flickDistance: 20, flickSpeed: 0.5, sideways: 1.5, edge: 24 } as const;

/** +1 for the next page (swipe left), -1 for the previous page (swipe right), 0 for no page turn. */
export function swipeDirection({ dx, dy, ms, startX, viewportWidth, ignored = false }: SwipeInput): -1 | 0 | 1 {
  if (ignored) return 0;
  if (startX < SWIPE.edge || startX > viewportWidth - SWIPE.edge) return 0;
  const across = Math.abs(dx);
  if (across < SWIPE.sideways * Math.abs(dy)) return 0;
  const flick = across >= SWIPE.flickDistance && across / Math.max(1, ms) >= SWIPE.flickSpeed;
  if (across < SWIPE.distance && !flick) return 0;
  return dx < 0 ? 1 : -1;
}

/** The page index after a turn, staying inside the pages (no wrap-around: a swipe past the end does nothing). */
export function turnPage(at: number, direction: -1 | 0 | 1, count: number) {
  return Math.min(count - 1, Math.max(0, at + direction));
}

/** The tab a key moves to in a row of `count` tabs (arrows wrap around, Home and End jump), or -1 for any other key. */
export function keyedTab(key: string, at: number, count: number) {
  if (key === "ArrowRight") return (at + 1) % count;
  if (key === "ArrowLeft") return (at - 1 + count) % count;
  if (key === "Home") return 0;
  if (key === "End") return count - 1;
  return -1;
}

// Two-finger trackpad swipes (desktop): the browser sends them as a stream of wheel events, then a tail of momentum
// events. One gesture is every event until the stream goes quiet, and it turns at most one page: once enough sideways
// travel has gathered, or never, when it is mostly vertical (a scroll) or started inside something that scrolls
// sideways or owns its own drags.

export const WHEEL = { distance: 80, sideways: 1.5, verticalLock: 16, quiet: 220, lineHeight: 16 } as const;

/** Where a gesture stands: still gathering, already turned a page, settled as a scroll, or left to something else. */
type WheelPhase = "gathering" | "turned" | "vertical" | "ignored";
type WheelGesture = { dx: number; dy: number; lastAt: number; phase: WheelPhase };
export const NO_WHEEL_GESTURE: WheelGesture = { dx: 0, dy: 0, lastAt: Number.NEGATIVE_INFINITY, phase: "gathering" };

type WheelInput = {
  /** Wheel travel in CSS pixels (see wheelPixels); positive deltaX scrolls right, which is a swipe to the left. */
  deltaX: number;
  deltaY: number;
  /** The event's time stamp, in milliseconds. */
  at: number;
  /** True when the gesture starts over something that scrolls sideways or owns its drags, or is a pinch (ctrl + wheel). */
  ignored?: boolean;
};

/** A wheel delta in CSS pixels, whatever unit the browser reported (0 pixels, 1 lines, 2 pages). */
export function wheelPixels(delta: number, deltaMode: number, pageWidth: number) {
  if (deltaMode === 1) return delta * WHEEL.lineHeight;
  if (deltaMode === 2) return delta * pageWidth;
  return delta;
}

/** True when an event at `at` begins a new gesture (the last one went quiet). Only then does `ignored` matter. */
export const startsGesture = (gesture: WheelGesture, at: number) => at - gesture.lastAt > WHEEL.quiet;

function phaseAfter({ dx, dy }: { dx: number; dy: number }): WheelPhase {
  const across = Math.abs(dx), down = Math.abs(dy);
  if (down >= WHEEL.verticalLock && across < WHEEL.sideways * down) return "vertical";
  if (across >= WHEEL.distance && across >= WHEEL.sideways * down) return "turned";
  return "gathering";
}

/**
 * One wheel event's part in the gesture: the gesture after it, the page turn it makes (+1 next, -1 previous, 0 none)
 * and whether the pager claims it (a sideways event the pager is handling, so the browser should not also treat it as
 * a back/forward swipe).
 */
export function wheelTurn(gesture: WheelGesture, { deltaX, deltaY, at, ignored = false }: WheelInput): { gesture: WheelGesture; direction: -1 | 0 | 1; claimed: boolean } {
  const before: WheelGesture = startsGesture(gesture, at) ? { ...NO_WHEEL_GESTURE, phase: ignored ? "ignored" : "gathering" } : gesture;
  const travel = { dx: before.dx + deltaX, dy: before.dy + deltaY };
  const phase = before.phase === "gathering" ? phaseAfter(travel) : before.phase;
  const direction = before.phase === "gathering" && phase === "turned" ? (travel.dx > 0 ? 1 : -1) : 0;
  const claimed = (phase === "gathering" || phase === "turned") && Math.abs(deltaX) > Math.abs(deltaY);
  return { gesture: { ...travel, lastAt: at, phase }, direction, claimed };
}

/**
 * Whether a pager shows its ‹ n of N › steps: whenever the tab row does not fit on one line, and also from five tabs
 * for the phone folder strip (`fromFive`, decision 233), where the counter is the only sign of how many pages there are.
 */
export const showsSteps = (tabCount: number, overflowing: boolean, fromFive: boolean) => tabCount >= 2 && (overflowing || (fromFive && tabCount >= 5));
