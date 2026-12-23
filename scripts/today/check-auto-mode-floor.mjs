#!/usr/bin/env node
// The Auto mode floor check (docs/decisions/daily/auto-mode-floors.md): every cell of content/auto-mode-floors.json
// played by its styles on the real engine, over a few workers (scripts/today/auto-mode-floor.mjs), against its floors.
// It fails on a rate under its floor that the known list does not name, and on a known key that now passes, which must
// come off the list: the list only shrinks.
//
//   npm run modes:floor                  check (exit 1 on a new failure or a cleared one)
//   npm run modes:floor -- --shrink      also remove the cleared keys from the known list (never adds one)
//   npm run modes:floor -- --rates       print every rate, not only the failures
import { readFileSync, writeFileSync } from "node:fs";
import { AUTO_STYLES } from "../../app/mat/auto-styles.ts";
import { floorWorkers, playOnWorkers } from "../lib/worker-jobs.mjs";
import { cellRates, compareKnown, floorFailures, floorJobs, KNOWN_FILE, readFloors, readKnown } from "./auto-mode-floor.mjs";

/** The Auto styles by id, and the default one (content/auto-styles.json). */
export const styleIds = () => ({ styles: AUTO_STYLES.styles.map((style) => style.id), defaultStyle: AUTO_STYLES.default });

/** Plays every cell's bouts and returns its rates (`cells`: the floor file's, or a subset). */
export async function measureCells(cells, workers = floorWorkers()) {
  const { styles, defaultStyle } = styleIds();
  const results = await playOnWorkers(new URL("./auto-mode-floor-worker.mjs", import.meta.url), floorJobs(cells, styles, defaultStyle), workers);
  return cellRates(results, cells, defaultStyle);
}

/** Runs the check: every rate, the failures, the ratchet's verdict, and how long it took. */
export async function runModeFloorCheck({ workers = floorWorkers(), root = "." } = {}) {
  const started = Date.now();
  const rates = await measureCells(readFloors(root).cells, workers);
  const failures = floorFailures(rates);
  return { ...compareKnown(failures, readKnown(root)), rates, failures, workers, minutes: (Date.now() - started) / 60000 };
}

const pct = (share) => `${(share * 100).toFixed(1)}%`;
/** One line per rate: its key, rate (wins of bouts) and floor. */
export const describeRate = (rate) => `${rate.key}: ${pct(rate.win)} (${rate.wins} of ${rate.bouts})${rate.floor === undefined ? "" : `, floor ${pct(rate.floor)}`}`;

function shrinkKnown(cleared, root) {
  const path = `${root}/${KNOWN_FILE}`;
  const file = JSON.parse(readFileSync(path, "utf8"));
  writeFileSync(path, `${JSON.stringify({ ...file, failures: file.failures.filter((key) => !cleared.includes(key)) }, null, 2)}\n`);
}

async function main() {
  const result = await runModeFloorCheck();
  console.log(`Auto mode floor: ${result.rates.length} rates, ${result.workers} workers, ${result.minutes.toFixed(1)} min.`);
  if (process.argv.includes("--rates")) for (const rate of result.rates) console.log(`  ${describeRate(rate)}`);
  console.log(`${result.failures.length} rates under their floor; ${result.failures.length - result.fresh.length} of them known.`);
  for (const failure of result.fresh) console.log(`NEW  ${describeRate(failure)}`);
  for (const key of result.cleared) console.log(`PASSES NOW (remove from ${KNOWN_FILE}): ${key}`);
  const shrink = process.argv.includes("--shrink");
  if (shrink && result.cleared.length) { shrinkKnown(result.cleared, "."); console.log(`Removed ${result.cleared.length} cleared keys.`); }
  if (result.fresh.length || (result.cleared.length && !shrink)) process.exitCode = 1;
}

if (import.meta.url === `file://${process.argv[1]}`) await main();
