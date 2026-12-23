// A plain pull request (no batch/ branch, no full-ci label) runs the slow checks its change can break, and nothing else
// (the lead, Dec 23): auto-floors when Story content, the Story engine, a floor script or the calibration changes, and
// boss-bands when boss content or the engine changes; both when card content changes (the canonical card JSON or the
// generated data in app/data/: Cards' #583 moved a boss cell through them). Both jobs start on every pull request and decide in their first
// step; these dry runs play that step's own shell for made-up pull requests (tests/helpers/workflow-jobs.mjs).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { dryRunPaths, jobRuns, workflowJob } from "../helpers/workflow-jobs.mjs";
import { filesForTier, jobTestFiles } from "../../scripts/check/run-tests.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const ci = read(".github/workflows/ci.yml");
const plain = (changed) => ({ event: "pull_request", headRef: "speed/some-fix", changed });
const plays = async (job, event) => (await dryRunPaths(ci, job, event)).plays;
/** Card content: the canonical JSON and the generated data the engine loads (the files #583 changed among them). */
const CARD_CONTENT = ["content/editions/second-printing/effects.json", "content/editions/second-printing/runtime.json", "content/editions/second-printing/source/published-models.json", "content/cards.json", "content/card-effects.json", "content/card-effects/strikes.json", "content/effects.json", "app/data/second-printing-play.json", "app/data/cards.json"];

test("card content plays both gated jobs on a plain pull request", async () => {
  for (const job of ["auto-floors", "boss-bands"]) for (const path of CARD_CONTENT) assert.equal(await plays(job, plain([path])), true, `${path} plays ${job}`);
  for (const job of ["auto-floors", "boss-bands"]) for (const path of ["content/cosmetics.json", "app/ui/card-face.tsx", "docs/decisions/cards-printed-text-wins.md"]) assert.equal(await plays(job, plain([path])), false, `${path} stays light for ${job}`);
});

test("auto-floors on a plain pull request plays for Story content, the Story engine, the floor scripts and the calibration", async () => {
  for (const path of ["content/story/packages/act-one-invoices/package.json", "content/story/auto-odds.json", "content/story/auto-floor-known.json", "engine/story/chapter-run.mjs", "scripts/story/auto-floor.mjs", "scripts/story/check-auto-floor.mjs", "scripts/story/auto-odds-fit.mjs", "scripts/today/job-floor.mjs", "tests/story/story-auto-floor.test.mjs", ".github/workflows/ci.yml"]) assert.equal(await plays("auto-floors", plain([path])), true, `${path} plays the Story floor`);
  for (const path of ["README.md", "app/ui/globals.css", "app/mat/engine-session.ts", "engine/bout/play.mjs", "content/bosses/v3/encounters.json", "docs/decisions/story-auto-floor.md", "tests/story/story-engine.test.mjs"]) assert.equal(await plays("auto-floors", plain([path])), false, `${path} stays light`);
  const { printed } = await dryRunPaths(ci, "auto-floors", plain(["README.md"]));
  assert.match(printed, /not in play/, "a light run says why it did not play");
});

test("boss-bands on a plain pull request plays for boss content or the engine", async () => {
  for (const path of ["content/bosses/v3/encounters.json", "content/bosses/roster.json", "engine/bosses/v3/content.mjs", "engine/bout/play.mjs", "engine/story/chapter-run.mjs", "scripts/measure/boss-v3-bands.mjs", "tests/engine/boss-v3-balance.baseline.json", ".github/workflows/ci.yml"]) assert.equal(await plays("boss-bands", plain([path])), true, `${path} plays the bands`);
  for (const path of ["README.md", "app/play/play-setup.tsx", "content/story/auto-odds.json", "scripts/story/auto-floor.mjs", "docs/bosses-v3.md"]) assert.equal(await plays("boss-bands", plain([path])), false, `${path} stays light`);
});

test("a batch/ branch, the full-ci label, main and a manual run keep the full suite's reach", async () => {
  for (const event of [{ event: "pull_request", headRef: "batch/mat-polish" }, { event: "pull_request", headRef: "speed/x", labels: ["full-ci"] }]) {
    assert.equal(await plays("auto-floors", { ...event, changed: ["app/mat/engine-session.ts"] }), true, "the wide filter: anything the floor's bouts load");
    assert.equal(await plays("auto-floors", { ...event, changed: ["README.md"] }), false, "still nothing to play for a docs change");
    assert.equal(await plays("boss-bands", { ...event, changed: ["README.md"] }), true, "the bands were in the slow tier, which a full run always plays");
  }
  for (const event of ["push", "workflow_dispatch"]) for (const job of ["auto-floors", "boss-bands"]) assert.equal(await plays(job, { event, changed: [] }), true, `${event} plays ${job}`);
});

test("the gated jobs start on every pull request; job-floor and the rest of the full suite stay off a plain one", () => {
  for (const job of ["auto-floors", "boss-bands"]) {
    assert.equal(jobRuns(ci, job, plain([])), true, `${job} starts, then decides by paths`);
    const gated = workflowJob(ci, job).split("\n      - name: ").slice(3);
    assert.ok(gated.length >= 3 && gated.every((step) => step.includes("if: steps.paths.outputs.run == 'true'")), `${job}: every step after the decision waits on it, so the job still reports`);
  }
  for (const job of ["shell-check-part", "test-slow", "job-floor", "battle-perf"]) assert.equal(jobRuns(ci, job, plain([])), false, `${job} stays off a plain pull request`);
});

test("the bands run in a job of their own, in neither test tier, within the 25-minute limit", () => {
  const file = "tests/engine/boss-v3-balance.test.mjs";
  assert.deepEqual(jobTestFiles()["boss-bands"], [file]);
  assert.ok(!filesForTier("slow").includes(file) && !filesForTier("fast").includes(file), "not played twice");
  assert.equal(JSON.parse(read("package.json")).scripts["test:boss-bands"], "node scripts/check/run-tests.mjs boss-bands");
  const job = workflowJob(ci, "boss-bands");
  assert.match(job, /timeout-minutes: 25\n/);
  assert.match(job, /run: npm run test:boss-bands\n/);
  assert.doesNotMatch(job, /continue-on-error|\n {4}needs: /);
  const seconds = JSON.parse(read("tests/slow-tests.json")).jobs["boss-bands"][0].seconds;
  assert.ok(seconds < 25 * 60 / 2, `measured ${seconds} s: well inside the limit`);
});
