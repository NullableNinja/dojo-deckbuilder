#!/usr/bin/env node
// The CI perf check (.github/workflows/deploy-pages.yml, battle-perf): compares two runs of the battle probe
// (scripts/measure/battle-perf.mjs) made on the same runner, the pull request's base and its head, and fails when the
// phone bout's p95 frame time or the tap's p50 got more than 15% worse. Same machine, same seed, so the comparison holds
// where a stored number from another machine would not.
//
//   node scripts/check/battle-perf-compare.mjs base.json head.json [--profile phone] [--tolerance 0.15]
import { readFileSync } from "node:fs";
import { compareRuns } from "../lib/battle-perf-stats.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : fallback; };
const [basePath, headPath] = args.filter((arg, index) => !arg.startsWith("--") && !args[index - 1]?.startsWith("--"));
const profile = flag("--profile", "phone");
const tolerance = Number(flag("--tolerance", 0.15));
const read = (path) => JSON.parse(readFileSync(path, "utf8")).profiles?.[profile];

const rows = compareRuns(read(basePath), read(headPath), tolerance);
console.log(`Battle perf, ${profile} profile: base → this change (fails over +${tolerance * 100}%)`);
for (const row of rows) console.log(`  ${row.key}: ${row.was} → ${row.now} ms${row.change == null ? "" : ` (${row.change > 0 ? "+" : ""}${row.change}%)`}${row.worse ? "  WORSE" : ""}`);
if (rows.some((row) => row.worse)) process.exitCode = 1;
