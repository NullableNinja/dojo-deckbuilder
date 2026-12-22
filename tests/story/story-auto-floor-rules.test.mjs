// The Story Auto floor's rules (docs/decisions/story-auto-floor.md), on made-up bouts: a kind's chapter average against
// its floor, any single bout under the per-bout floor named by opponent, an act's stricter floors, and the ratchet
// (a new failure fails, a known cell that passes must come off the list). The real-engine run is the slow
// tests/story/story-auto-floor.test.mjs.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { cellKey, compareKnown, floorFailures, floorsFor, KNOWN_FILE } from "../../scripts/story/auto-floor.mjs";
import { describeCell } from "../../scripts/story/check-auto-floor.mjs";
import { storyEnv } from "../../scripts/measure/story-credit-measure.mjs";

const FLOORS = { fight: { mean: 0.85, min: 0.75 }, boss: { mean: 0.75 } };
const bout = (opponentId, win, kind = "fight", chapterId = "ch-1") => ({ chapterId, kind, opponentId, win });

test("a kind under its chapter average fails as 'all', naming its weakest opponents; one bout under 75% fails by opponent", () => {
  const bouts = [bout("A", 1), bout("A", 0.875), bout("B", 0.625), bout("B", 0.75), bout("X", 0.875, "boss")];
  const failures = floorFailures(bouts, () => FLOORS);
  assert.deepEqual(failures.map(cellKey), ["ch-1 fight all mean", "ch-1 fight B min"]);
  const [mean, min] = failures;
  assert.equal(min.under, 1);
  assert.equal(min.of, 2);
  assert.equal(mean.value, 0.8125);
  assert.equal(mean.weakest[0].opponentId, "B");
  assert.match(describeCell(mean), /ch-1 fight all mean: average 81% < 85% \(weakest: B 69% ×2, A 94% ×2\)/);
  assert.match(describeCell(min), /ch-1 fight B min: 1 of 2 bouts under 75% \(lowest 63%\)/);
  assert.deepEqual(floorFailures([bout("A", 0.9), bout("A", 0.8)], () => FLOORS), [], "an average at its floor, and no bout under 75%, passes");
  assert.deepEqual(floorFailures([bout("Q", 0.1, "training")], () => FLOORS), [], "a kind with no floor is not checked");
});

test("an act's floors lay over the package's, kind by kind", () => {
  const rules = { autoFloors: { fight: { mean: 0.85, min: 0.75 }, carbon: { mean: 0.8 }, byAct: { III: { fight: { min: 0.85 }, boss: { mean: 0.85 } } } } };
  assert.deepEqual(floorsFor(rules, "I"), { fight: { mean: 0.85, min: 0.75 }, carbon: { mean: 0.8 } });
  assert.deepEqual(floorsFor(rules, "III"), { fight: { mean: 0.85, min: 0.85 }, carbon: { mean: 0.8 }, boss: { mean: 0.85 } });
  assert.deepEqual(floorsFor({}, "I"), {}, "a package with no floors checks nothing");
});

test("the ratchet: a failure not on the list is new, and a listed cell that passes must come off it", () => {
  const failures = floorFailures([bout("B", 0.5), bout("C", 0.5)], () => FLOORS);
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
