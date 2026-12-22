#!/usr/bin/env node
// The Story Auto floor check (docs/decisions/story-auto-floor.md): every live chapter's Auto runs on the real engine
// (scripts/story/auto-floor.mjs), spread over a few workers, against the floors in the package's rules. It fails on a
// cell under its floor that the known list does not name (a new chapter, or a bout that got harder), and on a known
// cell that now passes, which must come off the list: the list only shrinks.
//
//   npm run story:auto-floor                  check (exit 1 on a new failure or a cleared one)
//   npm run story:auto-floor -- --shrink      also remove the cleared cells from the known list (never adds one)
//   AUTO_FLOOR_WORKERS=2 npm run story:auto-floor
import { readFileSync, writeFileSync } from "node:fs";
import { availableParallelism } from "node:os";
import { Worker } from "node:worker_threads";
import { cellKey, compareKnown, floorFailures, floorJobs, floorsFor, KNOWN_FILE, readKnown } from "./auto-floor.mjs";
import { liveArcs, measuredStoryEnv } from "./auto-floor-env.mjs";

/** Workers: at most 4 (a CI runner's cores), one fewer than the machine has, at least 1. */
export const floorWorkers = () => Number(process.env.AUTO_FLOOR_WORKERS) || Math.max(1, Math.min(4, availableParallelism() - 1));

/** Plays every job over `count` workers; the runs come back in job order, whatever order they finish in. */
async function playJobs(jobs, count) {
  const runs = new Array(jobs.length);
  let next = 0;
  const work = () => new Promise((resolve, reject) => {
    const worker = new Worker(new URL("./auto-floor-worker.mjs", import.meta.url));
    let at = -1;
    const send = () => { if (next >= jobs.length) { worker.terminate().then(resolve, reject); return; } at = next++; worker.postMessage(jobs[at]); };
    worker.on("message", (run) => { runs[at] = run; send(); });
    worker.on("error", reject);
    worker.once("online", send);
  });
  await Promise.all(Array.from({ length: Math.min(count, jobs.length) }, work));
  return runs;
}

/** Runs the check: the failures, the ratchet's verdict against the known list, and how long it took. */
export async function runFloorCheck({ workers = floorWorkers(), root = "." } = {}) {
  const started = Date.now();
  const env = measuredStoryEnv();
  const jobs = floorJobs(env, liveArcs());
  const runs = await playJobs(jobs, workers);
  const actOf = new Map(jobs.map((job) => [job.chapterId, env.pkg.arcs.get(job.arcId).act]));
  const failures = floorFailures(runs.flatMap((run) => run.bouts), (chapterId) => floorsFor(env.pkg.rules, actOf.get(chapterId)));
  return { ...compareKnown(failures, readKnown(root)), failures, runs, workers, minutes: (Date.now() - started) / 60000 };
}

const pct = (share) => `${Math.round(share * 100)}%`;

/** One line per cell: chapter, kind, opponent, what it measured against its floor. */
export function describeCell(cell) {
  const measured = cell.rule === "mean"
    ? `average ${pct(cell.value)} < ${pct(cell.floor)} (weakest: ${cell.weakest.slice(0, 3).map((foe) => `${foe.opponentId} ${pct(foe.win)} ×${foe.n}`).join(", ")})`
    : `${cell.under} of ${cell.of} bouts under ${pct(cell.floor)} (lowest ${pct(cell.value)})`;
  return `${cellKey(cell)}: ${measured}`;
}

/** Removes the cleared cells from the known list; it never adds one. */
function shrinkKnown(cleared, root) {
  const path = `${root}/${KNOWN_FILE}`;
  const file = JSON.parse(readFileSync(path, "utf8"));
  const gone = new Set(cleared);
  writeFileSync(path, `${JSON.stringify({ ...file, cells: file.cells.filter((cell) => !gone.has(cellKey(cell))) }, null, 2)}\n`);
}

async function main() {
  const shrink = process.argv.includes("--shrink");
  const result = await runFloorCheck();
  const bouts = result.runs.reduce((sum, run) => sum + run.bouts.length, 0);
  console.log(`Story Auto floor: ${result.runs.length} runs, ${bouts} bouts, ${result.workers} workers, ${result.minutes.toFixed(1)} min.`);
  console.log(`${result.failures.length} cells under their floor; ${result.failures.length - result.fresh.length} of them known.`);
  for (const cell of result.fresh) console.log(`NEW  ${describeCell(cell)}`);
  for (const key of result.cleared) console.log(`PASSES NOW (remove from ${KNOWN_FILE}): ${key}`);
  if (shrink && result.cleared.length) { shrinkKnown(result.cleared, "."); console.log(`Removed ${result.cleared.length} cleared cells.`); }
  if (result.fresh.length || (result.cleared.length && !shrink)) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
