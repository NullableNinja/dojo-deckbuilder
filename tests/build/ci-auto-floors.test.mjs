// CI runs Auto's real-engine floors in jobs of their own beside verify, so their minutes stay off verify's critical
// path: the Story Auto floor (docs/decisions/story-auto-floor.md) in two auto-floor-part jobs judged together by
// auto-floors (decision B44), and the Job Board floor
// (docs/decisions/job-board-floor.md) in two job-floor shards side by side. Never in deploy's needs; on every push to
// main, and on a full pull request run whenever anything their bouts load changed (they report success otherwise). A
// plain pull request's narrower filter for auto-floors is pinned in tests/build/ci-path-gates.test.mjs.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { deployNeeds, workflowJob } from "../helpers/workflow-jobs.mjs";
import { filesForTier, jobTestFiles } from "../../scripts/check/run-tests.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const workflow = read(".github/workflows/ci.yml");
const deploy = read(".github/workflows/deploy-pages.yml");
const FLOORS = { "auto-floors": ["tests/story/story-auto-floor.test.mjs"], "job-floor": ["tests/today/job-board-floor.test.mjs"] };

const job = (name) => workflowJob(workflow, name);

test("the floors run in their own jobs, in neither test tier", () => {
  for (const [name, files] of Object.entries(FLOORS)) {
    assert.deepEqual(jobTestFiles()[name], files);
    assert.deepEqual(filesForTier(name), files);
    for (const floor of files) assert.ok(!filesForTier("slow").includes(floor) && !filesForTier("fast").includes(floor), `${floor}: not in verify's npm test or test:slow`);
    assert.equal(JSON.parse(read("package.json")).scripts[`test:${name}`], `node scripts/check/run-tests.mjs ${name}`);
  }
});

test("the Story floor plays in two parts beside verify, and auto-floors judges them together; no deploy waits on either", () => {
  const part = job("auto-floor-part");
  assert.match(part, /name: auto-floor-part \(\$\{\{ matrix\.shard \}\} of 2\)\n/);
  assert.match(part, /timeout-minutes: 15\n/);
  assert.match(part, /fail-fast: false\n/, "one part failing still lets the other report");
  assert.match(part, /shard: \[1, 2\]\n/);
  assert.doesNotMatch(part, /\n    needs: /, "it waits on nothing, as verify does");
  assert.match(part, /AUTO_FLOOR_SHARD: \$\{\{ matrix\.shard \}\}\/2\n {10}AUTO_FLOOR_OUT: \$\{\{ runner\.temp \}\}\/auto-floor-shard-\$\{\{ matrix\.shard \}\}\.json\n {8}run: npm run test:auto-floors\n/);
  assert.match(part, /name: auto-floor-shard-\$\{\{ matrix\.shard \}\}\n {10}path: \$\{\{ runner\.temp \}\}\/auto-floor-shard-\$\{\{ matrix\.shard \}\}\.json\n {10}if-no-files-found: error\n/);
  const verdict = job("auto-floors");
  assert.match(verdict, /needs: auto-floor-part\n/);
  assert.match(verdict, /timeout-minutes: 10\n/);
  assert.match(verdict, /pattern: auto-floor-shard-\*\n {10}merge-multiple: true\n/);
  assert.match(verdict, /AUTO_FLOOR_JOIN: \$\{\{ runner\.temp \}\}\/auto-floor-shards\n {8}run: npm run test:auto-floors\n/);
  for (const name of ["auto-floor-part", "auto-floors"]) assert.doesNotMatch(job(name), /continue-on-error/, `${name}: a new cell under its floor, or drift, fails it`);
  for (const floor of ["auto-floor-part", ...Object.keys(FLOORS)]) assert.ok(!deployNeeds(deploy).includes(floor), `the deploy does not wait for ${floor}`);
  assert.doesNotMatch(job("verify"), /auto-floor|job-floor/);
});

test("the Job Board floor runs in two shards named job-floor (1 of 2) and (2 of 2), side by side", () => {
  const floor = job("job-floor");
  assert.match(floor, /name: job-floor \(\$\{\{ matrix\.shard \}\} of 2\)\n/, "the check names the lead's merge loop requires");
  assert.match(floor, /fail-fast: false\n/, "one shard failing still lets the other report");
  assert.match(floor, /shard: \[1, 2\]\n/);
  assert.match(floor, /JOB_FLOOR_SHARD: \$\{\{ matrix\.shard \}\}\/2\n/);
  assert.doesNotMatch(floor, /\n    needs: /);
  assert.match(floor, /timeout-minutes: 25\n/);
  assert.match(floor, /run: npm run test:job-floor\n/);
  assert.doesNotMatch(floor, /continue-on-error/);
});

test("both floor jobs share one wide path filter", () => {
  const filterOf = (name) => job(name).match(/\n {10}wide='([^']+)'\n/)[1];
  assert.equal(filterOf("job-floor"), filterOf("auto-floor-part"));
});

test("on a full pull request run it plays when anything the floor's bouts load changed; on main always", () => {
  const floor = job("auto-floor-part");
  assert.match(floor, /if \[ "\$\{\{ github\.event_name \}\}" != "pull_request" \]; then echo "run=true"/, "every push to main plays it");
  const filter = new RegExp(floor.match(/\n {10}wide='([^']+)'\n/)[1]);
  for (const path of ["engine/bout/play.mjs", "engine/story/bouts.mjs", "content/editions/second-printing/cards.json", "content/story/packages/a/package.json", "app/story/story-bout-play.ts", "app/mat/engine-session.ts", "app/data/game-definition.json", "app/play/editions.ts", "scripts/story/auto-floor.mjs", "scripts/today/job-floor.mjs", "app/today/job-bout.ts", "content/job-board.json", "tests/today/job-board-floor.test.mjs", "scripts/measure/story-credit-measure.mjs", "package-lock.json", "tests/story/story-auto-floor.test.mjs", "tests/slow-tests.json", ".github/workflows/ci.yml"]) assert.ok(filter.test(path), `${path} puts the floor in play`);
  for (const path of ["README.md", "docs/decisions/story-auto-floor.md", "app/ui/globals.css", "app/shell/routing.ts", "tests/mat/live-reel.test.mjs"]) assert.ok(!filter.test(path), `${path} does not`);
  const gated = floor.split("\n      - name: ").slice(3, -2);
  assert.ok(gated.length >= 3 && gated.every((step) => step.includes("if: steps.paths.outputs.run == 'true'")), "every step after the decision waits on it, so the job still reports");
  assert.match(job("auto-floors"), /if grep -q '"notInPlay":true'[^\n]*\n {12}echo "run=false"/, "the verdict passes, without playing, when the parts did not play");
});
