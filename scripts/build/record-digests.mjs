#!/usr/bin/env node
// Re-record the seeded equivalence digests (tests/equivalence/digests.json) from the code as it is now, then replay
// them once to prove they reproduce. Recording replaces every runner's digests, so it only runs when asked twice:
//
//   DIGESTS_RECORD=1 npm run digests:record
//
// Record when behaviour is meant to change (or at the end of a cleanup wave, so the digests match what ships), and
// say why in the commit. A refactor that must not change behaviour never re-records: it passes the digests as they are.
import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, rmSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const DIGESTS = join(ROOT, "tests", "equivalence", "digests.json");

if (process.env.DIGESTS_RECORD !== "1") {
  console.error("Refusing to re-record the equivalence digests: they are the proof that a refactor changed nothing.");
  console.error("If behaviour is meant to change, run: DIGESTS_RECORD=1 npm run digests:record");
  process.exit(1);
}

const files = readdirSync(join(ROOT, "tests", "equivalence")).filter((name) => name.endsWith(".test.mjs")).sort().map((name) => `tests/equivalence/${name}`);
const run = (env) => spawnSync(process.execPath, ["--experimental-strip-types", "--test", "--test-concurrency=1", ...files], { cwd: ROOT, stdio: "inherit", env }).status ?? 1;

// Start from nothing, so a runner whose test was deleted drops out of the file.
if (existsSync(DIGESTS)) rmSync(DIGESTS);
if (run({ ...process.env, DIGESTS_RECORD: "1" }) !== 0) { console.error("Recording failed."); process.exit(1); }
console.log("\nRecorded. Replaying to prove the digests reproduce...");
const { DIGESTS_RECORD: _recording, ...compareEnv } = process.env;
if (run(compareEnv) !== 0) { console.error("The digests do not reproduce: a runner is not deterministic."); process.exit(1); }
console.log(`Digests recorded and reproduced: ${files.length} files, tests/equivalence/digests.json`);
