#!/usr/bin/env node
// The Auto mode floor check (docs/decisions/daily/auto-mode-floors.md): every cell of content/auto-mode-floors.json
// played by its styles on the real engine, over a few workers (scripts/today/auto-mode-floor.mjs), against its floors.
// It fails on a rate under its floor that the known list does not name, and on a known key that now passes, which must
// come off the list: the list only shrinks.
//
// Only the default style gates (a pull request's slow tier). The other styles and the whole-run Temp contract floor are
// reported, never gating (the nightly Auto soak runs them).
//
//   npm run modes:floor                  check (exit 1 on a new failure or a cleared one)
//   npm run modes:floor -- --shrink      also remove the cleared keys from the known list (never adds one)
//   npm run modes:floor -- --rates       print every rate, not only the failures
//   npm run modes:floor -- --styles      also play and report every other style (at `bouts`, or `soakBouts` with --soak)
//   npm run modes:floor -- --runs        also play and report Temp contracts cleared on Auto (content `runs`)
import { readFileSync, writeFileSync } from "node:fs";
import { AUTO_STYLES } from "../../app/mat/auto-styles.ts";
import { autoController } from "../../engine/seat-control.mjs";
import { floorWorkers, playOnWorkers } from "../lib/worker-jobs.mjs";
import { cellRates, compareKnown, floorFailures, floorJobs, KNOWN_FILE, nearFloor, readFloors, readKnown } from "./auto-mode-floor.mjs";

/** The Auto styles by id, and the default one (content/auto-styles.json). */
export const styleIds = () => ({ styles: AUTO_STYLES.styles.map((style) => style.id), defaultStyle: AUTO_STYLES.default });

/** Plays every cell's bouts and returns its rates (`cells`: the floor file's, or a subset; `options`: floorJobs'). */
export async function measureCells(cells, workers = floorWorkers(), options = {}) {
  const { styles, defaultStyle } = styleIds();
  const results = await playOnWorkers(new URL("./auto-mode-floor-worker.mjs", import.meta.url), floorJobs(cells, styles, defaultStyle, options), workers);
  return cellRates(results, cells, defaultStyle);
}

/**
 * Runs the check: every rate, the gating failures (the default style's), the ratchet's verdict on them, the other
 * styles' failures as a report, and how long it took.
 */
export async function runModeFloorCheck({ workers = floorWorkers(), root = ".", withStyles = false, soak = false } = {}) {
  const started = Date.now();
  const { defaultStyle } = styleIds();
  const rates = await measureCells(readFloors(root).cells, workers, { withStyles, soak });
  const gated = rates.filter((rate) => rate.style === defaultStyle);
  const failures = floorFailures(gated);
  const styleFailures = floorFailures(rates.filter((rate) => rate.style !== defaultStyle));
  return { ...compareKnown(failures, readKnown(root)), rates, failures, near: nearFloor(rates), styleFailures, workers, minutes: (Date.now() - started) / 60000 };
}

/** Temp contracts played on Auto at the default style (content `runs.temp-contract`): the share cleared, against its floor. */
export async function measureTempContracts(root = ".") {
  const run = readFloors(root).runs["temp-contract"];
  const { playTempContract, contractCleared } = await import("../measure/temp-contract-play.mjs");
  const player = autoController(styleIds().defaultStyle);
  const cleared = Array.from({ length: run.contracts }, (_, index) => contractCleared(playTempContract(index, { player }))).filter(Boolean).length;
  return { key: "temp-contract", wins: cleared, bouts: run.contracts, win: cleared / run.contracts, floor: run.floor };
}

const pct = (share) => `${(share * 100).toFixed(1)}%`;
/** One line per rate: its key, rate (wins of bouts), its 95% interval and floor. */
export const describeRate = (rate) => `${rate.key}: ${pct(rate.win)} (${rate.wins} of ${rate.bouts}${rate.high === undefined ? "" : `, 95% ${pct(rate.low)}–${pct(rate.high)}`})${rate.floor === undefined ? "" : `, floor ${pct(rate.floor)}`}`;

function shrinkKnown(cleared, root) {
  const path = `${root}/${KNOWN_FILE}`;
  const file = JSON.parse(readFileSync(path, "utf8"));
  writeFileSync(path, `${JSON.stringify({ ...file, failures: file.failures.filter((key) => !cleared.includes(key)) }, null, 2)}\n`);
}

async function main() {
  const result = await runModeFloorCheck({ withStyles: process.argv.includes("--styles"), soak: process.argv.includes("--soak") });
  console.log(`Auto mode floor: ${result.rates.length} rates, ${result.workers} workers, ${result.minutes.toFixed(1)} min.`);
  if (process.argv.includes("--rates")) for (const rate of result.rates) console.log(`  ${describeRate(rate)}`);
  console.log(`${result.failures.length} rates under their floor; ${result.failures.length - result.fresh.length} of them known.`);
  for (const failure of result.fresh) console.log(`NEW  ${describeRate(failure)}`);
  for (const key of result.cleared) console.log(`PASSES NOW (remove from ${KNOWN_FILE}): ${key}`);
  for (const rate of result.near) console.log(`NEAR THE FLOOR (not failed)  ${describeRate(rate)}`);
  for (const failure of result.styleFailures) console.log(`REPORT (not gating)  ${describeRate(failure)}`);
  if (process.argv.includes("--runs")) {
    const temp = await measureTempContracts();
    console.log(`${temp.win < temp.floor ? "REPORT (not gating)  " : ""}Temp contracts on Auto: ${describeRate(temp)}`);
  }
  const shrink = process.argv.includes("--shrink");
  if (shrink && result.cleared.length) { shrinkKnown(result.cleared, "."); console.log(`Removed ${result.cleared.length} cleared keys.`); }
  if (result.fresh.length || (result.cleared.length && !shrink)) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
