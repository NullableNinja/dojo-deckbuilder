// The pass-and-play handoff holds the shell from the moment the device must change hands (P2-05), so a scene change
// waits behind the privacy cover and opens for the player who takes the device.
import assert from "node:assert/strict";
import test from "node:test";
import { shellOverlayHeld } from "../../app/shell/shell-busy.ts";
import { handoffHold } from "../../app/play/handoff-hold.ts";

test("raise holds the shell once, lower lets it go", () => {
  const hold = handoffHold();
  assert.equal(shellOverlayHeld(), false);
  hold.raise();
  assert.equal(shellOverlayHeld(), true);
  hold.raise();
  hold.lower();
  assert.equal(shellOverlayHeld(), false, "a second raise added no second hold");
  hold.lower();
  assert.equal(shellOverlayHeld(), false);
});
