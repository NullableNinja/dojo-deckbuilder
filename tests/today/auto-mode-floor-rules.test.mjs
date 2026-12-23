// The Auto mode floor's rules (docs/decisions/daily/auto-mode-floors.md), on made-up results: which styles play each
// cell, the rates and their floors (per style, and per table where a cell has an eachTable floor), and the ratchet (a
// new failure fails, a listed key that passes must come off). The real-engine run is
// tests/today/auto-mode-floor.test.mjs.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { cellRates, cellStyles, compareKnown, floorFailures, floorJobs, FLOORS_FILE, KNOWN_FILE, nearFloor } from "../../scripts/today/auto-mode-floor.mjs";

const STYLES = ["calm", "bold", "wary"];
const results = (cellId, style, wins, of, table) => Array.from({ length: of }, (_, index) => ({ cellId, style, index, won: index < wins, ...(table ? { table } : {}) }));

test("the gate plays the default style only; the style report plays every style where a cell has a style floor", () => {
  const styled = { floors: { default: 0.5, style: 0.4 } };
  assert.deepEqual(cellStyles(styled, STYLES, "bold"), ["bold"], "a pull request's gate");
  assert.deepEqual(cellStyles(styled, STYLES, "bold", true), ["bold", "calm", "wary"]);
  assert.deepEqual(cellStyles({ floors: { default: 0.5 } }, STYLES, "bold", true), ["bold"]);
  const cells = [{ id: "a", bouts: 3, soakBouts: 5, floors: { default: 0.5, style: 0.4 } }, { id: "b", bouts: 2, soakBouts: 4, floors: { default: 0.5 } }];
  assert.equal(floorJobs(cells, STYLES, "calm").length, 3 + 2);
  assert.equal(floorJobs(cells, STYLES, "calm", { withStyles: true }).length, 3 * 3 + 2);
  assert.equal(floorJobs(cells, STYLES, "calm", { withStyles: true, soak: true }).length, 5 * 3 + 4, "the nightly soak's size");
  assert.deepEqual(floorJobs(cells, STYLES, "calm").filter((job) => job.cellId === "b").map((job) => [job.style, job.index]), [["calm", 0], ["calm", 1]]);
});

test("each style is held to its floor and each table to eachTable; only a rate whose whole 95% interval is under fails", () => {
  const cells = [{ id: "duel", floors: { default: 0.5, style: 0.4 } }, { id: "week", floors: { default: 0.5, eachTable: 0.45 } }];
  const rates = cellRates([
    ...results("duel", "calm", 60, 100), ...results("duel", "bold", 20, 100),
    ...results("week", "calm", 30, 50, "a"), ...results("week", "calm", 20, 50, "b"),
  ], cells, "calm");
  assert.deepEqual(rates.map((rate) => [rate.key, rate.win, rate.floor]), [
    ["duel:calm", 0.6, 0.5], ["duel:bold", 0.2, 0.4], ["week:calm", 0.5, 0.5], ["week:calm@a", 0.6, 0.45], ["week:calm@b", 0.4, 0.45],
  ]);
  const bold = rates.find((rate) => rate.key === "duel:bold");
  assert.ok(Math.abs(bold.high - (0.2 + 2 * Math.sqrt(0.16 / 99))) < 1e-9, "the interval is two standard errors of the bouts");
  assert.deepEqual(floorFailures(rates).map((rate) => rate.key), ["duel:bold"], "20% of 100 is clearly under 40%");
  assert.deepEqual(nearFloor(rates).map((rate) => rate.key), ["week:calm@b"], "40% of 50 might still be 45%: reported, not failed");
  assert.deepEqual(floorFailures([{ key: "none", floor: 0.5, bouts: 0, win: 0, high: 1 }]).map((rate) => rate.key), ["none"], "nothing played fails");
  const { fresh, cleared } = compareKnown(floorFailures(rates), ["duel:bold", "gone"]);
  assert.deepEqual(fresh, []);
  assert.deepEqual(cleared, ["gone"]);
});

test("the floor data names real styles' floors, and the known list holds real keys once", () => {
  const { cells } = JSON.parse(readFileSync(FLOORS_FILE, "utf8"));
  const styles = JSON.parse(readFileSync("content/auto-styles.json", "utf8"));
  assert.ok(styles.styles.some((style) => style.id === styles.default), "the default style exists");
  assert.equal(new Set(cells.map((cell) => cell.id)).size, cells.length, "no cell twice");
  for (const cell of cells) {
    assert.ok(cell.bouts >= 100 && cell.soakBouts >= cell.bouts, `${cell.id}: enough bouts, and the soak plays at least as many`);
    for (const floor of Object.values(cell.floors)) assert.ok(floor > 0 && floor < 1, `${cell.id}: a floor is a share`);
  }
  const { runs } = JSON.parse(readFileSync(FLOORS_FILE, "utf8"));
  assert.deepEqual(runs.ladder.band, [0.52, 0.64], "the Corporate Ladder's pass band lives here (ladder-measure reads it)");
  assert.ok(runs["temp-contract"].floor > 0 && runs["temp-contract"].floor < 1, "Temp contracts have an Auto floor");
  const known = JSON.parse(readFileSync(KNOWN_FILE, "utf8")).failures;
  const cellIds = new Set(cells.map((cell) => cell.id));
  for (const key of known) assert.ok(cellIds.has(key.split(":")[0]), `${key}: a cell in the floor data`);
  assert.equal(new Set(known).size, known.length, "no key twice");
});
