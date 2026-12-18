#!/usr/bin/env node
// The CI perf check (.github/workflows/deploy-pages.yml, battle-perf): compares two runs of the battle probe
// (scripts/measure/battle-perf.mjs) made on the same runner, the pull request's base and its head, and fails when the
// phone bout's p95 frame time or the tap's p50 to the paint that answers it got more than 15% worse. Same machine, same
// seed, so the comparison holds where a stored number from another machine would not.
//
// With --taps (the probe's --ab file: base and head tapped in alternating sessions on this runner), the tap's p50 to
// the next frame is judged on those taps instead of each run's five: it fails only when the head is more than 15% slower
// (the median shift over the base's median) AND slower beyond this job's own noise (one-sided Mann-Whitney p < 0.01;
// scripts/lib/battle-perf-stats.mjs). When that file also holds each session's frames, the p95 frame is judged on
// them the same way: the sessions slower (Mann-Whitney over their mean gaps, p < 0.01) AND the pooled p95 more than 15%
// worse or the pooled mean frame gap at least 10% slower.
//
//   node scripts/check/battle-perf-compare.mjs base.json head.json [--taps ab.json] [--profile phone] [--tolerance 0.15]
import { readFileSync } from "node:fs";
import { compareRuns, frameVerdict, tapVerdict } from "../lib/battle-perf-stats.mjs";

const args = process.argv.slice(2);
const flag = (name, fallback) => { const index = args.indexOf(name); return index >= 0 ? args[index + 1] : fallback; };
const [basePath, headPath] = args.filter((arg, index) => !arg.startsWith("--") && !args[index - 1]?.startsWith("--"));
const profile = flag("--profile", "phone");
const tolerance = Number(flag("--tolerance", 0.15));
const tapsPath = flag("--taps", null);
const read = (path) => JSON.parse(readFileSync(path, "utf8")).profiles?.[profile];

const ab = tapsPath ? JSON.parse(readFileSync(tapsPath, "utf8")).ab : null;
const sessionFrames = ab?.base.frames?.some((frames) => frames.length) && ab?.head.frames?.some((frames) => frames.length);
const rows = compareRuns(read(basePath), read(headPath), tolerance, { skip: [...(ab ? ["tap p50"] : []), ...(sessionFrames ? ["p95 frame"] : [])] });
const taps = ab ? tapVerdict(ab.base.taps, ab.head.taps, { tolerance }) : null;
const frames = sessionFrames ? frameVerdict(ab.base.frames, ab.head.frames, { tolerance }) : null;
console.log(`Battle perf, ${profile} profile: base → this change (fails over +${tolerance * 100}%)`);
for (const row of rows) console.log(`  ${row.key}: ${row.was} → ${row.now} ms${row.change == null ? "" : ` (${row.change > 0 ? "+" : ""}${row.change}%)`}${row.worse ? "  WORSE" : ""}`);
if (taps) {
  const sign = taps.change > 0 ? "+" : "";
  const enough = taps.enough ? "" : `  (too few taps to judge: ${taps.taps.join(" and ")})`;
  console.log(`  ${taps.key} (interleaved, ${taps.taps[0]} and ${taps.taps[1]} taps): ${taps.was} → ${taps.now} ms (${sign}${taps.change}%), one-sided p ${taps.p}${taps.worse ? "  WORSE" : ""}${enough}`);
}
if (frames) {
  const sign = frames.change > 0 ? "+" : "";
  const enough = frames.enough ? "" : `  (too few sessions to judge: ${frames.sessions.join(" and ")})`;
  const meanSign = frames.meanChange > 0 ? "+" : "";
  console.log(`  ${frames.key} (interleaved, ${frames.sessions[0]} and ${frames.sessions[1]} sessions): ${frames.was} → ${frames.now} ms (${sign}${frames.change}%), mean gap ${frames.meanWas} → ${frames.meanNow} ms (${meanSign}${frames.meanChange}%), Mann-Whitney over sessions p ${frames.p}${frames.worse ? "  WORSE" : ""}${enough}`);
}
if (rows.some((row) => row.worse) || taps?.worse || frames?.worse) process.exitCode = 1;
