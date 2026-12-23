// A grudge match on the twist route (a lane stop { kind: "rival", twist: "elite" }) carries an elite twist, and a twist
// that sets its own difficulty step sets the bout's step (Ladder rules audit, finding 1): The Union Rep "Plays one step
// below the elite's difficulty", so it plays at the floor's own level, where before the grudge variant's step won and it
// played one above. With no step of its own, a twist leaves the variant's step (content/field-test.json rival.variants).
import "../equivalence/base-roster-pin.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import config from "../../content/field-test.json" with { type: "json" };
import { boutSetup, newRun, rivalFor, stopsFor, twistFor } from "../../engine/ladder/run.mjs";
import { stepUp } from "../../engine/ladder/kit.mjs";

/** Every elite twist in content, by its name (twistFor shows a twist's words, not its numbers). */
const TWISTS = new Map(Object.values(config.eliteTwists).filter(Array.isArray).flat().map((twist) => [twist.name, twist]));

/** Every twist-route grudge match over `seeds` runs, standing on it with its lane taken. */
function twistRouteGrudges(seeds) {
  const found = [];
  for (let seed = 1; seed <= seeds; seed += 1) {
    const run = newRun("DDB-CHR-CORE-001", seed, "2026-12-14T08:00:00Z");
    stopsFor(run).forEach((stop, index) => {
      if (stop.kind !== "rival" || stop.twist !== "elite") return;
      found.push({ seed, stop, run: { ...run, stop: index, lanes: { [stop.half]: stop.lane } } });
    });
  }
  return found;
}

test("on a twist-route grudge match, a twist's own difficulty step wins; otherwise the variant's", () => {
  let ownStep = 0, variantStep = 0;
  for (const { seed, stop, run } of twistRouteGrudges(6000)) {
    const twist = TWISTS.get(twistFor(run, run.stop)?.name);
    const variant = config.rival.variants.find((entry) => entry.title === rivalFor(run).title);
    const step = twist?.difficultyStep ?? variant?.difficultyStep ?? 1;
    const floor = config.floors[stop.floor].difficulty;
    const want = step ? stepUp(floor, step) : floor;
    assert.equal(boutSetup(run).difficulty, want, `seed ${seed}: ${variant?.title} with ${twist?.name ?? "no twist"} on floor ${stop.floor + 1}`);
    if (twist?.difficultyStep !== undefined) ownStep += 1; else variantStep += 1;
  }
  assert.ok(ownStep > 0, "some seeds deal The Union Rep on a grudge match");
  assert.ok(variantStep > 0);
});
