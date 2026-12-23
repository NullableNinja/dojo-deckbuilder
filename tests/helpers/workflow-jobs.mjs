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

/**
 * The check names a workflow reports, as GitHub shows them: a job's `name:` (else its id), once per value of a one-key
 * matrix it names (`test-slow (${{ matrix.part }} of 2)` → "test-slow (1 of 2)", "test-slow (2 of 2)").
 */
export function checkNames(workflow) {
  const jobs = workflow.slice(workflow.indexOf("\njobs:\n")).match(/\n {2}[\w-]+:\n/g).map((line) => line.trim().slice(0, -1));
  return jobs.flatMap((id) => {
    const block = workflowJob(workflow, id);
    const name = block.match(/\n {4}name: (.+)\n/)?.[1] ?? id;
    const matrix = block.match(/\n {8}(\w+): \[([^\]]*)\]\n/);
    if (!matrix || !name.includes(`\${{ matrix.${matrix[1]} }}`)) return [name];
    return matrix[2].split(",").map((value) => name.replace(`\${{ matrix.${matrix[1]} }}`, value.trim()));
  });
}

/**
 * Whether a job runs for an event, by evaluating its `if:` (none: it always runs). Only the expression forms ci.yml uses:
 * `github.event_name`, `startsWith(github.head_ref, '…')`, `contains(github.event.pull_request.labels.*.name, '…')`,
 * `!=`, `==`, `&&`, `||` and parentheses; anything else throws, so a new form must be taught here first.
 */
export function jobRuns(workflow, name, { event, headRef = "", labels = [] }) {
  const condition = workflowJob(workflow, name).match(/\n {4}if: (.+)\n/)?.[1];
  if (!condition) return true;
  const js = condition
    .replace(/startsWith\(github\.head_ref, '([^']*)'\)/g, (_, prefix) => JSON.stringify(headRef.startsWith(prefix)))
    .replace(/contains\(github\.event\.pull_request\.labels\.\*\.name, '([^']*)'\)/g, (_, label) => JSON.stringify(labels.includes(label)))
    .replace(/github\.event_name/g, JSON.stringify(event))
    .replace(/'([^']*)'/g, (_, text) => JSON.stringify(text));
  assert.match(js, /^[\s"\w/().!=&|-]*$/, `${name}: an if: form the helper does not know: ${condition}`);
  return Function(`return (${js});`)();
}
