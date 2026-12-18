// Vibration is a guarded enhancement: it never plays under reduced motion (setting or system) or "quiet" impact
// intensity, never where the browser has none, and a refusal is recorded, never thrown.
import assert from "node:assert/strict";
import test from "node:test";
import { haptic } from "../../app/ui/haptics.ts";

function stage({ motion, intensity, systemReduced = false, vibrate }) {
  const dataset = { ...(motion ? { motion } : {}), ...(intensity ? { effectIntensity: intensity } : {}) };
  globalThis.document = { documentElement: { dataset } };
  globalThis.window = { matchMedia: () => ({ matches: systemReduced }) };
  Object.defineProperty(globalThis.navigator, "vibrate", { value: vibrate, configurable: true, writable: true });
}

test("vibration plays only when motion and intensity allow it", () => {
  const calls = [];
  const vibrate = (pattern) => { calls.push(pattern); return true; };
  stage({ vibrate }); assert.equal(haptic(10), true);
  stage({ vibrate, motion: "reduced" }); assert.equal(haptic(10), false);
  stage({ vibrate, systemReduced: true }); assert.equal(haptic(10), false);
  stage({ vibrate, intensity: "quiet" }); assert.equal(haptic(10), false);
  stage({ vibrate, intensity: "high" }); assert.equal(haptic([5, 5]), true);
  assert.deepEqual(calls, [10, [5, 5]]);
});

test("no vibration support, or a refusal, is quiet", () => {
  stage({ vibrate: undefined }); assert.equal(haptic(10), false);
  stage({ vibrate: () => { throw new Error("needs a tap"); } }); assert.equal(haptic(10), false);
});
