// The brief face-off's bell (app/mat/face-off-bell.ts; lead review of #393): a modal opened over the face-off (the mat
// menu) holds the bell until it closes, the beat starts again after it closes, and Escape is the open modal's, not the
// face-off's, so the tour never starts inside a menu. The mat behind the face-off is inert, so the menu cannot open.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { BRIEF_BELL_MS, heldTimer, otherModalOpen } from "../../app/mat/face-off-bell.ts";

const source = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

/** A clock the test moves by hand. */
function manualClock() {
  let now = 0, next = 1;
  const timers = new Map();
  return {
    set: (run, ms) => { timers.set(next, { at: now + ms, run }); return next++; },
    clear: (id) => timers.delete(id),
    advance(ms) { now += ms; for (const [id, timer] of [...timers]) if (timer.at <= now) { timers.delete(id); timer.run(); } },
  };
}

/** A page with the face-off and, optionally, other open modals: just what otherModalOpen asks of it. */
const page = (modals) => ({ querySelectorAll: () => modals });
const element = (children = []) => { const self = { contains: (other) => other === self || children.includes(other) }; return self; };

test("a menu opened during the face-off means no bell until it closes; after it closes the whole beat starts again", () => {
  const clock = manualClock();
  let rung = 0;
  const bell = heldTimer(BRIEF_BELL_MS, () => { rung += 1; }, clock);
  bell.hold(false);
  clock.advance(1000);
  bell.hold(true); // the menu opens
  clock.advance(5000);
  assert.equal(rung, 0, "no bell while the menu is open");
  bell.hold(false); // the menu closes
  clock.advance(BRIEF_BELL_MS - 1);
  assert.equal(rung, 0, "the beat started again; it did not carry the 1 s already waited");
  clock.advance(1);
  assert.equal(rung, 1);
  bell.hold(true); bell.hold(false); clock.advance(BRIEF_BELL_MS * 2);
  assert.equal(rung, 1, "it rings once");
});

test("another modal is any open <dialog> or aria-modal element except the face-off itself and what it holds", () => {
  const inner = {};
  const faceOff = element([inner]);
  const menu = element();
  assert.equal(otherModalOpen(faceOff, page([faceOff])), false);
  assert.equal(otherModalOpen(faceOff, page([faceOff, inner])), false);
  assert.equal(otherModalOpen(faceOff, page([faceOff, menu])), true);
  assert.match(source("app/mat/face-off-bell.ts"), /const MODALS = 'dialog\[open\], \[aria-modal="true"\]';/, "found by what it is, never by component name");
});

test("Escape closes the open menu, not the face-off or the tour; the mat behind the face-off is inert", () => {
  const faceOff = source("app/mat/face-off.tsx");
  assert.match(faceOff, /else if \(!otherModalOpen\(dialogRef\.current\)\) done\.current\(\);/, "Escape rings the bell only when no other modal is open");
  assert.match(faceOff, /const undoInert = dialogRef\.current \? inertAround\(\[dialogRef\.current\]\) : null;/);
  assert.match(faceOff, /observer\.observe\(document\.body, \{ subtree: true, childList: true, attributes: true, attributeFilter: \["open", "aria-modal"\] \}\);/, "watched, so a menu closing restarts the beat");
});
