// The workflows run with least privilege: every job reads by default, only the deploy job (on main) may write to Pages and
// mint an OIDC token, and every third-party action is pinned to a full commit SHA with its tag beside it. The deploy is its
// own short workflow (deploy-pages.yml: art intake, verify, deploy), the checks another (ci.yml).
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { deployNeeds, workflowJob } from "../helpers/workflow-jobs.mjs";
import test from "node:test";

const DIR = new URL("../../.github/workflows/", import.meta.url);
const workflows = readdirSync(DIR).filter((name) => /\.ya?ml$/.test(name)).map((name) => ({ name, text: readFileSync(new URL(name, DIR), "utf8") }));
/** A job's block: from its "  <id>:" line to the next job (or the end). */

const ACTION = readFileSync(new URL("../../.github/actions/verify/action.yml", import.meta.url), "utf8");
const workflowText = (file) => workflows.find(({ name }) => name === file).text;

test("every action is pinned to a commit SHA, with its tag in a comment", () => {
  for (const { name, text } of [...workflows, { name: "actions/verify", text: ACTION.replace(/uses: \.\/\S+/g, "") }]) {
    for (const [, ref, comment] of text.matchAll(/uses:\s*\S+@(\S+)(.*)/g)) {
      assert.match(ref, /^[0-9a-f]{40}$/, `${name}: ${ref}`);
      assert.match(comment, /#\s*v\d+/, `${name}: the tag beside ${ref}`);
    }
  }
});

test("Pages and OIDC writes belong to the deploy job alone, on main", () => {
  const { text } = workflows.find(({ name }) => name === "deploy-pages.yml");
  const header = text.slice(0, text.indexOf("\njobs:"));
  assert.match(header, /permissions:\n  contents: read\n/);
  assert.doesNotMatch(header, /:\s*write/);
  const verify = workflowJob(text, "verify");
  assert.match(verify, /permissions:\n      contents: read\n      pages: read\n/);
  assert.doesNotMatch(verify, /:\s*write/);
  const deploy = workflowJob(text, "deploy");
  assert.match(deploy, /if: github\.event_name == 'push' && github\.ref == 'refs\/heads\/main'/);
  assert.match(deploy, /pages: write/);
  assert.match(deploy, /id-token: write/);
  const elsewhere = text.replace(deploy, "");
  assert.doesNotMatch(elsewhere, /pages: write|id-token: write/);
});

test("only a successful Pages deployment can automatically dispatch the read-only performance workflow", () => {
  const { text } = workflows.find(({ name }) => name === "deploy-pages.yml");
  const dispatch = workflowJob(text, "dispatch-performance");
  assert.match(dispatch, /needs: deploy/);
  assert.match(dispatch, /github\.event_name == 'push' && github\.ref == 'refs\/heads\/main'/);
  assert.match(dispatch, /continue-on-error: true/);
  assert.match(dispatch, /permissions:\n      actions: write\n    steps:/);
  assert.match(dispatch, /gh workflow run mobile-performance\.yml --repo "\$GITHUB_REPOSITORY" --ref main/);
  assert.match(dispatch, /--field "pages_run_id=\$GITHUB_RUN_ID"/);
  assert.doesNotMatch(dispatch, /checkout|pages: write|id-token: write/);
  assert.doesNotMatch(text.replace(dispatch, ""), /actions: write/);

  const benchmark = workflows.find(({ name }) => name === "mobile-performance.yml").text;
  assert.match(benchmark, /permissions:\n  actions: read\n  contents: read\n/);
  assert.doesNotMatch(benchmark, /permissions:\s*write-all|\bactions: write\b/);
  assert.match(benchmark, /SOURCE_RUN: \$\{\{ inputs\.pages_run_id \}\}/);
  assert.match(benchmark, /\.path == "\.github\/workflows\/deploy-pages\.yml" and \.event == "push" and \.head_branch == "main"/);
  assert.match(benchmark, /\.name == "deploy" and \.conclusion == "success"/);
  assert.match(benchmark, /gh run download "\$SOURCE_RUN" .* --name github-pages/);
  assert.match(benchmark, /build=\$\(node -p 'require\(process\.argv\[1\]\)\.build' "\$RUNNER_TEMP\/mobile-dist\/build\.json"\)/);
});

test("the deploy waits for verify alone, one deploy at a time, and the checks never deploy", () => {
  const deploy = workflowText("deploy-pages.yml");
  assert.deepEqual(deployNeeds(deploy), ["verify"]);
  assert.match(deploy, /\non:\n  push:\n    branches: \[main\]\n  workflow_dispatch:\n/, "never on a pull request");
  assert.match(deploy, /concurrency:\n(  #[^\n]*\n)*  group: dojo-pages-\$\{\{ github\.ref \}\}\n  cancel-in-progress: false\n/, "the running deploy completes; only the newest waiting one is kept");
  for (const job of ["art-intake", "verify", "deploy", "dispatch-performance"]) workflowJob(deploy, job);
  for (const job of ["test-slow", "accessibility", "shell-check", "auto-floors", "battle-perf"]) assert.ok(!deploy.includes(`\n  ${job}:\n`), `${job} is not in the deploy workflow`);
  const checks = workflowText("ci.yml");
  assert.doesNotMatch(checks, /:\s*write|deploy-pages@|upload-pages-artifact@/, "the checks only read");
  assert.match(checks, /concurrency:\n  group: dojo-ci-\$\{\{ github\.ref \}\}\n(  #[^\n]*\n)*  cancel-in-progress: \$\{\{ github\.event_name == 'pull_request' \}\}\n/, "a pull request's newer head cancels its older run");
});

test("the shell check runs in CI as its own job, reading only", () => {
  const text = workflowText("ci.yml");
  // Two halves on separate runners (both parts, never one dropped), and one job under the required name that passes
  // only when both did.
  const part = workflowJob(text, "shell-check-part");
  assert.match(part, /part: \[pages, mat\]/);
  assert.match(part, /fail-fast: false/);
  assert.match(part, /npm run shell:check -- --part \$\{\{ matrix\.part \}\}/);
  assert.match(part, /playwright install --with-deps chromium/);
  assert.doesNotMatch(part, /:\s*write/);
  const job = workflowJob(text, "shell-check");
  assert.match(job, /needs: shell-check-part/);
  assert.match(job, /if: \$\{\{ always\(\) && needs\.shell-check-part\.result != 'skipped' \}\}/);
  assert.match(job, /test "\$\{\{ needs\.shell-check-part\.result \}\}" = success/);
  assert.doesNotMatch(job, /:\s*write/);
});

test("the art intake takes a runner only when a push brings a master to convert, or on a manual run of main", () => {
  const intake = workflowJob(workflowText("deploy-pages.yml"), "art-intake");
  const condition = intake.match(/\n    if: >-\n((?: {6}.+\n)+)/)[1].replace(/\s+/g, " ");
  for (const list of ["added", "modified"]) for (const type of ["png", "jpg", "jpeg"]) {
    assert.ok(condition.includes(`contains(toJSON(github.event.commits.*.${list}), '.${type}')`), `an ${list} .${type} wakes the intake`);
  }
  assert.ok(condition.includes("github.event_name == 'workflow_dispatch'"), "a manual run of main converts whatever waits");
  assert.ok(condition.startsWith(" github.ref == 'refs/heads/main' && github.repository_owner == 'NullableNinja'"), "never a fork, never a branch");
  // A skipped intake lets verify (and so the deploy) run: verify accepts "skipped".
  assert.match(workflowJob(workflowText("deploy-pages.yml"), "verify"), /needs\.art-intake\.result == 'skipped'/);
});
