// The Story Auto floor's rules (docs/decisions/story-auto-floor.md), on made-up bouts: a kind's chapter average against
// its floor by a 95% interval clustered by run and odds seed (#526's rule; docs/qa/seed-clustering-2026-12-23.md), any
// single bout under the per-bout floor named by opponent, an act's stricter floors, and the ratchet (a new failure
// fails, a known cell that passes must come off the list). The real-engine run is the slow
// tests/story/story-auto-floor.test.mjs.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { cellKey, compareKnown, floorFailures, floorsFor, KNOWN_FILE, nearFloor } from "../../scripts/story/auto-floor.mjs";
import { describeCell } from "../../scripts/story/check-auto-floor.mjs";
import { storyEnv } from "../../scripts/measure/story-credit-measure.mjs";

const FLOORS = { fight: { mean: 0.85, min: 0.75 }, boss: { mean: 0.75 } };
/** A bout of run `runSeed` that loses on the odds seeds at `lost` (indexes into the 8 ODDS_SEEDS) and wins the rest. */
function bout(opponentId, lost, { kind = "fight", chapterId = "ch-1", runSeed = 1 } = {}) {
  const perSeed = Array.from({ length: 8 }, (_, at) => (lost.includes(at) ? 0 : 1));
  return { chapterId, kind, opponentId, runSeed, perSeed, win: perSeed.reduce((sum, won) => sum + won, 0) / 8 };
}
/** `count` bouts over runs 1..count, each losing on `losses` seeds that turn with the bout, so no seed or run stands out. */
const spread = (opponentId, losses, count, options = {}) => Array.from({ length: count }, (_, at) => bout(opponentId, Array.from({ length: losses }, (_, step) => (at + step) % 8), { ...options, runSeed: at + 1 }));

test("a kind wholly under its chapter floor fails as 'all', naming its weakest opponents; one bout under 75% fails by opponent", () => {
  const bouts = [...spread("A", 1, 8), ...spread("B", 3, 8), bout("X", [0], { kind: "boss" })];
  const failures = floorFailures(bouts, () => FLOORS);
  assert.deepEqual(failures.map(cellKey), ["ch-1 fight all mean", "ch-1 fight B min"]);
  const mean = failures.find((cell) => cell.rule === "mean");
  const min = failures.find((cell) => cell.rule === "min");
  assert.deepEqual([min.under, min.of], [8, 8]);
  assert.equal(mean.value, 0.75);
  assert.ok(mean.value + mean.halfWidth < 0.85, "the whole interval is under the floor");
  assert.equal(mean.weakest[0].opponentId, "B");
  assert.match(describeCell(mean), /ch-1 fight all mean: average 75% ±\d+% < 85% \(weakest: B 63% ×8, A 88% ×8\)/);
  assert.match(describeCell(min), /ch-1 fight B min: 8 of 8 bouts under 75% \(lowest 63%; \d of them lose on odds seed \d+, the one bouts lose on most\)/);
  assert.deepEqual(floorFailures(spread("A", 1, 8), () => FLOORS), [], "an average at its floor, and no bout under 75%, passes");
  assert.deepEqual(floorFailures([bout("Q", [0, 1, 2, 3, 4, 5, 6])].map((entry) => ({ ...entry, kind: "training" })), () => FLOORS), [], "a kind with no floor is not checked");
});

test("an average under the floor whose clustered interval still reaches it is a near-floor notice, never a failure", () => {
  // Every bout loses on the same odds seed, and some runs on a second: the seeds can't tell 83% from the floor.
  const bouts = [...[1, 2, 3, 4].map((runSeed) => bout("A", [1], { runSeed })), ...[5, 6].map((runSeed) => bout("A", [1, 2], { runSeed }))];
  assert.ok(bouts.reduce((sum, entry) => sum + entry.win, 0) / bouts.length < 0.85);
  assert.deepEqual(floorFailures(bouts, () => ({ fight: { mean: 0.85 } })), []);
  const [near] = nearFloor(bouts, () => ({ fight: { mean: 0.85 } }));
  assert.equal(cellKey(near), "ch-1 fight all mean");
  assert.ok(near.value + near.halfWidth >= 0.85);
  assert.match(describeCell(near), /average 83% ±\d+% < 85%$/);
  assert.deepEqual(nearFloor(spread("A", 3, 8), () => FLOORS), [], "a kind wholly under its floor fails instead");
});

test("a min failure says how many of its bouts lose on the odds seed bouts lose on most", () => {
  const bouts = [bout("A", [1, 2, 3]), bout("A", [4, 5, 6]), bout("B", [1]), bout("C", [1])];
  const [min] = floorFailures(bouts, () => ({ fight: { min: 0.75 } }));
  assert.deepEqual([min.under, min.onMostLostSeed, min.mostLostSeed], [2, 1, 2003], "odds seed 2003 is the one most lost here");
});

test("an act's floors lay over the package's, kind by kind", () => {
  const rules = { autoFloors: { fight: { mean: 0.85, min: 0.75 }, carbon: { mean: 0.8 }, byAct: { III: { fight: { min: 0.85 }, boss: { mean: 0.85 } } } } };
  assert.deepEqual(floorsFor(rules, "I"), { fight: { mean: 0.85, min: 0.75 }, carbon: { mean: 0.8 } });
  assert.deepEqual(floorsFor(rules, "III"), { fight: { mean: 0.85, min: 0.85 }, carbon: { mean: 0.8 }, boss: { mean: 0.85 } });
  assert.deepEqual(floorsFor({}, "I"), {}, "a package with no floors checks nothing");
});

test("the ratchet: a failure not on the list is new, and a listed cell that passes must come off it", () => {
  const failures = floorFailures([...spread("B", 4, 4), ...spread("C", 4, 4)], () => FLOORS);
  const { fresh, cleared } = compareKnown(failures, ["ch-1 fight B min", "ch-1 fight all mean", "ch-2 boss all mean"]);
  assert.deepEqual(fresh.map(cellKey), ["ch-1 fight C min"]);
  assert.deepEqual(cleared, ["ch-2 boss all mean"]);
});

test("the live package holds the adopted floors, and the known list names cells in live chapters only", () => {
  const env = storyEnv();
  assert.deepEqual(floorsFor(env.pkg.rules, "I"), { fight: { mean: 0.85, min: 0.75 }, carbon: { mean: 0.8 }, elite: { mean: 0.7 }, boss: { mean: 0.75 } });
  assert.deepEqual(floorsFor(env.pkg.rules, "III").fight, { mean: 0.85, min: 0.85 }, "Act III's AT3-4: every routine bout at 85% or better");
  const known = JSON.parse(readFileSync(KNOWN_FILE, "utf8")).cells;
  for (const cell of known) {
    assert.ok(env.pkg.chapters.has(cell.chapterId), `${cellKey(cell)}: a chapter in the package`);
    assert.ok(["mean", "min"].includes(cell.rule) && ["fight", "carbon", "elite", "boss"].includes(cell.kind), cellKey(cell));
  }
  assert.equal(new Set(known.map(cellKey)).size, known.length, "no cell twice");
});
