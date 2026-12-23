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
/** Every step a script runs, its own `npm run <script>` steps opened up (verify:fast → verify:structure → health, …). */
const allSteps = (name) => steps(scripts[name]).flatMap((step) => {
  const nested = step.match(/^npm run ([\w:-]+)$/)?.[1];
  return nested && /^verify:/.test(nested) ? allSteps(nested) : [step];
});
/** verify:structure, step by step: the quick checks both verify jobs run before the build (the generated-data diff too). */
const STRUCTURE = ["npm run check:node", "npm run health", "npm run game:generate", "npm run game:check", "npm run content:check", "git diff --exit-code -- content/card-effects.json app/data", "npm run workflow:check"];

test("verify:structure is exactly the quick checks, the generated-data drift check included", () => {
  assert.deepEqual(steps(scripts["verify:structure"]), STRUCTURE);
});

test("verify:fast is verify without the slow tier, and verify is verify:fast then the slow tier", () => {
  assert.equal(scripts.verify, "npm run verify:fast && npm run test:slow");
  assert.ok(!allSteps("verify:fast").includes("npm run test:slow"), `verify:fast is: ${scripts["verify:fast"]}`);
  for (const step of [...STRUCTURE, "npm test", "npm run build"]) assert.ok(allSteps("verify:fast").includes(step), `verify:fast runs ${step}`);
});

test("the deploy's verify:deploy keeps the structural checks and the build (budgets included), and drops only the fast tier", () => {
  for (const step of [...STRUCTURE, "npm run build"]) assert.ok(allSteps("verify:deploy").includes(step), `verify:deploy runs ${step}`);
  assert.deepEqual(allSteps("verify:deploy").filter((step) => !allSteps("verify:fast").includes(step)), [], "nothing verify:fast lacks");
  assert.deepEqual(allSteps("verify:fast").filter((step) => !allSteps("verify:deploy").includes(step)), ["npm test"], "the fast tier is the only difference");
  // The build is where the budgets live: the type check, the bundle budget and the layer order.
  for (const check of ["tsc --noEmit", "vite build", "scripts/check/check-bundle-budget.mjs", "scripts/check/check-layer-order.mjs"]) assert.ok(scripts.build.includes(check), `npm run build runs ${check}`);
});

test("both verify jobs use the shared action: ci.yml runs verify:fast, the Pages deploy verify:deploy", () => {
  const action = read(".github/actions/verify/action.yml");
  assert.match(action, /\n    default: verify:fast\n/);
  assert.match(action, /run: npm run "\$VERIFY_SCRIPT"\n      env:\n        VERIFY_SCRIPT: \$\{\{ inputs\.script \}\}\n/);
  assert.doesNotMatch(action, /test:slow/);
  const ci = workflowJob(workflow, "verify");
  assert.match(ci, /uses: \.\/\.github\/actions\/verify\n/);
  assert.doesNotMatch(ci, /script:/, "ci.yml's verify runs the default, verify:fast, with the fast tier");
  assert.match(workflowJob(deploy, "verify"), /uses: \.\/\.github\/actions\/verify\n        with:\n          script: verify:deploy\n/);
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
