// The dock's settle window (P2-01): for a moment after the dock's actions change, a tap lands nowhere, so a double tap
// can't skip a phase or spend a scene ability that appeared under the finger.
import assert from "node:assert/strict";
import test from "node:test";
import { DOCK_SETTLE_MS, dockSignature, tapLands } from "../../app/mat/dock-settle.ts";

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
  const proceed = [{ id: "proceed-yell", label: "Proceed to Yell" }];
  const before = dockSignature(proceed, []);
  assert.notEqual(dockSignature(proceed, [{ id: "scene-1", label: "Use the scene" }]), before);
  assert.equal(dockSignature([{ id: "proceed-yell", label: "Proceed to Yell" }], []), before);
  assert.equal(dockSignature([{ id: "proceed-yell", label: "Something else" }], []), before);
  assert.notEqual(dockSignature([{ id: "proceed-ascend", label: "Proceed to Yell" }], []), before);
});
