// The nightly Auto soak (docs/decisions/soak/auto-soak.md) runs on its own: once a night and by hand, never on a pull
// request or a push, so it is in no required check and the deploy never waits for it. Its job reads only, fits 45
// minutes, and uploads its summary and screenshots only when it fails. Nights rotate through its seed-and-day variants.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { workflowJob } from "../helpers/workflow-jobs.mjs";
import { SOAK_VARIANTS, soakScenarios, variantIndexFor } from "../../scripts/check/auto-soak-scenarios.mjs";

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
  assert.match(job, /npm run soak:auto -- --only "\$ONLY" --out "\$RUNNER_TEMP\/auto-soak" \$\{VARIANT:\+--variant "\$VARIANT"\}\n/);
  assert.match(job, /VARIANT: \$\{\{ inputs\.variant \}\}\n/, "the input reaches the shell through the environment, never inline");
  assert.match(job, /if: \$\{\{ failure\(\) \}\}\n\s+uses: actions\/upload-artifact@[^\n]+\n\s+with:\n\s+name: auto-soak-\$\{\{ matrix\.part\.key \}\}\n/);
  assert.doesNotMatch(read(".github/workflows/deploy-pages.yml"), /auto-soak|soak:auto/);
  assert.equal(JSON.parse(read("package.json")).scripts["soak:auto"], "node scripts/check/auto-soak.mjs");
});

test("it plays every live Story chapter of Acts I and II, one Ladder run, a Daily Bout, a Job Board contract and a Quick Duel", () => {
  const names = soakScenarios().map((scenario) => scenario.name);
  const story = names.filter((name) => name.startsWith("Story Act "));
  assert.ok(story.length >= 2 && story.some((name) => name.startsWith("Story Act I ")) && story.some((name) => name.startsWith("Story Act II ")), names.join(", "));
  assert.equal(new Set(story).size, story.length, "each chapter once");
  for (const mode of [/^Ladder run/, /^Daily Bout/, /^Job Board contract/, /^Quick Duel/]) assert.equal(names.filter((name) => mode.test(name)).length, 1, `${mode}`);
});

test("nights rotate through at least two variants, each with its own run seed, page seed and day", () => {
  assert.ok(SOAK_VARIANTS.length >= 2);
  for (const key of ["seed", "random", "day"]) assert.equal(new Set(SOAK_VARIANTS.map((variant) => variant[key])).size, SOAK_VARIANTS.length, `${key} differs`);
  const nights = Array.from({ length: SOAK_VARIANTS.length }, (_, at) => variantIndexFor(new Date(Date.UTC(2026, 11, 23 + at, 8, 7))));
  assert.equal(new Set(nights).size, SOAK_VARIANTS.length, "consecutive nights cover every variant");
});

// B46: one shared ceiling let the Story chapters (30 min on Dec 24) leave the mat bouts unplayed. Each part has its own
// job and ceiling, and every scenario belongs to exactly one part, so a new scenario can't fall between them.
test("the soak plays in two parts side by side, and every scenario is in exactly one of them", () => {
  const job = workflowJob(soak, "soak");
  assert.match(job, /fail-fast: false\n/);
  const parts = [...job.matchAll(/- \{ key: ([a-z-]+), name: [^,]+, only: '?([^'}]+?)'? \}/g)].map(([, key, only]) => ({ key, words: only.split(",") }));
  assert.deepEqual(parts.map((part) => part.key), ["story", "ladder-mat"]);
  for (const variant of SOAK_VARIANTS) for (const { name } of soakScenarios(variant)) {
    const homes = parts.filter((part) => part.words.some((word) => name.toLowerCase().includes(word)));
    assert.equal(homes.length, 1, `${name} is in ${homes.map((part) => part.key).join(", ") || "no part"}`);
  }
});
