// The worker pool (scripts/lib/worker-jobs.mjs) behind the Story and Job Board floors: results in job order, and a worker
// that throws or exits while it holds a job fails the run with that job named, rather than leaving its slot waiting.
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import test from "node:test";
import { playOnWorkers } from "../../scripts/lib/worker-jobs.mjs";

/** A worker module with this body (it reads each job as `job` and may post an answer). */
function workerOf(body) {
  const file = join(mkdtempSync(join(tmpdir(), "worker-jobs-")), "worker.mjs");
  writeFileSync(file, `import { parentPort } from "node:worker_threads";\nparentPort.on("message", (job) => { ${body} });\n`);
  return pathToFileURL(file);
}

const jobs = [1, 2, 3, 4, 5].map((n) => ({ chapterId: `ch-${n}`, seed: n }));

test("results come back in job order, and each one is counted as it arrives", async () => {
  const seen = [];
  const results = await playOnWorkers(workerOf("setTimeout(() => parentPort.postMessage(job.seed * 10), (6 - job.seed) * 5);"), jobs, 3, { onResult: (finished, total) => seen.push(`${finished}/${total}`) });
  assert.deepEqual(results, [10, 20, 30, 40, 50]);
  assert.deepEqual(seen, ["1/5", "2/5", "3/5", "4/5", "5/5"]);
});

test("a worker that exits while it holds a job fails the run, naming the job", async () => {
  await assert.rejects(playOnWorkers(workerOf("if (job.seed === 3) process.exit(7); parentPort.postMessage(job.seed);"), jobs, 2), /a worker exited with code 7 while it held job 2 \{"chapterId":"ch-3","seed":3\}/);
});

test("a worker that throws fails the run, naming the job and the error", async () => {
  await assert.rejects(playOnWorkers(workerOf("if (job.seed === 4) throw new Error('bout broke'); parentPort.postMessage(job.seed);"), jobs, 2), /a worker failed playing job 3 \{"chapterId":"ch-4","seed":4\}: bout broke/);
});
