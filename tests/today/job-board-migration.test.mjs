// Save migration paper-fu-job-board-v1 version 2 -> 3 (docs/cleanup/job-board-case-study.md §4.3): Dispatch is retired.
// A version 2 save with one won crew never collected, one still out (won) and one collected migrates to version 3:
// the two unpaid wins are settled exactly once (receipt `contract:<day>:<id>`), every completion is kept, the
// `dispatches` key is gone and the record as it was is kept once under its backup key.
import test from "node:test";
import assert from "node:assert/strict";
import { setSaveBackend } from "../../app/platform/save-store.ts";
import { saveKey } from "../../app/platform/save-manifest.ts";

function memoryStorage() {
  const map = new Map();
  return { map, get length() { return map.size; }, key: (index) => [...map.keys()][index] ?? null, getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key), clear: () => map.clear() };
}
const storage = memoryStorage();
setSaveBackend("local", () => storage);

const { careerStore } = await import("../../app/career/career.ts");
const { settleRetiredDispatches, settleContract } = await import("../../app/today/job-settle.ts");
const { contractById, readJobs } = await import("../../app/today/job-board.ts");
const { JOB_BOARD_BACKUP_KEY, unpaidDispatches } = await import("../../app/today/job-progress.ts");

const KEY = saveKey("paper-fu-job-board-v1");
const crew = (id, extra) => ({ id, crew: ["DDB-CHR-CORE-020"], team: ["DDB-CHR-CORE-020"], opponents: [], pack: "p", kits: {}, synergy: {}, startedAt: "2026-12-10T09:00:00Z", rounds: 9, ...extra });
const V2 = {
  version: 2,
  completions: [
    { day: "2026-12-09", contractId: "job-01", client: contractById("job-01").client, fighters: ["DDB-CHR-CORE-020"], at: "2026-12-09T10:00:00Z" },
    { day: "2026-12-10", contractId: "job-03", client: contractById("job-03").client, fighters: ["DDB-CHR-CORE-020"], dispatched: true, at: "2026-12-10T10:00:00Z" },
  ],
  dispatches: [
    crew("2026-12-10/job-02", { day: "2026-12-10", contractId: "job-02", readyAt: "2026-12-10T09:30:00Z", won: true, collected: false }),
    crew("2026-12-11/job-10", { day: "2026-12-11", contractId: "job-10", readyAt: "2999-01-01T00:00:00Z", won: true, collected: false }),
    crew("2026-12-10/job-03", { day: "2026-12-10", contractId: "job-03", readyAt: "2026-12-10T09:30:00Z", won: true, collected: true }),
  ],
};

test("a version 2 save keeps every completion, pays its unpaid crews exactly once and drops dispatches", () => {
  careerStore.get(); // a career on this device (created on first read)
  assert.equal(careerStore.get().status, "career");
  storage.setItem(KEY, JSON.stringify(V2));
  assert.deepEqual(unpaidDispatches(V2).map((entry) => entry.contractId), ["job-02", "job-10"], "won and uncollected, back or still out");
  const meritBefore = careerStore.get().state.merit;

  const settled = settleRetiredDispatches();
  assert.equal(settled.length, 2);
  assert.ok(settled.every((entry) => entry.payroll?.eligible), "each unpaid win pays its fee");
  const paid = settled.reduce((sum, entry) => sum + entry.payroll.merit, 0);
  assert.ok(paid > 0);
  assert.equal(careerStore.get().state.merit - meritBefore, settled.reduce((sum, entry) => sum + (entry.payroll.counted ?? entry.payroll.merit), 0));
  assert.ok(settled.every((entry) => entry.payroll.tickets === 0), "a crew's fee pays no tickets");

  const stored = JSON.parse(storage.getItem(KEY));
  assert.equal(stored.version, 3);
  assert.equal("dispatches" in stored, false);
  assert.deepEqual(stored.completions.map((entry) => `${entry.day}/${entry.contractId}`).sort(), ["2026-12-09/job-01", "2026-12-10/job-02", "2026-12-10/job-03", "2026-12-11/job-10"]);
  assert.equal(stored.completions.find((entry) => entry.contractId === "job-03").dispatched, true, "an old crew's completion stays readable as history");
  assert.deepEqual(JSON.parse(storage.getItem(JOB_BOARD_BACKUP_KEY)), V2, "the record as it was is backed up first");

  // Exactly once: the migration does not run again, and replaying the same v2 record pays nothing more.
  const meritAfter = careerStore.get().state.merit;
  assert.deepEqual(settleRetiredDispatches(), []);
  storage.setItem(KEY, JSON.stringify(V2));
  const replay = settleRetiredDispatches();
  assert.ok(replay.every((entry) => entry.payroll?.eligible === false && entry.payroll.reason === "already-paid"), "receipt ids stop a second payment");
  assert.equal(careerStore.get().state.merit, meritAfter);
  assert.equal(readJobs().completions.length, 4);
  assert.deepEqual(JSON.parse(storage.getItem(JOB_BOARD_BACKUP_KEY)), V2, "an existing backup is never replaced");
});

test("settling a contract on the mat migrates a version 2 save first, so no unpaid crew is lost", () => {
  storage.setItem(KEY, JSON.stringify({ ...V2, completions: [], dispatches: [crew("2026-12-12/job-04", { day: "2026-12-12", contractId: "job-04", readyAt: "2026-12-12T09:30:00Z", won: true, collected: false })] }));
  settleContract("2026-12-12", contractById("job-05"), ["DDB-CHR-CORE-021"]);
  const stored = JSON.parse(storage.getItem(KEY));
  assert.equal(stored.version, 3);
  assert.deepEqual(stored.completions.map((entry) => entry.contractId).sort(), ["job-04", "job-05"]);
});
