// The pager's swipe decisions (app/ui/pager-swipe.ts). Touch: mostly sideways, long enough or a flick, not from the screen
// edge and not inside something that owns horizontal drags; turning stays inside the pages. Trackpad: one two-finger
// swipe turns one page, never a vertical scroll, never over something that scrolls sideways.
import assert from "node:assert/strict";
import test from "node:test";
import { keyedTab, NO_WHEEL_GESTURE, SWIPE, showsSteps, WHEEL, swipeDirection, turnPage, wheelPixels, wheelTurn } from "../../app/ui/pager-swipe.ts";

const base = { dx: 0, dy: 0, ms: 300, startX: 200, viewportWidth: 390 };

test("a long sideways swipe turns the page: left is next, right is previous", () => {
  assert.equal(swipeDirection({ ...base, dx: -80, dy: 10 }), 1);
  assert.equal(swipeDirection({ ...base, dx: 80, dy: -10 }), -1);
});

test("a short slow drag does nothing, a quick flick turns the page", () => {
  assert.equal(swipeDirection({ ...base, dx: -30, ms: 400 }), 0);
  assert.equal(swipeDirection({ ...base, dx: -30, ms: 40 }), 1);
  assert.equal(swipeDirection({ ...base, dx: -(SWIPE.flickDistance - 1), ms: 10 }), 0, "a flick still needs some travel");
});

test("a mostly vertical drag is a scroll, not a page turn", () => {
  assert.equal(swipeDirection({ ...base, dx: -80, dy: 70 }), 0);
  assert.equal(swipeDirection({ ...base, dx: -80, dy: 50 }), 1);
});

test("edge gestures and drags inside carousels or charts are left alone", () => {
  assert.equal(swipeDirection({ ...base, dx: 120, startX: 10 }), 0, "the iOS back gesture");
  assert.equal(swipeDirection({ ...base, dx: -120, startX: 385 }), 0);
  assert.equal(swipeDirection({ ...base, dx: -120, ignored: true }), 0);
});

test("turning stays inside the pages, with no wrap-around", () => {
  assert.equal(turnPage(0, -1, 4), 0);
  assert.equal(turnPage(3, 1, 4), 3);
  assert.equal(turnPage(1, 1, 4), 2);
  assert.equal(turnPage(2, 0, 4), 2);
});

test("arrow keys move along the tabs and wrap around; Home and End jump; other keys do nothing", () => {
  assert.equal(keyedTab("ArrowRight", 1, 4), 2);
  assert.equal(keyedTab("ArrowRight", 3, 4), 0);
  assert.equal(keyedTab("ArrowLeft", 0, 4), 3);
  assert.equal(keyedTab("Home", 2, 4), 0);
  assert.equal(keyedTab("End", 0, 4), 3);
  assert.equal(keyedTab("Enter", 1, 4), -1);
});

// The trackpad swipe: wheel events gathered into one gesture until they go quiet.
/** Plays a stream of wheel events (each `[deltaX, deltaY, gap in ms]`) and returns every page turn and claim. */
function swipe(events, { ignored = false, start = NO_WHEEL_GESTURE, at = 1000 } = {}) {
  let gesture = start;
  const turns = [], claims = [];
  for (const [deltaX, deltaY, gap = 16] of events) {
    at += gap;
    const step = wheelTurn(gesture, { deltaX, deltaY, at, ignored });
    gesture = step.gesture;
    if (step.direction) turns.push(step.direction);
    claims.push(step.claimed);
  }
  return { turns, claims, gesture, at };
}
const stream = (count, deltaX, deltaY = 0) => Array.from({ length: count }, () => [deltaX, deltaY]);

test("a sideways two-finger swipe turns one page: scrolling right is next, left is previous", () => {
  assert.deepEqual(swipe(stream(10, 12)).turns, [1]);
  assert.deepEqual(swipe(stream(10, -12)).turns, [-1]);
});

test("the momentum tail after a turn does not turn again, but a new swipe after a pause does", () => {
  const first = swipe([...stream(10, 12), ...stream(40, 6)]);
  assert.deepEqual(first.turns, [1], "one swipe, one page");
  assert.ok(first.claims.every(Boolean), "the pager keeps the whole sideways gesture from the browser's back/forward swipe");
  const second = swipe([[12, 0, WHEEL.quiet + 1], ...stream(9, 12)], { start: first.gesture, at: first.at });
  assert.deepEqual(second.turns, [1]);
});

test("a short nudge does not turn the page", () => {
  assert.deepEqual(swipe(stream(3, 12)).turns, []);
});

test("a mostly vertical gesture is a scroll, even when it drifts sideways later", () => {
  const scroll = swipe([...stream(4, 2, 10), ...stream(20, 20)]);
  assert.deepEqual(scroll.turns, []);
  assert.equal(scroll.gesture.phase, "vertical");
  assert.equal(scroll.claims.some(Boolean), false, "a vertical scroll is left to the browser");
  assert.deepEqual(swipe(stream(10, 12, 6)).turns, [1], "a little vertical wobble on a sideways swipe still turns");
});

test("a gesture that starts over something that scrolls sideways is left to it", () => {
  const inside = swipe(stream(20, 12), { ignored: true });
  assert.deepEqual(inside.turns, []);
  assert.equal(inside.claims.some(Boolean), false);
});

test("wheel deltas in lines or pages become pixels", () => {
  assert.equal(wheelPixels(3, 0, 800), 3);
  assert.equal(wheelPixels(3, 1, 800), 3 * WHEEL.lineHeight);
  assert.equal(wheelPixels(1, 2, 800), 800);
});

test("a hard flick turns one page however big its events are, and a diagonal gesture is not a page turn", () => {
  assert.deepEqual(swipe([[400, 0], [300, 0], [250, 0], ...stream(30, 40)]).turns, [1], "one flick, one page");
  assert.deepEqual(swipe(stream(20, 15, 15)).turns, [], "45 degrees is not sideways enough");
});

test("the ‹ n of N › steps show when the tabs overflow, and from five tabs on a phone folder strip", () => {
  assert.equal(showsSteps(4, false, true), false, "four tabs that fit need no counter");
  assert.equal(showsSteps(5, false, true), true, "five tabs: the folder strip counts them");
  assert.equal(showsSteps(6, false, false), false, "the quiet tabs off phones show steps only when they overflow");
  assert.equal(showsSteps(3, true, false), true);
  assert.equal(showsSteps(1, true, true), false, "one tab is not a pager");
});
