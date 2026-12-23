#!/usr/bin/env node
// The Story Auto floor check (docs/decisions/story-auto-floor.md): every live chapter's Auto runs on the real engine
// (scripts/story/auto-floor.mjs), spread over a few workers, against the floors in the package's rules. It fails on a
// cell under its floor that the known list does not name (a new chapter, or a bout that got harder), and on a known
// cell that now passes, which must come off the list: the list only shrinks. A kind's average is under its floor only
// when its whole clustered 95% interval is; under it but reaching it prints a "near floor" notice and passes. The same bouts calibrate the simulator's
// stand-in bout (scripts/story/auto-odds-fit.mjs), and the check fails when that calibration has drifted from them.
// A cell under its floor on the 8 odds seeds is played again on the 40 CONFIRM_SEEDS before it fails (SAF-8): it fails
// only when it is under there too, and its report gives both numbers.
//
//   npm run story:auto-floor                  check (exit 1 on a new failure or a cleared one)
//   npm run story:auto-floor -- --shrink      also remove the cleared cells from the known list (never adds one)
//   npm run story:auto-floor -- --write-odds  also rewrite the simulator's calibration (content/story/auto-odds.json)
//   AUTO_FLOOR_WORKERS=2 npm run story:auto-floor
import { readFileSync, writeFileSync } from "node:fs";
import { floorWorkers, playOnWorkers } from "../lib/worker-jobs.mjs";
import { cellKey, compareKnown, CONFIRM_SEEDS, confirmedFailures, confirmJobs, floorFailures, floorJobs, floorsFor, KNOWN_FILE, nearFloor, readKnown } from "./auto-floor.mjs";
import { liveArcs, measuredStoryEnv } from "./auto-floor-env.mjs";
import { fitAutoOdds, ODDS_FILE, readAutoOdds } from "./auto-odds-fit.mjs";

/** Runs the check: the failures, the ratchet's verdict against the known list, and how long it took. */
export async function runFloorCheck({ workers = floorWorkers(), root = "." } = {}) {
  const started = Date.now();
  const env = measuredStoryEnv();
  const jobs = floorJobs(env, liveArcs());
  const play = (batch) => playOnWorkers(new URL("./auto-floor-worker.mjs", import.meta.url), batch, workers);
  const runs = await play(jobs);
  const actOf = new Map(jobs.map((job) => [job.chapterId, env.pkg.arcs.get(job.arcId).act]));
  const bouts = runs.flatMap((run) => run.bouts);
  const floorsOf = (chapterId) => floorsFor(env.pkg.rules, actOf.get(chapterId));
  const confirmation = await confirmFloor({ failures: floorFailures(bouts, floorsOf), jobs, floorsOf, play });
  const { failures } = confirmation;
  const odds = fitAutoOdds(bouts);
  const drifted = JSON.stringify(odds) !== JSON.stringify(readAutoOdds(root));
  return { ...compareKnown(failures, readKnown(root)), failures, confirmation, near: nearFloor(bouts, floorsOf), runs, odds, drifted, workers, minutes: (Date.now() - started) / 60000 };
}

/**
 * The confirmation step (SAF-8): the cells under their floor on the 8 odds seeds, played again on the CONFIRM_SEEDS by
 * `play` (jobs to runs). Those still under, those it cleared, and what it cost.
 */
export async function confirmFloor({ failures, jobs, floorsOf, play }) {
  const started = Date.now();
  const batch = confirmJobs(failures, jobs);
  const runs = batch.length ? await play(batch) : [];
  const bouts = runs.flatMap((run) => run.bouts);
  return { ...confirmedFailures(failures, bouts, floorsOf), runs: runs.length, bouts: bouts.length, minutes: (Date.now() - started) / 60000 };
}

/** The confirmation's line in the report: how many cells it replayed, what that cost, and how many it cleared. */
export function confirmationLine({ failures, passed, runs, bouts, minutes }) {
  const replayed = failures.length + passed.length;
  if (!replayed) return `Confirmation: no cell under its floor on the 8 odds seeds, nothing to replay (${minutes.toFixed(1)} min).`;
  return `Confirmation: ${replayed} cells under their floor on 8 odds seeds, replayed on ${CONFIRM_SEEDS.length} (${runs} runs, ${bouts} bouts, ${minutes.toFixed(1)} min extra): ${failures.length} still under, ${passed.length} cleared.`;
}

const pct = (share) => `${Math.round(share * 100)}%`;

/** A min failure's note on the most-lost odds seed, when any of its bouts lose on it (empty otherwise). */
const mostLostNote = (cell) => (cell.onMostLostSeed ? `; ${cell.onMostLostSeed} of them lose on odds seed ${cell.mostLostSeed}, the one bouts lose on most` : "");

const interval = (cell) => (cell.halfWidth === undefined ? "" : ` ±${pct(cell.halfWidth)}`);

/** What the confirmation seeds measured for a cell, when it was replayed (empty otherwise). */
function confirmedNote({ rule, confirmed }) {
  if (confirmed === undefined) return "";
  if (confirmed === null) return `; confirmation measured no bouts (on ${CONFIRM_SEEDS.length} confirmation seeds), so it still fails`;
  const measured = rule === "mean" ? `average ${pct(confirmed.value)}${interval(confirmed)}` : `${confirmed.under} of ${confirmed.of} bouts under ${pct(confirmed.floor)} (lowest ${pct(confirmed.value)})`;
  return `; on ${CONFIRM_SEEDS.length} confirmation seeds: ${measured}`;
}

/** One line per cell: chapter, kind, opponent, what it measured against its floor (a near-floor notice has no weakest),
 *  and what the confirmation seeds measured when it was replayed. */
export function describeCell(cell) {
  const weakest = cell.weakest ? ` (weakest: ${cell.weakest.slice(0, 3).map((foe) => `${foe.opponentId} ${pct(foe.win)} ×${foe.n}`).join(", ")})` : "";
  const measured = cell.rule === "mean"
    ? `average ${pct(cell.value)}${interval(cell)} < ${pct(cell.floor)}${weakest}`
    : `${cell.under} of ${cell.of} bouts under ${pct(cell.floor)} (lowest ${pct(cell.value)}${mostLostNote(cell)})`;
  return `${cellKey(cell)}: ${measured}${confirmedNote(cell)}`;
}

/** Rewrites the simulator's calibration from this run's bouts (it is generated: never edited by hand). */
function writeOdds(odds, root) {
  const comment = "Generated by npm run story:auto-floor -- --write-odds (scripts/story/auto-odds-fit.mjs) from the real-engine Story Auto floor runs: the simulator's stand-in bout calibration (engine/story/sim.mjs simWinChance). Do not edit by hand; the floor check fails when it drifts from the engine.";
  writeFileSync(`${root}/${ODDS_FILE}`, `${JSON.stringify({ $comment: comment, odds }, null, 2)}\n`);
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
  console.log(confirmationLine(result.confirmation));
  for (const cell of result.confirmation.passed) console.log(`cleared on confirmation  ${describeCell(cell)}`);
  console.log(`${result.failures.length} cells under their floor; ${result.failures.length - result.fresh.length} of them known.`);
  for (const cell of result.fresh) console.log(`NEW  ${describeCell(cell)}`);
  // Under the floor, but the interval reaches it: the odds seeds and runs cannot tell. A notice, never a failure.
  for (const cell of result.near) console.log(`near floor  ${describeCell(cell)}`);
  for (const key of result.cleared) console.log(`PASSES NOW (remove from ${KNOWN_FILE}): ${key}`);
  if (shrink && result.cleared.length) { shrinkKnown(result.cleared, "."); console.log(`Removed ${result.cleared.length} cleared cells.`); }
  const rewrite = process.argv.includes("--write-odds");
  if (result.drifted) console.log(rewrite ? `Rewrote ${ODDS_FILE}.` : `DRIFTED: ${ODDS_FILE} no longer matches the engine (npm run story:auto-floor -- --write-odds).`);
  if (rewrite && result.drifted) writeOdds(result.odds, ".");
  if (result.fresh.length || (result.cleared.length && !shrink) || (result.drifted && !rewrite)) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
