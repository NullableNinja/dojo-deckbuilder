// Smoke test for scripts/measure/ladder-measure.mjs (npm run ladder:measure): two whole runs on Standing Orders with real
// engine bouts finish (won or lost, never stuck on a stop that asks) and summarize into the measure's row.
import test from "node:test";
import assert from "node:assert/strict";
import { BANDS, measureRun, seedFor, summarize } from "../../scripts/measure/ladder-measure.mjs";

test("ladder:measure plays two whole runs on the real model and reports them", async () => {
  const records = [await measureRun({ style: "balanced", index: 0 }), await measureRun({ style: "balanced", index: 1 })];
  for (const rec of records) {
    assert.ok(rec.status === "won" || rec.status === "lost", `run ${rec.index} finished (${rec.status}, stuck ${rec.stuck})`);
    assert.equal(rec.stuck, null, "no stop asked");
    assert.ok(rec.bouts >= 1 && rec.events >= 1, "bouts and events were played");
    assert.equal(rec.forkRepeats, 0, "no two consecutive forks share a trade");
    assert.ok(rec.floor >= 1 && rec.floor <= 7);
  }
  assert.notEqual(records[0].fighterId, records[1].fighterId, "fighters rotate");
  assert.equal(seedFor(1, 0), records[0].seed, "seeds are fixed per run index");
  const row = summarize(records);
  assert.equal(row.runs, 2);
  assert.equal(row.lossesByFloor.reduce((a, b) => a + b, 0), records.filter((rec) => rec.status === "lost").length);
  assert.deepEqual(BANDS.balanced, [0.52, 0.64]);
});
