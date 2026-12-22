// CI's verify job runs `npm run verify:fast`, the slow tier beside it (.github/workflows/deploy-pages.yml); `npm run verify`
// is both. The code-health ratchet (scripts/check/code-health.mjs) must be part of verify:fast, so a rise fails the PR instead of surfacing at the next lane's local run.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const scripts = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).scripts;

test("npm run verify runs the code-health ratchet", () => {
  const steps = scripts["verify:fast"].split("&&").map((step) => step.trim());
  assert.ok(steps.includes("npm run health"), `verify:fast is: ${scripts["verify:fast"]}`);
  assert.match(scripts.verify, /^npm run verify:fast && /, "the full verify starts with verify:fast");
  assert.equal(scripts.health, "node scripts/check/code-health.mjs", "health checks; it never re-records the baseline");
});
