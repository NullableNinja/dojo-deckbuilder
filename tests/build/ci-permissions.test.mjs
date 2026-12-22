// The CI workflow runs with least privilege: every job reads by default, only the deploy job (on main) may write to
// Pages and mint an OIDC token, and every third-party action is pinned to a full commit SHA with its tag beside it.
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { workflowJob } from "../helpers/workflow-jobs.mjs";
import test from "node:test";

const DIR = new URL("../../.github/workflows/", import.meta.url);
const workflows = readdirSync(DIR).filter((name) => /\.ya?ml$/.test(name)).map((name) => ({ name, text: readFileSync(new URL(name, DIR), "utf8") }));
/** A job's block: from its "  <id>:" line to the next job (or the end). */

test("every action is pinned to a commit SHA, with its tag in a comment", () => {
  for (const { name, text } of workflows) {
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

test("the shell check runs in CI as its own job, reading only, and blocks the deploy", () => {
  const { text } = workflows.find(({ name }) => name === "deploy-pages.yml");
  // Its parts on separate runners (exactly the script's parts, never one dropped), and one job under the required name
  // that passes only when every part did.
  const part = workflowJob(text, "shell-check-part");
  const scriptParts = readFileSync(new URL("../../scripts/check/shell-check.mjs", import.meta.url), "utf8").match(/const PARTS = \[([^\]]+)\]/)[1].replaceAll('"', "");
  assert.match(part, new RegExp(`part: \\[${scriptParts}\\]`));
  assert.match(part, /fail-fast: false/);
  assert.match(part, /npm run shell:check -- --part \$\{\{ matrix\.part \}\}/);
  assert.match(part, /playwright install --with-deps chromium/);
  assert.doesNotMatch(part, /:\s*write/);
  const job = workflowJob(text, "shell-check");
  assert.match(job, /needs: shell-check-part/);
  assert.match(job, /if: \$\{\{ always\(\) && needs\.shell-check-part\.result != 'skipped' \}\}/);
  assert.match(job, /test "\$\{\{ needs\.shell-check-part\.result \}\}" = success/);
  assert.doesNotMatch(job, /:\s*write/);
  // Blocking since it had three green runs on main (the lead, Dec 18): a shell regression stops the deploy.
  assert.match(workflowJob(text, "deploy"), /needs: \[[^\]]*\bshell-check\b[^\]]*\]/);
});
