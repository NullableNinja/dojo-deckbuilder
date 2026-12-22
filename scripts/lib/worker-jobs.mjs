// Plays a list of jobs over a few worker threads (the Story and Job Board floor checks): each worker takes the next
// job as it finishes one, and the results come back in job order, whatever order they finish in.
import { availableParallelism } from "node:os";
import { Worker } from "node:worker_threads";

/** Workers: at most 4 (a CI runner's cores), one fewer than the machine has, at least 1; `AUTO_FLOOR_WORKERS` overrides. */
export const floorWorkers = () => Number(process.env.AUTO_FLOOR_WORKERS) || Math.max(1, Math.min(4, availableParallelism() - 1));

/** Plays every job over `count` workers of `workerUrl` (a module that answers each message with its result). */
export async function playOnWorkers(workerUrl, jobs, count) {
  const results = new Array(jobs.length);
  let next = 0;
  const work = () => new Promise((resolve, reject) => {
    const worker = new Worker(workerUrl);
    let at = -1;
    const send = () => { if (next >= jobs.length) { worker.terminate().then(resolve, reject); return; } at = next++; worker.postMessage(jobs[at]); };
    worker.on("message", (result) => { results[at] = result; send(); });
    worker.on("error", reject);
    worker.once("online", send);
  });
  await Promise.all(Array.from({ length: Math.min(count, jobs.length) }, work));
  return results;
}
