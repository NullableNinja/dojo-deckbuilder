// CI runs Auto's real-engine floors in jobs of their own beside verify, so their minutes stay off verify's critical
// path: the Story Auto floor (docs/decisions/story-auto-floor.md) in auto-floors, and the Job Board floor
// (docs/decisions/job-board-floor.md) in two job-floor shards side by side. Never in deploy's needs; on every push to
// main, and on a pull request whenever anything their bouts load changed (they report success otherwise).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { filesForTier, jobTestFiles } from "../../scripts/check/run-tests.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const workflow = read(".github/workflows/deploy-pages.yml");
const FLOORS = { "auto-floors": ["tests/story/story-auto-floor.test.mjs"], "job-floor": ["tests/today/job-board-floor.test.mjs"] };

/** One job's block: from its "  name:" line to the next top-level job. */
function job(name) {
  const start = workflow.indexOf(`\n  ${name}:\n`);
  assert.ok(start >= 0, `the workflow has a ${name} job`);
  const next = workflow.slice(start + 1).search(/\n {2}[\w-]+:\n/);
  return next < 0 ? workflow.slice(start) : workflow.slice(start, start + 1 + next);
}

test("the floors run in their own jobs, in neither test tier", () => {
  for (const [name, files] of Object.entries(FLOORS)) {
    assert.deepEqual(jobTestFiles()[name], files);
    assert.deepEqual(filesForTier(name), files);
    for (const floor of files) assert.ok(!filesForTier("slow").includes(floor) && !filesForTier("fast").includes(floor), `${floor}: not in verify's npm test or test:slow`);
    assert.equal(JSON.parse(read("package.json")).scripts[`test:${name}`], `node scripts/check/run-tests.mjs ${name}`);
  }
});

test("the auto-floors job: 15 minutes, beside verify, not in deploy's needs, the Story floor and its drift check", () => {
  const floor = job("auto-floors");
  assert.match(floor, /timeout-minutes: 15\n/);
  assert.match(floor, /needs: art-intake\n/, "it waits on nothing but the art intake, as verify does");
  assert.match(floor, /run: npm run test:auto-floors\n/);
  assert.doesNotMatch(floor, /continue-on-error/, "a new cell under its floor, or drift, fails the job");
  assert.match(job("deploy"), /needs: \[verify, accessibility, shell-check\]/, "the deploy does not wait for it");
  assert.doesNotMatch(job("verify"), /auto-floors|job-floor/);
});

test("the Job Board floor runs in two shards named job-floor (1 of 2) and (2 of 2), side by side", () => {
  const floor = job("job-floor");
  assert.match(floor, /name: job-floor \(\$\{\{ matrix\.shard \}\} of 2\)\n/, "the check names the lead's merge loop requires");
  assert.match(floor, /fail-fast: false\n/, "one shard failing still lets the other report");
  assert.match(floor, /shard: \[1, 2\]\n/);
  assert.match(floor, /JOB_FLOOR_SHARD: \$\{\{ matrix\.shard \}\}\/2\n/);
  assert.match(floor, /needs: art-intake\n/);
  assert.match(floor, /timeout-minutes: 25\n/);
  assert.match(floor, /run: npm run test:job-floor\n/);
  assert.doesNotMatch(floor, /continue-on-error/);
});

test("both floor jobs share one path filter", () => {
  const filterOf = (name) => job(name).match(/grep -Eq '([^']+)'/)[1];
  assert.equal(filterOf("job-floor"), filterOf("auto-floors"));
});

test("on a pull request it plays when anything the floor's bouts load changed; on main always", () => {
  const floor = job("auto-floors");
  assert.match(floor, /if \[ "\$\{\{ github\.event_name \}\}" != "pull_request" \]; then echo "run=true"/, "every push to main plays it");
  const filter = new RegExp(floor.match(/grep -Eq '([^']+)'/)[1]);
  for (const path of ["engine/bout/play.mjs", "engine/story/bouts.mjs", "content/editions/second-printing/cards.json", "content/story/packages/a/package.json", "app/story/story-bout-play.ts", "app/mat/engine-session.ts", "app/data/game-definition.json", "app/play/editions.ts", "scripts/story/auto-floor.mjs", "scripts/today/job-floor.mjs", "app/today/job-bout.ts", "content/job-board.json", "tests/today/job-board-floor.test.mjs", "scripts/measure/story-credit-measure.mjs", "package-lock.json", "tests/story/story-auto-floor.test.mjs", "tests/slow-tests.json"]) assert.ok(filter.test(path), `${path} puts the floor in play`);
  for (const path of ["README.md", "docs/decisions/story-auto-floor.md", "app/ui/globals.css", "app/shell/routing.ts", "tests/mat/live-reel.test.mjs"]) assert.ok(!filter.test(path), `${path} does not`);
  const gated = floor.split("\n      - name: ").slice(3);
  assert.ok(gated.length >= 3 && gated.every((step) => step.includes("if: steps.paths.outputs.run == 'true'")), "every step after the decision waits on it, so the job still reports");
});
