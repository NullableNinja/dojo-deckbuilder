// The Auto mode floor's rules (docs/decisions/daily/auto-mode-floors.md), on made-up results: which styles play each
// cell, the rates and their floors (per style, and per table where a cell has an eachTable floor), and the ratchet (a
// new failure fails, a listed key that passes must come off). The real-engine run is
// tests/today/auto-mode-floor.test.mjs.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { cellRates, cellStyles, compareKnown, floorFailures, floorJobs, FLOORS_FILE, KNOWN_FILE } from "../../scripts/today/auto-mode-floor.mjs";

const STYLES = ["calm", "bold", "wary"];
const results = (cellId, style, wins, of, table) => Array.from({ length: of }, (_, index) => ({ cellId, style, index, won: index < wins, ...(table ? { table } : {}) }));

test("a cell with a style floor is played by every style, the default first; one without, by the default only", () => {
  assert.deepEqual(cellStyles({ floors: { default: 0.5, style: 0.4 } }, STYLES, "bold"), ["bold", "calm", "wary"]);
  assert.deepEqual(cellStyles({ floors: { default: 0.5 } }, STYLES, "bold"), ["bold"]);
  const jobs = floorJobs([{ id: "a", bouts: 3, floors: { default: 0.5, style: 0.4 } }, { id: "b", bouts: 2, floors: { default: 0.5 } }], STYLES, "calm");
  assert.equal(jobs.length, 3 * 3 + 2);
  assert.deepEqual(jobs.filter((job) => job.cellId === "b").map((job) => [job.style, job.index]), [["calm", 0], ["calm", 1]]);
});

test("each style is held to its floor, each table to eachTable, and only rates under a floor fail", () => {
  const cells = [{ id: "duel", floors: { default: 0.5, style: 0.4 } }, { id: "week", floors: { default: 0.5, eachTable: 0.45 } }];
  const rates = cellRates([
    ...results("duel", "calm", 6, 10), ...results("duel", "bold", 3, 10),
    ...results("week", "calm", 3, 5, "a"), ...results("week", "calm", 2, 5, "b"),
  ], cells, "calm");
  assert.deepEqual(rates.map((rate) => [rate.key, rate.win, rate.floor]), [
    ["duel:calm", 0.6, 0.5], ["duel:bold", 0.3, 0.4], ["week:calm", 0.5, 0.5], ["week:calm@a", 0.6, 0.45], ["week:calm@b", 0.4, 0.45],
  ]);
  assert.deepEqual(floorFailures(rates).map((rate) => rate.key), ["duel:bold", "week:calm@b"]);
  const { fresh, cleared } = compareKnown(floorFailures(rates), ["week:calm@b", "gone"]);
  assert.deepEqual(fresh.map((rate) => rate.key), ["duel:bold"]);
  assert.deepEqual(cleared, ["gone"]);
});

test("the floor data names real styles' floors, and the known list holds real keys once", () => {
  const { cells } = JSON.parse(readFileSync(FLOORS_FILE, "utf8"));
  const styles = JSON.parse(readFileSync("content/auto-styles.json", "utf8"));
  assert.ok(styles.styles.some((style) => style.id === styles.default), "the default style exists");
  assert.equal(new Set(cells.map((cell) => cell.id)).size, cells.length, "no cell twice");
  for (const cell of cells) {
    assert.ok(cell.bouts >= 40, `${cell.id}: enough bouts`);
    for (const floor of Object.values(cell.floors)) assert.ok(floor > 0 && floor < 1, `${cell.id}: a floor is a share`);
  }
  const known = JSON.parse(readFileSync(KNOWN_FILE, "utf8")).failures;
  const cellIds = new Set(cells.map((cell) => cell.id));
  for (const key of known) assert.ok(cellIds.has(key.split(":")[0]), `${key}: a cell in the floor data`);
  assert.equal(new Set(known).size, known.length, "no key twice");
});
