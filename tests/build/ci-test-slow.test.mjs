// CI runs the slow test tier (tests/slow-tests.json) in a job of its own, test-slow, beside verify: back to back in one
// job they ran past verify's 20-minute limit and the run was cancelled. A required check on pull requests; on main it
// reports beside the deploy (.github/workflows/deploy-pages.yml waits for verify alone). The local `npm run verify` still
// runs everything CI runs across both jobs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { deployNeeds, workflowJob } from "../helpers/workflow-jobs.mjs";
import { filesForTier, slowTierPart } from "../../scripts/check/run-tests.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const scripts = JSON.parse(read("package.json")).scripts;
const workflow = read(".github/workflows/ci.yml");
const deploy = read(".github/workflows/deploy-pages.yml");
const steps = (script) => script.split("&&").map((step) => step.trim());

test("verify:fast is verify without the slow tier, and verify is verify:fast then the slow tier", () => {
  assert.equal(scripts.verify, "npm run verify:fast && npm run test:slow");
  assert.ok(!steps(scripts["verify:fast"]).includes("npm run test:slow"), `verify:fast is: ${scripts["verify:fast"]}`);
  for (const step of ["npm run health", "npm test", "npm run workflow:check", "npm run build"]) assert.ok(steps(scripts["verify:fast"]).includes(step), `verify:fast runs ${step}`);
});

test("both verify jobs run verify:fast from one shared action, so the slow tier is not on their critical path", () => {
  const action = read(".github/actions/verify/action.yml");
  assert.match(action, /run: npm run verify:fast\n/);
  assert.doesNotMatch(action, /test:slow|run: npm run verify\n/);
  for (const [name, text] of [["ci.yml", workflow], ["deploy-pages.yml", deploy]]) {
    assert.match(workflowJob(text, "verify"), /uses: \.\/\.github\/actions\/verify\n/, `${name}: verify uses the shared action`);
  }
});

test("the test-slow job: beside verify, the slow tier with the full suite, and not a deploy gate", () => {
  const slow = workflowJob(workflow, "test-slow");
  assert.doesNotMatch(slow, /\n    needs: /, "it waits on nothing, as verify does");
  assert.match(slow, /\n    if: github\.event_name != 'pull_request' \|\| startsWith\(github\.head_ref, 'batch\/'\) \|\| contains\(github\.event\.pull_request\.labels\.\*\.name, 'full-ci'\)\n/, "the full suite's condition (tests/build/ci-required-checks.test.mjs)");
  assert.match(slow, /timeout-minutes: 20\n/);
  assert.match(slow, /cache: npm\n/);
  assert.match(slow, /run: npm ci --no-audit --no-fund\n/);
  assert.match(slow, /name: test-slow \(\$\{\{ matrix\.part \}\} of 2\)\n/);
  assert.match(slow, /matrix:\n        part: \[1, 2\]\n/);
  assert.match(slow, /fail-fast: false\n/, "one part failing still lets the other report");
  assert.match(slow, /run: npm run test:slow -- --part \$\{\{ matrix\.part \}\}\/2\n/);
  assert.doesNotMatch(slow, /continue-on-error/, "a failing slow test fails the job");
  assert.ok(!deployNeeds(deploy).includes("test-slow"), `deploy needs: ${deployNeeds(deploy).join(", ")}`);
});

test("the slow tier's two parts are the whole tier, each file in one part, and about as long as each other", () => {
  const seconds = new Map(JSON.parse(read("tests/slow-tests.json")).files.map(({ file, seconds: measured }) => [file, measured]));
  const parts = [slowTierPart(1, 2), slowTierPart(2, 2)];
  assert.deepEqual(parts.flat().sort(), [...filesForTier("slow")].sort());
  assert.equal(new Set(parts.flat()).size, parts.flat().length, "no file in both parts");
  const [first, second] = parts.map((files) => files.reduce((sum, file) => sum + seconds.get(file), 0));
  const longestFile = Math.max(...seconds.values());
  assert.ok(Math.abs(first - second) <= longestFile, `parts of ${first} s and ${second} s`);
});
