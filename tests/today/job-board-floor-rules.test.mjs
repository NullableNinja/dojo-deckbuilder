// The Job Board floor's rules (docs/decisions/job-board-floor.md), on made-up results: each contract's rate against its
// tier's floor, the bouts every contract gets, and the ratchet (a new failure fails, a listed contract that passes must
// come off). The real-engine run is tests/today/job-board-floor.test.mjs, in the two job-floor CI jobs.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { boardContracts, parseShard } from "../../scripts/today/check-job-floor.mjs";
import { compareKnown, contractRates, FIGHTERS_PER_CONTRACT, FLOOR_DAYS, FLOOR_FIGHTERS, floorFailures, floorJobs, KNOWN_FILE, nearFloor, shardOf } from "../../scripts/today/job-floor.mjs";

const board = JSON.parse(readFileSync("content/job-board.json", "utf8"));

test("every contract is played by four of the floor's fighters (never against itself) on each of 64 days", () => {
  assert.equal(FLOOR_DAYS.length, 64);
  assert.equal(new Set(FLOOR_DAYS).size, 64);
  const jobs = floorJobs([{ id: "a", opponent: FLOOR_FIGHTERS[0] }, { id: "b", opponent: "DDB-CHR-CORE-099" }]);
  for (const id of ["a", "b"]) assert.equal(jobs.filter((job) => job.contractId === id).length, FIGHTERS_PER_CONTRACT * FLOOR_DAYS.length);
  assert.ok(!jobs.some((job) => job.contractId === "a" && job.fighterId === FLOOR_FIGHTERS[0]), "the stand-in takes the opponent's place");
  assert.ok(jobs.some((job) => job.contractId === "a" && job.fighterId === FLOOR_FIGHTERS[FIGHTERS_PER_CONTRACT]));
  assert.ok(!jobs.some((job) => job.contractId === "b" && job.fighterId === FLOOR_FIGHTERS[FIGHTERS_PER_CONTRACT]));
});

/** `days` days of four bouts each, winning `winsOn(day)` of the four. */
const boutsOn = (contractId, days, winsOn) => Array.from({ length: days }, (_, day) => Array.from({ length: 4 }, (_, at) => ({ contractId, day: `d${day}`, won: at < winsOn(day) }))).flat();

test("a contract fails only when its day-clustered 95% interval is wholly under its tier's floor; one that reaches it is near", () => {
  const contracts = [{ id: "steady", tier: "routine" }, { id: "under", tier: "routine" }, { id: "swingy", tier: "routine" }, { id: "x", tier: "unfloored" }];
  const results = [
    ...boutsOn("steady", 16, () => 4),
    ...boutsOn("under", 16, () => 3),
    ...boutsOn("swingy", 16, (day) => (day % 2 ? 4 : 2)),
    ...boutsOn("x", 16, () => 0),
  ];
  const rates = contractRates(results, contracts);
  assert.deepEqual(rates.map((rate) => rate.win), [1, 0.75, 0.75, 0]);
  assert.deepEqual([rates[1].low, rates[1].high], [0.75, 0.75], "the same share every day: no spread");
  assert.ok(rates[2].high > 0.85 && rates[2].low < 0.75, "days that swing widen the interval");
  const floors = { routine: 0.85, hazardous: 0.4 };
  assert.deepEqual(floorFailures(rates, floors).map((failure) => [failure.contractId, failure.floor]), [["under", 0.85]]);
  assert.deepEqual(nearFloor(rates, floors).map((rate) => rate.contractId), ["swingy"]);
  const unplayed = contractRates([], [{ id: "unplayed", tier: "routine" }]);
  assert.deepEqual(floorFailures(unplayed, floors).map((failure) => failure.contractId), ["unplayed"], "a contract with no bouts fails: nothing shows it meets its floor");
});

test("the ratchet names new and cleared contracts, and a shard clears only the listed contracts it played", () => {
  const failures = [{ contractId: "r2" }, { contractId: "h1" }];
  const { fresh, cleared } = compareKnown(failures, ["h1", "gone"]);
  assert.deepEqual(fresh.map((failure) => failure.contractId), ["r2"]);
  assert.deepEqual(cleared, ["gone"]);
  assert.deepEqual(compareKnown([], ["h1", "gone"], ["h1"]).cleared, ["h1"], "a listed contract in another shard is left alone");
});

test("two shards split the board between them, each with every second contract", () => {
  const contracts = boardContracts();
  const [first, second] = [parseShard("1/2"), parseShard("2/2")].map((shard) => shardOf(contracts, shard).map((contract) => contract.id));
  assert.deepEqual([...first, ...second].sort(), contracts.map((contract) => contract.id).sort());
  assert.ok(Math.abs(first.length - second.length) <= 1);
  assert.deepEqual(parseShard(undefined), { index: 1, count: 1 });
  assert.throws(() => parseShard("3/2"));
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
