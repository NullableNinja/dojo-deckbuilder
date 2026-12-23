// CI's verify job runs `npm run verify:fast`, the slow tier beside it (.github/workflows/ci.yml); `npm run verify`
// is both. The code-health ratchet (scripts/check/code-health.mjs) must be part of verify:fast (through verify:structure, which the deploy's verify:deploy runs too), so a rise fails the PR instead of surfacing at the next lane's local run.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const scripts = JSON.parse(readFileSync(new URL("../../package.json", import.meta.url), "utf8")).scripts;

test("npm run verify runs the code-health ratchet", () => {
  const steps = (name) => scripts[name].split("&&").map((step) => step.trim());
  assert.ok(steps("verify:fast").includes("npm run verify:structure"), `verify:fast is: ${scripts["verify:fast"]}`);
  assert.ok(steps("verify:structure").includes("npm run health"), `verify:structure is: ${scripts["verify:structure"]}`);
  assert.match(scripts.verify, /^npm run verify:fast && /, "the full verify starts with verify:fast");
  assert.equal(scripts.health, "node scripts/check/code-health.mjs", "health checks; it never re-records the baseline");
});
