// The axe probe (scripts/probes/a11y-axe.mjs) audits the Personnel files and a fighter's track (fighter ranks, #183)
// and the Forge's fighter workshop, so CI catches regressions there; the Personnel tab contrast fault (A11Y-D10) sat
// unseen until these were added.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const probe = readFileSync(new URL("../../scripts/probes/a11y-axe.mjs", import.meta.url), "utf8");

test("the probe audits Personnel, a fighter's Personnel track and the Forge fighter workshop", () => {
  for (const [key, hash] of [["personnel", "#personnel"], ["personnel-fighter", "#personnel/core-character-auntie-parry"], ["forge-fighter", "#forge/fighter"]]) {
    assert.ok(probe.includes(`{ key: "${key}", hash: "${hash}", ready: "h1, h2" }`), key);
  }
});
