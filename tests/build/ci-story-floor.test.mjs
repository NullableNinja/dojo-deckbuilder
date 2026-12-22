// CI runs the Story Auto floor (docs/decisions/story-auto-floor.md) in a job of its own beside verify, so its 7 minutes
// stay off verify's critical path: a 15-minute limit, never in deploy's needs, on every push to main, and on a pull
// request only when Story content, the Story engine or the check's own files changed (it reports success otherwise).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { filesForTier, jobTestFiles } from "../../scripts/check/run-tests.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const workflow = read(".github/workflows/deploy-pages.yml");
const FLOOR = "tests/story/story-auto-floor.test.mjs";

/** One job's block: from its "  name:" line to the next top-level job. */
function job(name) {
  const start = workflow.indexOf(`\n  ${name}:\n`);
  assert.ok(start >= 0, `the workflow has a ${name} job`);
  const next = workflow.slice(start + 1).search(/\n {2}[\w-]+:\n/);
  return next < 0 ? workflow.slice(start) : workflow.slice(start, start + 1 + next);
}

test("the floor runs in its own job, in neither test tier", () => {
  assert.deepEqual(jobTestFiles()["story-floor"], [FLOOR]);
  assert.deepEqual(filesForTier("story-floor"), [FLOOR]);
  assert.ok(!filesForTier("slow").includes(FLOOR) && !filesForTier("fast").includes(FLOOR), "not in verify's npm test or test:slow");
  assert.equal(JSON.parse(read("package.json")).scripts["test:story-floor"], "node scripts/check/run-tests.mjs story-floor");
});

test("the story-floor job: 15 minutes, beside verify, not in deploy's needs, and the floor plus its drift check", () => {
  const floor = job("story-floor");
  assert.match(floor, /timeout-minutes: 15\n/);
  assert.match(floor, /needs: art-intake\n/, "it waits on nothing but the art intake, as verify does");
  assert.match(floor, /run: npm run test:story-floor\n/);
  assert.doesNotMatch(floor, /continue-on-error/, "a new cell under its floor, or drift, fails the job");
  assert.match(job("deploy"), /needs: \[verify, accessibility, shell-check\]/, "the deploy does not wait for it");
  assert.doesNotMatch(job("verify"), /story-floor/);
});

test("on a pull request it plays only when Story content, the Story engine or the floor's own files changed; on main always", () => {
  const floor = job("story-floor");
  assert.match(floor, /if \[ "\$\{\{ github\.event_name \}\}" != "pull_request" \]; then echo "run=true"/, "every push to main plays it");
  for (const path of ["content/story/", "engine/story/", "scripts/story/", "tests/story/story-auto-floor", "tests/slow-tests\\.json"]) assert.ok(floor.includes(path), `${path} puts the floor in play`);
  const gated = floor.split("\n      - name: ").slice(3);
  assert.ok(gated.length >= 3 && gated.every((step) => step.includes("if: steps.paths.outputs.run == 'true'")), "every step after the decision waits on it, so the job still reports");
});
