// CI runs the slow test tier (tests/slow-tests.json) in a job of its own, test-slow, beside verify: back to back in one
// job they ran past verify's 20-minute limit and the run was cancelled. The tier still gates the deploy, and the local
// `npm run verify` still runs everything CI runs across both jobs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { deployNeeds, workflowJob } from "../helpers/workflow-jobs.mjs";
import { filesForTier } from "../../scripts/check/run-tests.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const scripts = JSON.parse(read("package.json")).scripts;
const workflow = read(".github/workflows/deploy-pages.yml");
const steps = (script) => script.split("&&").map((step) => step.trim());

test("verify:fast is verify without the slow tier, and verify is verify:fast then the slow tier", () => {
  assert.equal(scripts.verify, "npm run verify:fast && npm run test:slow");
  assert.ok(!steps(scripts["verify:fast"]).includes("npm run test:slow"), `verify:fast is: ${scripts["verify:fast"]}`);
  for (const step of ["npm run health", "npm test", "npm run workflow:check", "npm run build"]) assert.ok(steps(scripts["verify:fast"]).includes(step), `verify:fast runs ${step}`);
});

test("the verify job runs verify:fast, so the slow tier is not on its critical path", () => {
  const verify = workflowJob(workflow, "verify");
  assert.match(verify, /run: npm run verify:fast\n/);
  assert.doesNotMatch(verify, /test:slow|run: npm run verify\n/);
});

test("the test-slow job: beside verify, the slow tier on every run, and the deploy waits for it", () => {
  const slow = workflowJob(workflow, "test-slow");
  assert.match(slow, /needs: art-intake\n/, "it waits on nothing but the art intake, as verify does");
  assert.equal(slow.match(/ if: (.+)\n/)[1], workflowJob(workflow, "verify").match(/ if: (.+)\n/)[1], "it runs whenever verify runs");
  assert.match(slow, /timeout-minutes: 20\n/);
  assert.match(slow, /cache: npm\n/);
  assert.match(slow, /run: npm ci --no-audit --no-fund\n/);
  assert.match(slow, /run: npm run test:slow\n/);
  assert.doesNotMatch(slow, /continue-on-error/, "a failing slow test fails the job");
  assert.ok(deployNeeds(workflow).includes("test-slow"), `deploy needs: ${deployNeeds(workflow).join(", ")}`);
});

test("the slow tier starts its longest files first, so none of them starts last and sets the tier's wall time", () => {
  const seconds = new Map(JSON.parse(read("tests/slow-tests.json")).files.map(({ file, seconds: measured }) => [file, measured]));
  const order = filesForTier("slow").map((file) => seconds.get(file));
  assert.deepEqual(order, [...order].sort((a, b) => b - a));
});
