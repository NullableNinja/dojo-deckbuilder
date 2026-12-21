// The dock's settle window (P2-01): for a moment after the dock's actions change, a tap lands nowhere, so a double tap
// can't skip a phase or spend a scene ability that appeared under the finger.
import assert from "node:assert/strict";
import test from "node:test";
import { DOCK_SETTLE_MS, dockChanged, dockSignature, dockTap, settleStart, tapLands } from "../../app/mat/dock-settle.ts";

test("a tap inside the settle window after a change is held; one after it lands", () => {
  assert.equal(tapLands(0, 120), false);
  assert.equal(tapLands(0, 250), false);
  assert.equal(tapLands(0, DOCK_SETTLE_MS - 1), false);
  assert.equal(tapLands(0, 400), false, "the scanner's slowest double tap");
  assert.equal(tapLands(0, DOCK_SETTLE_MS), true);
  assert.equal(tapLands(0, 500), true);
  assert.equal(tapLands(1000, 1500), true);
  assert.equal(tapLands(null, 5), true, "a dock that never changed takes every tap");
});

test("the signature changes when a scene chip appears and is keyed on ids, not labels", () => {
  const proceed = [{ id: "proceed-yell", label: "Start attacking →" }];
  const before = dockSignature(proceed, []);
  assert.notEqual(dockSignature(proceed, [{ id: "scene-1", label: "Use the scene" }]), before);
  assert.equal(dockSignature([{ id: "proceed-yell", label: "Start attacking →" }], []), before);
  assert.equal(dockSignature([{ id: "proceed-yell", label: "Something else" }], []), before);
  assert.notEqual(dockSignature([{ id: "proceed-ascend", label: "Start attacking →" }], []), before);
});

// The window opens only after a pointer tap on the dock itself changed the dock (review 2.1): a double tap on the same
// spot and a chip that appears under the finger stay held; a pick in the hand, then Declare, and the keyboard land at once.
const tapThenChange = (gapToChange = 16) => {
  const tapped = dockTap(settleStart(), 1000, true);
  assert.equal(tapped.lands, true, "the first tap on the dock lands");
  return dockChanged(tapped.state, 1000 + gapToChange);
};

test("a double tap on the dock's button: the second tap, on the new action under the finger, is held", () => {
  const changed = tapThenChange();
  for (const gap of [120, 250, 400]) assert.equal(dockTap(changed, 1000 + gap, true).lands, false, `${gap} ms`);
  assert.equal(dockTap(changed, 1016 + DOCK_SETTLE_MS, true).lands, true, "a read-then-tap after the window lands");
});

test("a hand card picked, then Declare 100 to 350 ms later, lands: the change came from outside the dock", () => {
  const selected = dockChanged(settleStart(), 1000);
  for (const gap of [100, 250, 350]) assert.equal(dockTap(selected, 1000 + gap, true).lands, true, `${gap} ms`);
});

test("the keyboard is never held: Enter, then Enter on the new dock button", () => {
  const byKey = dockTap(settleStart(), 1000, false);
  assert.equal(byKey.lands, true);
  const changed = dockChanged(byKey.state, 1016);
  assert.equal(dockTap(changed, 1100, false).lands, true, "Enter 100 ms later lands");
  assert.equal(dockTap(tapThenChange(), 1100, false).lands, true, "Enter lands even inside a pointer's window");
});

test("the dock's first appearance opens no window, and a dock tap only arms the change it causes", () => {
  assert.equal(dockTap(settleStart(), 5, true).lands, true);
  const tapped = dockTap(settleStart(), 1000, true).state;
  const later = dockChanged(tapped, 1000 + DOCK_SETTLE_MS + 1);
  assert.equal(dockTap(later, 1000 + DOCK_SETTLE_MS + 50, true).lands, true, "a change long after the tap is not the tap's");
  const once = dockChanged(dockChanged(tapped, 1016), 3000);
  assert.equal(dockTap(once, 3100, true).lands, true, "the next change, with no new dock tap, opens no window");
});
