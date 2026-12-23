// Reads one job out of a GitHub Actions workflow's text, for the tests that pin what a CI job runs and what the deploy
// waits for. A plain text slice, not a YAML parse: the workflows keep every job at two spaces under `jobs:`.
import assert from "node:assert/strict";

/** One job's block: from its "  name:" line to the next top-level job (or the end of the file). */
export function workflowJob(workflow, name) {
  const start = workflow.indexOf(`\n  ${name}:\n`);
  assert.ok(start >= 0, `the workflow has a ${name} job`);
  const next = workflow.slice(start + 1).search(/\n {2}[\w-]+:\n/);
  return next < 0 ? workflow.slice(start) : workflow.slice(start, start + 1 + next);
}

/** The jobs the deploy waits for, by name (`needs: verify` or `needs: [verify, …]`). */
export function deployNeeds(workflow) {
  const needs = workflowJob(workflow, "deploy").match(/needs: (\[[^\]]*\]|[\w-]+)/)?.[1] ?? "";
  return needs.replace(/^\[|\]$/g, "").split(",").map((name) => name.trim()).filter(Boolean);
}
