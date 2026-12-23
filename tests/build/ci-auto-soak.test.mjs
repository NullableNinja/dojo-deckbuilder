// The nightly Auto soak (docs/decisions/soak/auto-soak.md) runs on its own: once a night and by hand, never on a pull
// request or a push, so it is in no required check and the deploy never waits for it. Its job reads only, fits 45
// minutes, and uploads its summary and screenshots only when it fails.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { workflowJob } from "../helpers/workflow-jobs.mjs";
import { soakScenarios } from "../../scripts/check/auto-soak-scenarios.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const soak = read(".github/workflows/auto-soak.yml");

test("the soak runs nightly near 08:00 UTC and by hand, never on a pull request or a push", () => {
  const triggers = soak.slice(soak.indexOf("\non:\n"), soak.indexOf("\npermissions:"));
  assert.match(triggers, /schedule:\n {4}- cron: '\d{1,2} (7|8) \* \* \*'\n/);
  assert.match(triggers, /workflow_dispatch:/);
  assert.doesNotMatch(triggers, /pull_request|push:/);
});

test("its job reads only, fits 45 minutes, and the deploy workflow never mentions it", () => {
  assert.match(soak, /\npermissions:\n {2}contents: read\n/);
  assert.doesNotMatch(soak, /:\s*write/);
  const job = workflowJob(soak, "soak");
  assert.match(job, /timeout-minutes: 45\n/);
  assert.match(job, /run: npm run soak:auto -- --out "\$RUNNER_TEMP\/auto-soak"\n/);
  assert.match(job, /if: \$\{\{ failure\(\) \}\}\n\s+uses: actions\/upload-artifact@/);
  assert.doesNotMatch(read(".github/workflows/deploy-pages.yml"), /auto-soak|soak:auto/);
  assert.equal(JSON.parse(read("package.json")).scripts["soak:auto"], "node scripts/check/auto-soak.mjs");
});

test("it plays every live Story chapter of Acts I and II, one Ladder run, a Daily Bout and a Job Board contract", () => {
  const names = soakScenarios().map((scenario) => scenario.name);
  const story = names.filter((name) => name.startsWith("Story Act "));
  assert.ok(story.length >= 2 && story.some((name) => name.startsWith("Story Act I ")) && story.some((name) => name.startsWith("Story Act II ")), names.join(", "));
  assert.equal(new Set(story).size, story.length, "each chapter once");
  for (const mode of [/^Ladder run/, /^Daily Bout/, /^Job Board contract/]) assert.equal(names.filter((name) => mode.test(name)).length, 1, `${mode}`);
});
