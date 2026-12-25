// The nightly Auto soak (docs/decisions/soak/auto-soak.md) runs on its own: once a night and by hand, never on a pull
// request or a push, so it is in no required check and the deploy never waits for it. Its job reads only, fits 45
// minutes, and uploads its summary and screenshots only when it fails. Nights rotate through its seed-and-day variants.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { workflowJob } from "../helpers/workflow-jobs.mjs";
import { execFileSync } from "node:child_process";
import { SOAK_VARIANTS, soakParts, soakScenarios, variantIndexFor } from "../../scripts/check/auto-soak-scenarios.mjs";
import { indexPackage } from "../../engine/story/package.mjs";
import { arcLive } from "../../engine/story/availability.mjs";
import { loadPackage } from "../../scripts/lib/story-package-fs.mjs";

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
  assert.match(job, /npm run soak:auto -- --part "\$PART" --out "\$RUNNER_TEMP\/auto-soak" \$\{VARIANT:\+--variant "\$VARIANT"\}\n/);
  assert.match(job, /VARIANT: \$\{\{ inputs\.variant \}\}\n/, "the input reaches the shell through the environment, never inline");
  assert.match(job, /if: \$\{\{ failure\(\) \}\}\n\s+uses: actions\/upload-artifact@[^\n]+\n\s+with:\n\s+name: auto-soak-\$\{\{ matrix\.part\.key \}\}\n/);
  assert.doesNotMatch(read(".github/workflows/deploy-pages.yml"), /auto-soak|soak:auto/);
  assert.equal(JSON.parse(read("package.json")).scripts["soak:auto"], "node scripts/check/auto-soak.mjs");
});

/** Every live chapter and its act, read from the package on its own, not through the soak's code. */
function liveChapters() {
  const pkg = indexPackage(loadPackage("act-one-invoices"));
  return [...pkg.arcs].filter(([arcId]) => arcLive(pkg, arcId)).flatMap(([, arc]) => arc.chapters.map((chapterId) => ({ chapterId, act: arc.act })));
}

test("it plays every live Story chapter, one Ladder run, a Daily Bout, a Job Board contract and a Quick Duel", () => {
  const names = soakScenarios().map((scenario) => scenario.name);
  const story = names.filter((name) => name.startsWith("Story Act "));
  assert.deepEqual(story.toSorted(), liveChapters().map(({ chapterId, act }) => `Story Act ${act} ${chapterId}`).toSorted());
  for (const mode of [/^Ladder run/, /^Daily Bout/, /^Job Board contract/, /^Quick Duel/]) assert.equal(names.filter((name) => mode.test(name)).length, 1, `${mode}`);
});

test("nights rotate through at least two variants, each with its own run seed, page seed and day", () => {
  assert.ok(SOAK_VARIANTS.length >= 2);
  for (const key of ["seed", "random", "day"]) assert.equal(new Set(SOAK_VARIANTS.map((variant) => variant[key])).size, SOAK_VARIANTS.length, `${key} differs`);
  const nights = Array.from({ length: SOAK_VARIANTS.length }, (_, at) => variantIndexFor(new Date(Date.UTC(2026, 11, 23 + at, 8, 7))));
  assert.equal(new Set(nights).size, SOAK_VARIANTS.length, "consecutive nights cover every variant");
});

// B46, B47: one shared ceiling let the Story chapters (30 min on Dec 24) leave the mat bouts unplayed. Each part is its
// own job with its own ceiling: one per live act, read from the package, so a new act gets its own part, and one for the
// Ladder run with the mat bouts.
test("the workflow runs one job per part, listed by the soak itself", () => {
  const job = workflowJob(soak, "soak");
  assert.match(job, /needs: parts\n/);
  assert.match(job, /fail-fast: false\n\s+matrix:\n\s+part: \$\{\{ fromJSON\(needs\.parts\.outputs\.parts\) \}\}\n/);
  // The list is taken on its own line under set -e, so a crash fails the parts step itself (an echo of $(...) would
  // succeed with an empty list and fail later, as a fromJSON error).
  assert.match(workflowJob(soak, "parts"), /run: \|\n\s+set -euo pipefail\n\s+parts=\$\(node scripts\/check\/auto-soak\.mjs --parts\)\n\s+echo "parts=\$parts" >> "\$GITHUB_OUTPUT"\n/);
  for (const index of SOAK_VARIANTS.keys()) {
    const listed = JSON.parse(execFileSync(process.execPath, ["scripts/check/auto-soak.mjs", "--parts", "--variant", String(index)], { cwd: new URL("../..", import.meta.url), encoding: "utf8" }));
    assert.deepEqual(listed, soakParts(SOAK_VARIANTS[index]));
  }
});

test("every live chapter plays in its act's part, each act has one part, and the Ladder and the mat share the last", () => {
  const acts = [...new Set(liveChapters().map(({ act }) => act))];
  for (const variant of SOAK_VARIANTS) {
    const parts = soakParts(variant);
    assert.deepEqual(parts.slice(0, -1).map((part) => part.key).toSorted(), acts.map((act) => `story-act-${act.toLowerCase()}`).toSorted());
    assert.equal(parts.at(-1).key, "ladder-mat");
    assert.equal(new Set(parts.map((part) => part.key)).size, parts.length, "each part once");
    const scenarios = soakScenarios(variant);
    for (const { chapterId, act } of liveChapters()) {
      const homes = scenarios.filter((scenario) => scenario.name === `Story Act ${act} ${chapterId}`);
      assert.deepEqual(homes.map((scenario) => scenario.part.key), [`story-act-${act.toLowerCase()}`], `${chapterId} plays once, in Act ${act}'s part`);
    }
    for (const scenario of scenarios.filter((entry) => !entry.name.startsWith("Story "))) assert.equal(scenario.part.key, "ladder-mat", scenario.name);
  }
});
