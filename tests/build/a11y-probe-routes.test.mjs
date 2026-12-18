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

test("the probe audits the pages with the shared fighter picker (#239): Fundamentals, Jobs, Review and Duel", () => {
  // #fundamentals' folder-tab hints failed contrast on wide screens (A11Y-D19) while no route in the probe opened it.
  // At 390x844 the Duel's "Player 2" field rests under the sticky Start dock (A11Y-K1); CI audits at 360 and 1440.
  for (const key of ["fundamentals", "jobs", "review", "duel"]) assert.ok(probe.includes(`{ key: "${key}", hash: "#${key}", ready: "h1, h2" }`), key);
});
