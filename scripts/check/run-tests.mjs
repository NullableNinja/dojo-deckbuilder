#!/usr/bin/env node
// Runs the test suite in tiers (docs/testing.md). Every tests/*.test.mjs and tests/*/*.test.mjs file belongs to the
// fast tier unless tests/slow-tests.json lists it; the slow tier is exactly that list (long simulations, measured).
// A file listed under its `jobs` runs in a CI job of its own and in neither tier (npm run test:story-floor).
//
//   npm test                 the fast tier (every push)
//   npm run test:slow        the slow tier (long simulations; before a merge to main)
//   node scripts/check/run-tests.mjs all
//   node scripts/check/run-tests.mjs measure   time every file on its own and list the ones at or over the slow threshold
//   node scripts/check/run-tests.mjs fast -- --test-name-pattern=Ladder   (anything after -- goes to node --test)
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const SLOW_LIST = join(ROOT, "tests", "slow-tests.json");
const TIERS = new Set(["fast", "slow", "all", "measure"]);

/**
 * Every test file, repo-relative, at any depth under tests/ (fixtures excluded), sorted. A file named like a test with
 * another extension (`*.test.js`, `*.test.ts`) would never run, so it is refused instead of silently left out.
 */
export function allTestFiles(root = ROOT) {
  const files = [];
  const walk = (dir, rel) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = `${rel}/${entry.name}`;
      if (entry.isDirectory()) { if (path !== "tests/fixtures") walk(join(dir, entry.name), path); continue; }
      if (entry.name.endsWith(".test.mjs")) files.push(path);
      else if (/\.test\.[a-z]+$/.test(entry.name)) throw new Error(`${path} would never run: test files end in .test.mjs`);
    }
  };
  walk(join(root, "tests"), "tests");
  return files.sort();
}

/**
 * The slow tier, longest first by its measured seconds: node --test starts files in the order given, so the long files
 * start at once instead of last, when one of them alone would set the tier's wall time.
 */
export function slowTestFiles(root = ROOT) {
  const { files } = JSON.parse(readFileSync(join(root, "tests", "slow-tests.json"), "utf8"));
  return [...files].sort((a, b) => b.seconds - a.seconds || a.file.localeCompare(b.file)).map(({ file }) => file);
}

/** The files that run in a CI job of their own, by job name (tests/slow-tests.json `jobs`). */
export function jobTestFiles(root = ROOT) {
  const { $comment: _note, ...jobs } = JSON.parse(readFileSync(join(root, "tests", "slow-tests.json"), "utf8")).jobs ?? {};
  return Object.fromEntries(Object.entries(jobs).map(([job, files]) => [job, files.map(({ file }) => file)]));
}

export function filesForTier(tier, root = ROOT) {
  const all = allTestFiles(root);
  const slow = new Set(slowTestFiles(root));
  const jobs = jobTestFiles(root);
  const ownJob = new Set(Object.values(jobs).flat());
  const missing = [...slow, ...ownJob].filter((file) => !all.includes(file));
  if (missing.length) throw new Error(`tests/slow-tests.json lists files that do not exist: ${missing.join(", ")}`);
  if (tier === "all") return all;
  if (jobs[tier]) return jobs[tier];
  if (tier === "slow") return slowTestFiles(root).filter((file) => !ownJob.has(file));
  return all.filter((file) => !ownJob.has(file) && !slow.has(file));
}

/** Time each test file on its own (one at a time, so the numbers compare) and print them slowest first. */
function measure(threshold) {
  const timed = allTestFiles().map((file) => {
    const started = process.hrtime.bigint();
    const run = spawnSync(process.execPath, ["--experimental-strip-types", "--test", file], { cwd: ROOT, stdio: "ignore" });
    const seconds = Number(process.hrtime.bigint() - started) / 1e9;
    process.stderr.write(`${seconds.toFixed(1).padStart(7)}s ${run.status === 0 ? "  " : "! "}${file}\n`);
    return { file, seconds: Math.round(seconds), passed: run.status === 0 };
  }).sort((a, b) => b.seconds - a.seconds || a.file.localeCompare(b.file));
  console.log(JSON.stringify(timed.filter(({ seconds }) => seconds >= threshold).map(({ file, seconds }) => ({ file, seconds })), null, 2));
  return timed.every(({ passed }) => passed) ? 0 : 1;
}

function main(argv) {
  const separator = argv.indexOf("--");
  const own = separator < 0 ? argv : argv.slice(0, separator);
  const passThrough = separator < 0 ? [] : argv.slice(separator + 1);
  const tier = own[0] ?? "fast";
  if (!existsSync(SLOW_LIST)) { console.error("tests/slow-tests.json is missing"); return 2; }
  if (!TIERS.has(tier) && !jobTestFiles()[tier]) { console.error(`unknown tier "${tier}": use fast, slow, all or a job in tests/slow-tests.json`); return 2; }
  if (tier === "measure") return measure(JSON.parse(readFileSync(SLOW_LIST, "utf8")).thresholdSeconds);
  const files = filesForTier(tier);
  const run = spawnSync(process.execPath, ["--experimental-strip-types", "--test", ...passThrough, ...files], { cwd: ROOT, stdio: "inherit" });
  return run.status ?? 1;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) process.exitCode = main(process.argv.slice(2));
