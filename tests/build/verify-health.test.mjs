// CI runs `npm run verify` (.github/workflows/deploy-pages.yml). The code-health ratchet (scripts/check/code-health.mjs)
// must be part of it, so a rise fails the PR instead of surfacing at the next lane's local run.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const scripts = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).scripts;

test("npm run verify runs the code-health ratchet", () => {
  const steps = scripts.verify.split("&&").map((step) => step.trim());
  assert.ok(steps.includes("npm run health"), `verify is: ${scripts.verify}`);
  assert.equal(scripts.health, "node scripts/check/code-health.mjs", "health checks; it never re-records the baseline");
});
