#!/usr/bin/env node
// The Job Board floor check (docs/decisions/job-board-floor.md): every contract played by the floor's fighters on its
// days, on the real engine, over a few workers (scripts/today/job-floor.mjs), against its tier's floor. It fails on a
// contract under its floor that the known list does not name (a new contract, or one that got harder), and on a known
// contract that now passes, which must come off the list: the list only shrinks.
//
//   npm run jobs:floor                  check (exit 1 on a new failure or a cleared one)
//   npm run jobs:floor -- --shrink      also remove the cleared contracts from the known list (never adds one)
//   npm run jobs:floor -- --rates       print every contract's rate, not only the failures
//   npm run jobs:floor -- --shard 1/2   play every second contract only (CI runs the two shards side by side;
//                                       JOB_FLOOR_SHARD=1/2 does the same for the test)
import { readFileSync, writeFileSync } from "node:fs";
import { mergeById } from "../../engine/content/drop-ins.mjs";
import { readDropIns } from "../drop-ins/read.mjs";
import { floorWorkers, playOnWorkers } from "../lib/worker-jobs.mjs";
import { compareKnown, contractRates, floorFailures, floorJobs, KNOWN_FILE, nearFloor, readKnown, shardOf } from "./job-floor.mjs";

const board = (root) => JSON.parse(readFileSync(`${root}/content/job-board.json`, "utf8"));
/** The contracts players receive: the board file's plus every one dropped in content/additions/job-board/ (as app/today/job-board.ts merges them). */
export const boardContracts = (root = ".") => mergeById(board(root).contracts, readDropIns("job-board"));

/** Plays every contract's bouts and returns its rate (`contracts`: the board's, or retunes being tried). */
export async function measureContracts(contracts, workers = floorWorkers()) {
  const jobs = floorJobs(contracts);
  const byId = new Map(contracts.map((contract) => [contract.id, contract]));
  const results = await playOnWorkers(new URL("./job-floor-worker.mjs", import.meta.url), jobs.map((job) => ({ ...job, contract: byId.get(job.contractId) })), workers);
  return contractRates(results, contracts);
}

/** A shard written `1/2`: its 1-based index and the shard count. No text means the whole board. */
export function parseShard(text) {
  if (!text) return { index: 1, count: 1 };
  const [index, count] = text.split("/").map(Number);
  if (!(Number.isInteger(index) && Number.isInteger(count) && index >= 1 && index <= count)) throw new Error(`a shard is written like 1/2, not "${text}"`);
  return { index, count };
}

/** Runs the check on a shard of the board: each contract's rate, the failures, those near the floor, the ratchet's verdict, and how long it took. */
export async function runJobFloorCheck({ workers = floorWorkers(), root = ".", shard = parseShard(process.env.JOB_FLOOR_SHARD) } = {}) {
  const started = Date.now();
  const { autoFloors } = board(root);
  const contracts = shardOf(boardContracts(root), shard);
  const rates = await measureContracts(contracts, workers);
  const failures = floorFailures(rates, autoFloors);
  const verdict = compareKnown(failures, readKnown(root), contracts.map((contract) => contract.id));
  return { ...verdict, rates, failures, near: nearFloor(rates, autoFloors), shard, workers, minutes: (Date.now() - started) / 60000 };
}

const pct = (share) => `${Math.round(share * 100)}%`;
/** One line per contract: its id, tier, rate (wins of bouts) and floor. */
export const describeRate = (rate) => `${rate.contractId} (${rate.tier}): ${pct(rate.win)} (${rate.wins} of ${rate.bouts}; 95% ${pct(rate.low)}–${pct(rate.high)})${rate.floor === undefined ? "" : `, floor ${pct(rate.floor)}`}`;

function shrinkKnown(cleared, root) {
  const path = `${root}/${KNOWN_FILE}`;
  const file = JSON.parse(readFileSync(path, "utf8"));
  writeFileSync(path, `${JSON.stringify({ ...file, contracts: file.contracts.filter((id) => !cleared.includes(id)) }, null, 2)}\n`);
}

async function main() {
  const shardAt = process.argv.indexOf("--shard");
  const result = await runJobFloorCheck(shardAt < 0 ? {} : { shard: parseShard(process.argv[shardAt + 1]) });
  console.log(`Job Board floor${result.shard.count > 1 ? ` (shard ${result.shard.index} of ${result.shard.count})` : ""}: ${result.rates.length} contracts, ${result.rates.reduce((sum, rate) => sum + rate.bouts, 0)} bouts, ${result.workers} workers, ${result.minutes.toFixed(1)} min.`);
  if (process.argv.includes("--rates")) for (const rate of result.rates) console.log(`  ${describeRate(rate)}`);
  console.log(`${result.failures.length} contracts under their floor (the 95% interval wholly below it); ${result.failures.length - result.fresh.length} of them known.`);
  for (const rate of result.near) console.log(`NEAR ${describeRate(rate)}`);
  for (const failure of result.fresh) console.log(`NEW  ${describeRate(failure)}`);
  for (const id of result.cleared) console.log(`PASSES NOW (remove from ${KNOWN_FILE}): ${id}`);
  const shrink = process.argv.includes("--shrink");
  if (shrink && result.cleared.length) { shrinkKnown(result.cleared, "."); console.log(`Removed ${result.cleared.length} cleared contracts.`); }
  if (result.fresh.length || (result.cleared.length && !shrink)) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
