// Plays a list of jobs over a few worker threads (the Story and Job Board floor checks): each worker takes the next
// job as it finishes one, and the results come back in job order, whatever order they finish in.
import { availableParallelism } from "node:os";
import { Worker } from "node:worker_threads";

/** Workers: at most 4 (a CI runner's cores), one fewer than the machine has, at least 1; `AUTO_FLOOR_WORKERS` overrides. */
export const floorWorkers = () => Number(process.env.AUTO_FLOOR_WORKERS) || Math.max(1, Math.min(4, availableParallelism() - 1));

/** A job in words for a failure: the fields that name it (a floor job's chapter and seed, a contract and day). */
const describeJob = (job) => JSON.stringify(Object.fromEntries(Object.entries(job ?? {}).filter(([, value]) => typeof value !== "object")));

/**
 * Plays every job over `count` workers of `workerUrl` (a module that answers each message with its result). A worker
 * that throws, or exits while it holds a job (process.exit, a crash in its thread), fails the whole run with the job it
 * held: otherwise its slot would wait forever and the check would end with no reason given. `onResult(finished, total)`
 * is told each time a job comes back.
 */
export async function playOnWorkers(workerUrl, jobs, count, { onResult = () => {} } = {}) {
  const results = new Array(jobs.length);
  let next = 0;
  let finished = 0;
  const work = () => new Promise((resolve, reject) => {
    const worker = new Worker(workerUrl);
    let at = -1;
    let done = false;
    const send = () => { if (next >= jobs.length) { done = true; worker.terminate().then(resolve, reject); return; } at = next++; worker.postMessage(jobs[at]); };
    worker.on("message", (result) => { results[at] = result; finished += 1; onResult(finished, jobs.length); send(); });
    worker.on("error", (error) => reject(new Error(`a worker failed playing job ${at} ${describeJob(jobs[at])}: ${error.message}`, { cause: error })));
    worker.on("exit", (code) => { if (!done) reject(new Error(`a worker exited with code ${code} while it held job ${at} ${describeJob(jobs[at])}`)); });
    worker.once("online", send);
  });
  await Promise.all(Array.from({ length: Math.min(count, jobs.length) }, work));
  return results;
}
