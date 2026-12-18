// Effect tiers (app/ui/fx/fx-tier.ts): reduced motion, autopilot and the intensity setting decide how loud an effect is.
import { test } from "node:test";
import assert from "node:assert/strict";
import { fxFor, seeded } from "../../app/ui/fx/fx-tier.ts";

test("reduced motion always gives the static twin, whatever the intensity or autopilot", () => {
  for (const intensity of ["quiet", "standard", "high"]) for (const autopilot of [false, true]) {
    const fx = fxFor({ reduced: true, intensity, autopilot });
    assert.equal(fx.tier, "static");
    assert.equal(fx.animate, false);
  }
});

test("autopilot plays the quiet tier; otherwise the intensity setting decides", () => {
  assert.equal(fxFor({ reduced: false, intensity: "high", autopilot: true }).tier, "quiet");
  assert.equal(fxFor({ reduced: false, intensity: "high" }).tier, "high");
  assert.equal(fxFor({ reduced: false, intensity: "standard" }).tier, "standard");
});

test("fast mode halves the timing; louder tiers throw more pieces", () => {
  assert.equal(fxFor({ reduced: false, intensity: "standard", fast: true }).ms(500), 250);
  assert.equal(fxFor({ reduced: false, intensity: "standard" }).ms(500), 500);
  assert.ok(fxFor({ reduced: false, intensity: "high" }).pieces > fxFor({ reduced: false, intensity: "quiet" }).pieces);
});

test("seeded pieces repeat for the same seed", () => {
  const a = seeded(7), b = seeded(7);
  assert.deepEqual([a(), a(), a()], [b(), b(), b()]);
});
