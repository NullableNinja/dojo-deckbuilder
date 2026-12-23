// A plain pull request (no batch/ branch, no full-ci label) runs the slow checks its change can break, and nothing else
// (the lead, Dec 23): auto-floors and boss-bands start on every pull request and decide in their first step whether the
// change touches anything the check loads. A filter skips only what can't move its check, and over-triggers when in
// doubt (the code desk's review of #636): each is checked here against a trace of the files its check really loads
// (tests/helpers/trace-loads/), and dry runs play each decision step's own shell for made-up pull requests
// (tests/helpers/workflow-jobs.mjs dryRunPaths).
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import { dryRunPaths, jobRuns, workflowJob } from "../helpers/workflow-jobs.mjs";
import { filesForTier, jobTestFiles } from "../../scripts/check/run-tests.mjs";

const root = fileURLToPath(new URL("../../", import.meta.url));
const read = (path) => readFileSync(join(root, path), "utf8");
const ci = read(".github/workflows/ci.yml");
const plain = (changed) => ({ event: "pull_request", headRef: "speed/some-fix", changed });
const plays = async (check, event) => (await dryRunPaths(ci, DECIDES[check] ?? check, event)).plays;
/** The filter a job's decision step applies on a plain pull request, as a RegExp (grep -E and JS agree on its forms). */
/** The job that decides each check's paths: the Story floor decides in each of its two parts (decision B44). */
const DECIDES = { "auto-floors": "auto-floor-part", "boss-bands": "boss-bands" };
const plainFilter = { "auto-floors": "wide", "boss-bands": "own" };
const filterOf = (check) => new RegExp(workflowJob(ci, DECIDES[check]).match(new RegExp(`\\n {10}${plainFilter[check]}='([^']+)'\\n`))[1]);

/** The repository files a check loads as it starts, its worker threads included (tests/helpers/trace-loads/run.mjs). */
function tracedLoads(check) {
  const dir = mkdtempSync(join(tmpdir(), "trace-loads-"));
  try {
    const out = join(dir, "loads");
    execFileSync(process.execPath, ["--import", "./tests/helpers/trace-loads/preload.mjs", "tests/helpers/trace-loads/run.mjs", check], { cwd: root, env: { ...process.env, TRACE_LOADS_FILE: out }, stdio: ["ignore", "ignore", "inherit"] });
    const paths = readFileSync(out, "utf8").split("\n").filter((path) => path.startsWith(root)).map((path) => path.slice(root.length));
    return [...new Set(paths)].filter((path) => !path.startsWith("node_modules/") && !path.startsWith("tests/helpers/trace-loads/")).sort();
  } finally { rmSync(dir, { recursive: true, force: true }); }
}

for (const [check, expected] of [["auto-floors", ["engine/story/", "content/story/", "app/story/story-bout-play.ts", "scripts/lib/clustered-interval.mjs", "scripts/measure/story-credit-measure.mjs"]], ["boss-bands", ["engine/bosses/", "content/bosses/", "app/mat/engine-session.ts", "app/today/quarterly-raid.ts", "scripts/measure/boss-v3-bands.mjs"]]]) {
  test(`every file ${check} loads, its workers' included, puts it in play on a plain pull request`, { timeout: 120_000 }, () => {
    const loads = tracedLoads(check);
    for (const part of expected) assert.ok(loads.some((path) => path.startsWith(part)), `the trace reaches ${part} (${loads.length} files)`);
    const filter = filterOf(check);
    assert.deepEqual(loads.filter((path) => !filter.test(path)), [], `${check}'s filter misses files its check loads: widen it`);
  });
}

test("auto-floors on a plain pull request plays for anything the floor's bouts load", async () => {
  for (const path of ["content/story/packages/act-one-invoices/package.json", "content/story/auto-odds.json", "engine/story/chapter-run.mjs", "engine/bout/play.mjs", "engine/bots/policies.mjs", "engine/game.mjs", "scripts/story/auto-floor.mjs", "scripts/story/auto-odds-fit.mjs", "scripts/lib/clustered-interval.mjs", "scripts/measure/story-credit-measure.mjs", "app/story/story-bout-play.ts", "app/mat/engine-session.ts", "content/bosses/v3/encounters.json", "package-lock.json", "tests/story/story-auto-floor.test.mjs", ".github/workflows/ci.yml"]) assert.equal(await plays("auto-floors", plain([path])), true, `${path} plays the Story floor`);
  for (const path of ["README.md", "app/ui/globals.css", "app/shell/routing.ts", "docs/decisions/story-auto-floor.md", "tests/story/story-engine.test.mjs"]) assert.equal(await plays("auto-floors", plain([path])), false, `${path} stays light`);
  assert.match((await dryRunPaths(ci, "auto-floor-part", plain(["README.md"]))).printed, /not in play/, "a light run says why it did not play");
});

test("boss-bands on a plain pull request plays for anything the bands load", async () => {
  for (const path of ["content/bosses/v3/encounters.json", "engine/bosses/v3/content.mjs", "engine/bout/play.mjs", "engine/bots/policies.mjs", "app/mat/engine-session.ts", "app/today/quarterly-raid.ts", "app/ladder/run-seeds.ts", "app/ui/amount.ts", "package.json", "package-lock.json", "app/package.json", "scripts/measure/boss-v3-bands.mjs", "scripts/measure/boss-v3-band-worker.mjs", "tests/engine/boss-v3-balance.baseline.json", ".github/workflows/ci.yml"]) assert.equal(await plays("boss-bands", plain([path])), true, `${path} plays the bands`);
  for (const path of ["README.md", "app/ui/globals.css", "app/story/story-bout-play.ts", "scripts/story/auto-floor.mjs", "docs/bosses-v3.md"]) assert.equal(await plays("boss-bands", plain([path])), false, `${path} stays light`);
  assert.match((await dryRunPaths(ci, "boss-bands", plain(["README.md"]))).printed, /not in play/);
});

test("card content plays both gated jobs on a plain pull request", async () => {
  const cards = ["content/editions/second-printing/effects.json", "content/editions/second-printing/runtime.json", "content/editions/second-printing/source/published-models.json", "content/cards.json", "content/card-effects.json", "content/effects.json", "app/data/second-printing-play.json", "app/data/cards.json"];
  for (const job of ["auto-floors", "boss-bands"]) for (const path of cards) assert.equal(await plays(job, plain([path])), true, `${path} plays ${job}`);
});

test("a batch/ branch, the full-ci label, main and a manual run keep the full suite's reach", async () => {
  for (const event of [{ event: "pull_request", headRef: "batch/mat-polish" }, { event: "pull_request", headRef: "speed/x", labels: ["full-ci"] }]) {
    assert.equal(await plays("auto-floors", { ...event, changed: ["app/mat/engine-session.ts"] }), true);
    assert.equal(await plays("auto-floors", { ...event, changed: ["README.md"] }), false, "still nothing to play for a docs change");
    assert.equal(await plays("boss-bands", { ...event, changed: ["README.md"] }), true, "the bands were in the slow tier, which a full run always plays");
  }
  for (const event of ["push", "workflow_dispatch"]) for (const job of ["auto-floors", "boss-bands"]) assert.equal(await plays(job, { event, changed: [] }), true, `${event} plays ${job}`);
});

test("the gated jobs start on every pull request; job-floor and the rest of the full suite stay off a plain one", () => {
  for (const job of ["auto-floor-part", "boss-bands"]) {
    assert.equal(jobRuns(ci, job, plain([])), true, `${job} starts, then decides by paths`);
    // A Story floor part that does not play says so in its file, and keeps the file either way, for the verdict.
    const tail = job === "auto-floor-part" ? 2 : 0;
    const steps = workflowJob(ci, job).split("\n      - name: ").slice(3);
    const gated = steps.slice(0, steps.length - tail);
    assert.ok(gated.length >= 3 && gated.every((step) => step.includes("if: steps.paths.outputs.run == 'true'")), `${job}: every step after the decision waits on it, so the job still reports`);
    if (tail) {
      assert.match(steps.at(-2), /^Note that the floor is not in play\n {8}if: steps\.paths\.outputs\.run != 'true'\n/);
      assert.match(steps.at(-1), /^Keep this part's runs for the verdict\n {8}uses: actions\/upload-artifact@/);
    }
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
