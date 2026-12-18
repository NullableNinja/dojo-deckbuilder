// The engine-split snapshot (scripts/measure/engine-split-snapshot.mjs) keeps working: a quick run over a tiny corpus
// finishes, covers every section, plays every case without an error, and prints the same digest twice.
import test from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const SECTIONS = ["surface", "cards", "matches", "combos", "tables", "bosses", "fingerprint"];
const quickSnapshot = (out) => spawnSync(process.execPath, ["scripts/measure/engine-split-snapshot.mjs", "--root", ".", "--out", out, "--quick"], { encoding: "utf8" });

test("a quick engine-split snapshot covers every section without an error, and repeats exactly", () => {
  const dir = mkdtempSync(join(tmpdir(), "engine-split-"));
  try {
    const runs = [join(dir, "a.json"), join(dir, "b.json")].map((out) => {
      const run = quickSnapshot(out);
      assert.equal(run.status, 0, run.stderr);
      return readFileSync(out, "utf8");
    });
    const snapshot = JSON.parse(runs[0]);
    assert.deepEqual(Object.keys(snapshot), SECTIONS);
    for (const section of SECTIONS) {
      assert.ok(Object.keys(snapshot[section]).length > 0, `${section} has cases`);
      assert.deepEqual(Object.entries(snapshot[section]).filter(([, value]) => value.startsWith("ERROR")), [], `${section} plays without errors`);
    }
    assert.equal(runs[1], runs[0], "the same snapshot on every run");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
