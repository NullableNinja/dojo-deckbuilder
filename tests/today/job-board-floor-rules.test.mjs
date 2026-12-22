// The Job Board floor's rules (docs/decisions/job-board-floor.md), on made-up results: each contract's rate against its
// tier's floor, the bouts every contract gets, and the ratchet (a new failure fails, a listed contract that passes must
// come off). The real-engine run is tests/today/job-board-floor.test.mjs, in the auto-floors CI job.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { boardContracts } from "../../scripts/today/check-job-floor.mjs";
import { compareKnown, contractRates, FLOOR_DAYS, FLOOR_FIGHTERS, floorFailures, floorJobs, KNOWN_FILE } from "../../scripts/today/job-floor.mjs";

const board = JSON.parse(readFileSync("content/job-board.json", "utf8"));

test("every contract is played by the floor's fighters (never against itself) on each of its days", () => {
  const jobs = floorJobs([{ id: "a", opponent: FLOOR_FIGHTERS[0] }, { id: "b", opponent: "DDB-CHR-CORE-099" }]);
  assert.equal(jobs.filter((job) => job.contractId === "a").length, (FLOOR_FIGHTERS.length - 1) * FLOOR_DAYS.length);
  assert.equal(jobs.filter((job) => job.contractId === "b").length, FLOOR_FIGHTERS.length * FLOOR_DAYS.length);
  assert.ok(!jobs.some((job) => job.contractId === "a" && job.fighterId === FLOOR_FIGHTERS[0]));
});

test("a contract under its tier's floor fails; a tier with no floor is not checked; the ratchet names new and cleared ones", () => {
  const contracts = [{ id: "r1", tier: "routine" }, { id: "r2", tier: "routine" }, { id: "h1", tier: "hazardous" }, { id: "x", tier: "unfloored" }];
  const results = [
    ...Array.from({ length: 10 }, (_, at) => ({ contractId: "r1", won: at < 9 })),
    ...Array.from({ length: 10 }, (_, at) => ({ contractId: "r2", won: at < 8 })),
    ...Array.from({ length: 10 }, (_, at) => ({ contractId: "h1", won: at < 3 })),
    ...Array.from({ length: 10 }, () => ({ contractId: "x", won: false })),
  ];
  const rates = contractRates(results, contracts);
  assert.deepEqual(rates.map((rate) => rate.win), [0.9, 0.8, 0.3, 0]);
  const failures = floorFailures(rates, { routine: 0.85, hazardous: 0.4 });
  assert.deepEqual(failures.map((failure) => [failure.contractId, failure.floor]), [["r2", 0.85], ["h1", 0.4]]);
  const { fresh, cleared } = compareKnown(failures, ["h1", "gone"]);
  assert.deepEqual(fresh.map((failure) => failure.contractId), ["r2"]);
  assert.deepEqual(cleared, ["gone"]);
});

test("the board holds the adopted floors, and the known list names real contracts once", () => {
  assert.deepEqual(board.autoFloors, { routine: 0.85, standard: 0.7, hazardous: 0.4 });
  assert.deepEqual(Object.keys(board.autoFloors), Object.keys(board.tiers), "a floor for every tier");
  const contracts = boardContracts();
  assert.ok(contracts.length > board.contracts.length, "the drop-ins in content/additions/job-board/ are checked too (Codex on #507)");
  const ids = new Set(contracts.map((contract) => contract.id));
  const known = JSON.parse(readFileSync(KNOWN_FILE, "utf8")).contracts;
  for (const id of known) assert.ok(ids.has(id), `${id}: a contract on the board`);
  assert.equal(new Set(known).size, known.length, "no contract twice");
});
