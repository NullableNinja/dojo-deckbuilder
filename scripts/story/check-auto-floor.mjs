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
//   npm run story:auto-floor -- --shard 1/2 --out a.json   play every second chapter and write its runs (CI's parts)
//   npm run story:auto-floor -- --join a.json b.json       the verdict over shard files, as one whole run's
import { readFileSync, writeFileSync } from "node:fs";
import { floorWorkers, playOnWorkers } from "../lib/worker-jobs.mjs";
import { cellKey, compareKnown, CONFIRM_SEEDS, confirmedFailures, confirmJobs, floorFailures, floorJobs, floorsFor, KNOWN_FILE, nearFloor, readKnown } from "./auto-floor.mjs";
import { liveArcs, measuredStoryEnv } from "./auto-floor-env.mjs";
import { fitAutoOdds, ODDS_FILE, readAutoOdds } from "./auto-odds-fit.mjs";

/** A shard written `1/2`: its 1-based index and the shard count; no text means every chapter. */
export function parseShard(text) {
  if (!text) return { index: 1, count: 1 };
  const [index, count] = text.split("/").map(Number);
  if (!(Number.isInteger(index) && Number.isInteger(count) && index >= 1 && index <= count)) throw new Error(`a shard is written like 1/2, not "${text}"`);
  return { index, count };
}

/** Shard `index` of `count`'s chapters: every count-th live chapter, in the package's order, so each gets every act. */
export function shardChapters(jobs, { index, count }) {
  const chapters = [...new Set(jobs.map((job) => job.chapterId))];
  return new Set(chapters.filter((_, at) => at % count === index - 1));
}

/** Each live chapter's floors, by its arc's act. */
const floorsOfChapters = (env, jobs) => {
  const actOf = new Map(jobs.map((job) => [job.chapterId, env.pkg.arcs.get(job.arcId).act]));
  return (chapterId) => floorsFor(env.pkg.rules, actOf.get(chapterId));
};

/**
 * A progress line on stderr each tenth of the way: how many `label` are back, the minutes, and the process's memory
 * (its worker threads included). If the part dies mid-run, the last line says how far it got and what it was holding.
 */
const progressLine = (label, started) => (finished, total) => {
  if (finished !== total && Math.floor((finished * 10) / total) === Math.floor(((finished - 1) * 10) / total)) return;
  const megabytes = (bytes) => `${Math.round(bytes / 2 ** 20)} MB`;
  const { rss, heapUsed } = process.memoryUsage();
  process.stderr.write(`Story Auto floor: ${finished} of ${total} ${label} back after ${((Date.now() - started) / 60000).toFixed(1)} min; memory ${megabytes(rss)} (main heap ${megabytes(heapUsed)})\n`);
};

/**
 * Plays one shard (CI runs two side by side): its chapters' runs, and the confirmation replays of its cells under their
 * floor on the odds seeds. Floors are per chapter, so a shard finds exactly the cells a whole run would replay there.
 * What it returns is plain data (judgeFloor reads it, or a CI job writes it for the one that judges).
 */
export async function playFloorShard({ shard = { index: 1, count: 1 }, workers = floorWorkers() } = {}) {
  const started = Date.now();
  const env = measuredStoryEnv();
  const all = floorJobs(env, liveArcs());
  const mine = shardChapters(all, shard);
  const jobs = all.filter((job) => mine.has(job.chapterId));
  const play = (batch, label) => playOnWorkers(new URL("./auto-floor-worker.mjs", import.meta.url), batch, workers, { onResult: progressLine(label, started) });
  const runs = await play(jobs, "runs");
  const confirmStarted = Date.now();
  const underOnOddsSeeds = floorFailures(runs.flatMap((run) => run.bouts), floorsOfChapters(env, jobs));
  const confirmRuns = underOnOddsSeeds.length ? await play(confirmJobs(underOnOddsSeeds, jobs), "confirmation runs") : [];
  return { shard, chapters: [...mine], runs, confirmRuns, workers, minutes: (Date.now() - started) / 60000, confirmMinutes: (Date.now() - confirmStarted) / 60000 };
}

/**
 * The verdict over every shard's runs, the same as one whole run's: the runs are put back in the board's job order
 * before anything is measured, so the failures, the confirmation and the calibration's fit (a least-squares sum, which
 * depends on order) come out byte for byte as unsharded. Throws unless every live chapter's runs are here exactly once.
 */
export async function judgeFloor(parts, root = ".") {
  const env = measuredStoryEnv();
  const jobs = floorJobs(env, liveArcs());
  const keyOf = (run) => `${run.chapterId} ${run.seed}`;
  const order = new Map(jobs.map((job, at) => [keyOf(job), at]));
  const inOrder = (runs) => [...runs].sort((a, b) => order.get(keyOf(a)) - order.get(keyOf(b)));
  const runs = inOrder(parts.flatMap((part) => part.runs));
  const keys = runs.map(keyOf);
  if (keys.length !== jobs.length || new Set(keys).size !== keys.length || keys.some((key) => !order.has(key))) throw new Error(`the shards hold ${keys.length} runs (${new Set(keys).size} distinct) of the ${jobs.length} live ones`);
  const floorsOf = floorsOfChapters(env, jobs);
  const bouts = runs.flatMap((run) => run.bouts);
  // The shards already played the replays: the confirmation reads them instead of playing again.
  const replayed = inOrder(parts.flatMap((part) => part.confirmRuns));
  const confirmed = await confirmFloor({ failures: floorFailures(bouts, floorsOf), jobs, floorsOf, play: async () => replayed });
  const confirmation = { ...confirmed, minutes: Math.max(...parts.map((part) => part.confirmMinutes)) };
  const { failures } = confirmation;
  const odds = fitAutoOdds(bouts);
  const drifted = JSON.stringify(odds) !== JSON.stringify(readAutoOdds(root));
  const workers = Math.max(...parts.map((part) => part.workers));
  return { ...compareKnown(failures, readKnown(root)), failures, confirmation, near: nearFloor(bouts, floorsOf), runs, odds, drifted, workers, minutes: Math.max(...parts.map((part) => part.minutes)) };
}

/** Runs the whole check on this machine: the failures, the ratchet's verdict against the known list, and how long it took. */
export async function runFloorCheck({ workers = floorWorkers(), root = "." } = {}) {
  return judgeFloor([await playFloorShard({ workers })], root);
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

/** The argument after `flag`, or the arguments after it up to the next flag (`many`), or null. */
function argument(flag, many = false) {
  const at = process.argv.indexOf(flag);
  if (at < 0) return null;
  const rest = process.argv.slice(at + 1);
  const end = rest.findIndex((value) => value.startsWith("--"));
  const values = end < 0 ? rest : rest.slice(0, end);
  return many ? values : values[0] ?? null;
}

/** The result to report: a whole run, or the verdict over shard files (--join). A shard (--shard i/n --out file) writes its runs and stops. */
async function resultOrShard() {
  const out = argument("--out");
  if (argument("--shard")) {
    const part = await playFloorShard({ shard: parseShard(argument("--shard")) });
    writeFileSync(out, JSON.stringify(part));
    console.log(`Story Auto floor, shard ${part.shard.index} of ${part.shard.count}: ${part.chapters.length} chapters, ${part.runs.length} runs and ${part.confirmRuns.length} confirmation runs on ${part.workers} workers in ${part.minutes.toFixed(1)} min, written to ${out}.`);
    return null;
  }
  const files = argument("--join", true);
  return files ? judgeFloor(files.map((file) => JSON.parse(readFileSync(file, "utf8")))) : runFloorCheck();
}

async function main() {
  const shrink = process.argv.includes("--shrink");
  const result = await resultOrShard();
  if (!result) return;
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
