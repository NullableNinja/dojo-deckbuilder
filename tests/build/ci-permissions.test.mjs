// The workflows run with least privilege: every job reads by default, only the deploy job (on main) may write to Pages and
// mint an OIDC token, and every third-party action is pinned to a full commit SHA with its tag beside it. The deploy is its
// own short workflow (deploy-pages.yml: art intake, verify, deploy), the checks another (ci.yml).
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { deployNeeds, workflowJob } from "../helpers/workflow-jobs.mjs";
import test from "node:test";

const DIR = new URL("../../.github/workflows/", import.meta.url);
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const workflows = readdirSync(DIR).filter((name) => /\.ya?ml$/.test(name)).map((name) => ({ name, text: readFileSync(new URL(name, DIR), "utf8") }));
/** A job's block: from its "  <id>:" line to the next job (or the end). */

const ACTION = readFileSync(new URL("../../.github/actions/verify/action.yml", import.meta.url), "utf8");
const PLAYWRIGHT_ACTION = readFileSync(new URL("../../.github/actions/playwright/action.yml", import.meta.url), "utf8");
const workflowText = (file) => workflows.find(({ name }) => name === file).text;

test("every action is pinned to a commit SHA, with its tag in a comment", () => {
  for (const { name, text } of [...workflows, { name: "actions/verify", text: ACTION.replace(/uses: \.\/\S+/g, "") }, { name: "actions/playwright", text: PLAYWRIGHT_ACTION }]) {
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
  assert.match(deploy, /\n    if: github\.ref == 'refs\/heads\/main'\n/, "main only: a push, or the art intake's manual run");
  assert.match(deploy, /pages: write/);
  assert.match(deploy, /id-token: write/);
  const elsewhere = text.replace(deploy, "");
  assert.doesNotMatch(elsewhere, /pages: write|id-token: write/);
});

test("only a successful Pages deployment can automatically dispatch the read-only performance workflow", () => {
  const { text } = workflows.find(({ name }) => name === "deploy-pages.yml");
  const dispatch = workflowJob(text, "dispatch-performance");
  assert.match(dispatch, /needs: deploy/);
  assert.match(dispatch, /github\.repository == 'NullableNinja\/dojo-deckbuilder' && github\.ref == 'refs\/heads\/main'/);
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
  assert.match(benchmark, /\.path == "\.github\/workflows\/deploy-pages\.yml" and \(\.event == "push" or \.event == "workflow_dispatch"\) and \.head_branch == "main"/);
  assert.match(benchmark, /\.name == "deploy" and \.conclusion == "success"/);
  assert.match(benchmark, /gh run download "\$SOURCE_RUN" .* --name github-pages/);
  assert.match(benchmark, /build=\$\(node -p 'require\(process\.argv\[1\]\)\.build' "\$RUNNER_TEMP\/mobile-dist\/build\.json"\)/);
});

test("the deploy waits for verify alone, one deploy at a time, and the checks never deploy", () => {
  const deploy = workflowText("deploy-pages.yml");
  assert.deepEqual(deployNeeds(deploy), ["verify"]);
  assert.match(deploy, /\non:\n  push:\n    branches: \[main\]\n  workflow_dispatch:\n/, "never on a pull request");
  assert.match(deploy, /concurrency:\n(  #[^\n]*\n)*  group: dojo-pages-\$\{\{ github\.ref \}\}\n  cancel-in-progress: false\n/, "the running deploy completes; only the newest waiting one is kept");
  for (const job of ["verify", "deploy", "dispatch-performance"]) workflowJob(deploy, job);
  assert.ok(!deploy.includes("\n  art-intake:\n"), "the art intake is its own workflow (art-intake.yml)");
  for (const job of ["test-slow", "accessibility", "shell-check", "auto-floors", "battle-perf"]) assert.ok(!deploy.includes(`\n  ${job}:\n`), `${job} is not in the deploy workflow`);
  const checks = workflowText("ci.yml");
  assert.doesNotMatch(checks, /:\s*write|deploy-pages@|upload-pages-artifact@/, "the checks only read");
  assert.match(checks, /concurrency:\n  group: dojo-ci-\$\{\{ github\.ref \}\}\n(  #[^\n]*\n)*  cancel-in-progress: \$\{\{ github\.event_name == 'pull_request' \}\}\n/, "a pull request's newer head cancels its older run");
});

test("the shell check runs in CI as its own job, reading only", () => {
  const text = workflowText("ci.yml");
  // Its parts on separate runners (exactly the script's parts, never one dropped), and one job under the required name
  // that passes only when every part did.
  const part = workflowJob(text, "shell-check-part");
  const scriptParts = readFileSync(new URL("../../scripts/check/shell-check.mjs", import.meta.url), "utf8").match(/const PARTS = \[([^\]]+)\]/)[1].replaceAll('"', "");
  assert.match(part, new RegExp(`part: \\[${scriptParts}\\]`));
  assert.match(part, /fail-fast: false/);
  assert.match(part, /npm run shell:check -- --part \$\{\{ matrix\.part \}\}/);
  assert.match(part, /uses: \.\/\.github\/actions\/playwright/);
  assert.doesNotMatch(part, /:\s*write/);
  const job = workflowJob(text, "shell-check");
  assert.match(job, /needs: shell-check-part/);
  assert.match(job, /if: \$\{\{ always\(\) && needs\.shell-check-part\.result != 'skipped' \}\}/);
  assert.match(job, /test "\$\{\{ needs\.shell-check-part\.result \}\}" = success/);
  assert.doesNotMatch(job, /:\s*write/);
});

test("the art intake is its own workflow: only a push to main that touches an art folder, never a fork, and it starts the deploy", () => {
  const intake = workflowText("art-intake.yml");
  const header = intake.slice(0, intake.indexOf("\njobs:"));
  assert.match(header, /\non:\n  push:\n    branches: \[main\]\n    paths:\n/);
  assert.doesNotMatch(header, /pull_request/);
  // Every master the intake converts (scripts/build/art-intake.mjs DROP_ROOTS: PNG and JPEG, matched in any case, as its
  // MASTER pattern does) and the fighter sprites whose phone twins it renews wake it.
  const anyCase = (extension) => [...extension].map((letter) => `[${letter}${letter.toUpperCase()}]`).join("");
  for (const root of ["app/assets/**", "content/additions/fighters/**"]) for (const type of ["png", "jpg", "jpeg"]) {
    assert.ok(header.includes(`- '${root}/*.${anyCase(type)}'`), `${root}/*.${type} in any case`);
  }
  for (const fighters of ["app/assets/fighters", "content/additions/fighters"]) assert.ok(header.includes(`- '${fighters}/*/sprites/*.${anyCase("webp")}'`), `${fighters} sprites`);
  assert.match(read("scripts/build/art-intake.mjs"), /const MASTER = \/\\\.\(png\|jpe\?g\)\$\/i;/, "the masters the filters cover: PNG and JPEG, any case");
  assert.match(header, /permissions:\n  contents: read\n/);
  assert.match(header, /concurrency:\n(  #[^\n]*\n)*  group: dojo-art-intake\n  cancel-in-progress: false\n/);
  const job = workflowJob(intake, "art-intake");
  assert.match(job, /if: github\.ref == 'refs\/heads\/main' && github\.repository_owner == 'NullableNinja'/);
  assert.match(job, /permissions:\n      contents: write\n      actions: write\n/);
  assert.doesNotMatch(job, /--force|push -f|pages: write|id-token: write/, "never a force push, never a Pages write");
  assert.match(job, /git pull --rebase --quiet origin main/, "a newer main replays the conversion instead of dropping it");
  assert.match(job, /if: steps\.intake\.outputs\.pushed == 'true'\n[\s\S]*gh workflow run deploy-pages\.yml --repo "\$GITHUB_REPOSITORY" --ref main/, "it deploys main once the converted art is on it");
  // The deploy it starts is a manual run of main, which deploys and which the mobile benchmark trusts.
  assert.match(workflowText("deploy-pages.yml"), /\non:\n  push:\n    branches: \[main\]\n  workflow_dispatch:\n/);
});
