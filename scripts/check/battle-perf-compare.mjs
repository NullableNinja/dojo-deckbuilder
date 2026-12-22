#!/usr/bin/env node
// The CI perf check (.github/workflows/deploy-pages.yml, battle-perf): compares two runs of the battle probe
// (scripts/measure/battle-perf.mjs) made on the same runner, the pull request's base and its head, and fails when the
// phone bout's p95 frame time or the tap's p50 to the paint that answers it got more than 15% worse. Same machine, same
// seed, so the comparison holds where a stored number from another machine would not.
//
// With --taps (the probe's --ab file: base and head tapped in alternating sessions on this runner), the tap's p50 to
// the next frame, and to the paint that answers it (Event Timing), are judged on those taps instead of each run's few:
// each fails only when the head is more than 15% slower (the median shift over the base's median) AND slower beyond
// this job's own noise (one-sided Mann-Whitney p < 0.01; scripts/lib/battle-perf-stats.mjs). Without enough
// interleaved answers, the single runs' response p50 counts only when it rose by more than a frame and its p95 rose too.
//
//   node scripts/check/battle-perf-compare.mjs base.json head.json [--taps ab.json] [--profile phone] [--tolerance 0.15]
import { readFileSync } from "node:fs";
import { compareRuns, tapVerdict } from "../lib/battle-perf-stats.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : fallback; };
const [basePath, headPath] = args.filter((arg, index) => !arg.startsWith("--") && !args[index - 1]?.startsWith("--"));
const profile = flag("--profile", "phone");
const tolerance = Number(flag("--tolerance", 0.15));
const tapsPath = flag("--taps", null);
const read = (path) => JSON.parse(readFileSync(path, "utf8")).profiles?.[profile];

const ab = tapsPath ? JSON.parse(readFileSync(tapsPath, "utf8")).ab : null;
const taps = ab ? tapVerdict(ab.base.taps, ab.head.taps, { tolerance }) : null;
// The paint that answers each tap (Event Timing), on the same interleaved sessions: judged the same way when both
// sides have enough of them, and then it stands in for the single runs' response p50.
const answers = ab?.base?.response && ab?.head?.response ? { ...tapVerdict(ab.base.response, ab.head.response, { tolerance }), key: "tap response p50" } : null;
const judgedTogether = ["tap p50", ...(answers?.enough ? ["tap response p50"] : [])];
const rows = compareRuns(read(basePath), read(headPath), tolerance, { skip: ab ? judgedTogether : [] });
console.log(`Battle perf, ${profile} profile: base → this change (fails over +${tolerance * 100}%)`);
for (const row of rows) console.log(`  ${row.key}: ${row.was} → ${row.now} ms${row.change == null ? "" : ` (${row.change > 0 ? "+" : ""}${row.change}%)`}${row.worse ? "  WORSE" : ""}`);
for (const verdict of [taps, answers].filter(Boolean)) {
  const sign = verdict.change > 0 ? "+" : "";
  const enough = verdict.enough ? "" : `  (too few to judge: ${verdict.taps.join(" and ")}; the single runs' number stands)`;
  console.log(`  ${verdict.key} (interleaved, ${verdict.taps[0]} and ${verdict.taps[1]}): ${verdict.was} → ${verdict.now} ms (${sign}${verdict.change}%), one-sided p ${verdict.p}${verdict.worse ? "  WORSE" : ""}${enough}`);
}
if (rows.some((row) => row.worse) || taps?.worse || answers?.worse) process.exitCode = 1;
