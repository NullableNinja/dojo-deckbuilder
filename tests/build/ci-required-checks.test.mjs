// The checks the merge loop requires before a pull request merges (the lead's list; GitHub itself requires none on main)
// all come from .github/workflows/ci.yml under these exact names. The deploy's own workflow never runs on a pull
// request, so a required check that moved there, or was renamed, would hold every pull request forever.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { checkNames, jobRuns } from "../helpers/workflow-jobs.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

/**
 * The merge loop's required checks (the lead, Dec 23), by the name GitHub shows on the pull request: each exact name,
 * and at least one check under each prefix (a sharded job reports one check per shard). A check missing from ci.yml
 * would pass the loop silently, so every one of them must be there. No "story-floor" job exists (the Story floor runs
 * inside auto-floors), so it is not pinned.
 */
const REQUIRED = ["verify", "accessibility", "shell-check", "auto-floors", "battle-perf"];
const REQUIRED_PREFIXES = ["test-slow", "job-floor"];

test("every required check is a job of ci.yml, on pull requests, under its exact name", () => {
  const ci = read(".github/workflows/ci.yml");
  assert.match(ci, /\non:\n(?: {2}\w+:\n(?: {4}.+\n)*)* {2}pull_request:\n/, "ci.yml runs on pull requests");
  const names = checkNames(ci);
  for (const check of REQUIRED) assert.ok(names.includes(check), `${check} is reported by ci.yml (it reports: ${names.join(", ")})`);
  for (const prefix of REQUIRED_PREFIXES) assert.ok(names.some((name) => name.startsWith(prefix)), `a check starting "${prefix}" is reported by ci.yml (it reports: ${names.join(", ")})`);
});

test("the deploy workflow never runs on a pull request, so it can hold no required check", () => {
  const deploy = read(".github/workflows/deploy-pages.yml");
  assert.doesNotMatch(deploy.slice(0, deploy.indexOf("\njobs:")), /pull_request/);
});

/** The jobs behind the required checks, light (every pull request) or full (the whole suite). */
const LIGHT = ["verify", "accessibility"];
const FULL = ["shell-check-part", "test-slow", "auto-floors", "job-floor", "battle-perf"];

test("a pull request runs verify and accessibility; a batch/ branch, the full-ci label, main or a manual run runs the full suite", () => {
  const ci = read(".github/workflows/ci.yml");
  const runs = (event) => [...LIGHT, ...FULL].filter((job) => jobRuns(ci, job, event));
  assert.deepEqual(runs({ event: "pull_request", headRef: "speed/some-fix" }), LIGHT, "a single pull request stays light");
  assert.deepEqual(runs({ event: "pull_request", headRef: "batch/platform-polish" }), [...LIGHT, ...FULL], "a batch runs every check");
  assert.deepEqual(runs({ event: "pull_request", headRef: "speed/some-fix", labels: ["full-ci"] }), [...LIGHT, ...FULL], "the label asks for the full suite");
  assert.deepEqual(runs({ event: "pull_request", headRef: "nobatch/x", labels: ["fullci"] }), LIGHT, "only the exact prefix and label");
  assert.deepEqual(runs({ event: "push" }), [...LIGHT, ...FULL.filter((job) => job !== "battle-perf")], "main runs the suite (battle-perf compares a pull request with its base)");
  assert.deepEqual(runs({ event: "workflow_dispatch" }), [...LIGHT, ...FULL.filter((job) => job !== "battle-perf")]);
  // The shell check's required summary skips (reported "skipped") when its parts did, and passes only when they passed.
  assert.match(ci, /\n  shell-check:\n    needs: shell-check-part\n    if: \$\{\{ always\(\) && needs\.shell-check-part\.result != 'skipped' \}\}\n/);
});
