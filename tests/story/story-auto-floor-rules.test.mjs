// The Story Auto floor's rules (docs/decisions/story-auto-floor.md), on made-up bouts: a kind's chapter average against
// its floor by a 95% interval clustered by run and odds seed (#526's rule; docs/qa/seed-clustering-2026-12-23.md), any
// single bout under the per-bout floor named by opponent, an act's stricter floors, and the ratchet (a new failure
// fails, a known cell that passes must come off the list), and the confirmation that replays a cell under its floor on
// the 40 CONFIRM_SEEDS before it fails (SAF-8). The real-engine run is the slow
// tests/story/story-auto-floor.test.mjs.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { cellKey, compareKnown, CONFIRM_SEEDS, confirmedFailures, confirmJobs, floorFailures, floorsFor, KNOWN_FILE, measureRun, nearFloor } from "../../scripts/story/auto-floor.mjs";
import { ODDS_SEEDS } from "../../engine/story/odds.mjs";
import { confirmationLine, confirmFloor, describeCell } from "../../scripts/story/check-auto-floor.mjs";
import { storyEnv } from "../../scripts/measure/story-credit-measure.mjs";

const FLOORS = { fight: { mean: 0.85, min: 0.75 }, boss: { mean: 0.75 } };
/** A bout of run `runSeed` that loses on the odds seeds at `lost` (indexes into the 8 ODDS_SEEDS) and wins the rest. */
function bout(opponentId, lost, { kind = "fight", chapterId = "ch-1", runSeed = 1, seeds = 8 } = {}) {
  const perSeed = Array.from({ length: seeds }, (_, at) => (lost.includes(at) ? 0 : 1));
  return { chapterId, kind, opponentId, runSeed, perSeed, win: perSeed.reduce((sum, won) => sum + won, 0) / seeds };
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

// The lead's case (Dec 23): ch-026-1's fight against CORE-033 wins 96.5% over 600 seeds, but the 8 odds seeds held 3
// close losses, so it read 63% and failed a floor it clears.
test("confirmation: a bout under its floor on 8 seeds that clears it on the 40 confirmation seeds passes", () => {
  const unlucky = [bout("A", [1, 4, 6]), bout("A", [], { runSeed: 2 })];
  const failures = floorFailures(unlucky, () => FLOORS);
  assert.deepEqual(failures.map(cellKey), ["ch-1 fight A min"], "under on the 8 odds seeds");
  const replayed = [bout("A", [7], { seeds: 40 }), bout("A", [], { runSeed: 2, seeds: 40 })];
  const { failures: still, passed } = confirmedFailures(failures, replayed, () => FLOORS);
  assert.deepEqual(still, [], "it does not fail");
  assert.deepEqual(passed.map(cellKey), ["ch-1 fight A min"]);
  assert.equal(describeCell(passed[0]), `ch-1 fight A min: 1 of 2 bouts under 75% (lowest 63%; 1 of them lose on odds seed ${ODDS_SEEDS[1]}, the one bouts lose on most); on 40 confirmation seeds: 0 of 2 bouts under 75% (lowest 98%)`);
});

test("confirmation: a cell truly under its floor still fails, with both numbers", () => {
  const bouts = [...spread("B", 3, 8), ...spread("A", 1, 8)];
  const failures = floorFailures(bouts, () => FLOORS);
  assert.deepEqual(failures.map(cellKey), ["ch-1 fight all mean", "ch-1 fight B min"]);
  const losing = (opponentId, count) => Array.from({ length: count }, (_, at) => bout(opponentId, Array.from({ length: 15 }, (_, step) => (at * 5 + step) % 40), { runSeed: at + 1, seeds: 40 }));
  const { failures: still, passed } = confirmedFailures(failures, [...losing("B", 8), ...spread("A", 4, 8, { seeds: 40 })], () => FLOORS);
  assert.deepEqual(still.map(cellKey), ["ch-1 fight all mean", "ch-1 fight B min"], "under on the 40 confirmation seeds too");
  assert.deepEqual(passed, []);
  assert.match(describeCell(still[0]), /^ch-1 fight all mean: average 75% ±\d+% < 85% \(weakest: .*\); on 40 confirmation seeds: average 76% ±\d+%$/);
  assert.match(describeCell(still[1]), /^ch-1 fight B min: 8 of 8 bouts under 75% \(lowest 63%.*\); on 40 confirmation seeds: 8 of 8 bouts under 75% \(lowest 63%\)$/);
});

test("confirmation: a cell whose confirmation measured no bouts still fails, and says so", () => {
  const failures = floorFailures([bout("A", [1, 4, 6])], () => FLOORS);
  const { failures: still, passed } = confirmedFailures(failures, [bout("Z", [], { seeds: 40 })], () => FLOORS);
  assert.deepEqual(still.map(cellKey), ["ch-1 fight A min"], "nothing measured is never a pass");
  assert.deepEqual(passed, []);
  assert.equal(still[0].confirmed, null);
  assert.match(describeCell(still[0]), /; confirmation measured no bouts \(on 40 confirmation seeds\), so it still fails$/);
  const mean = floorFailures(spread("B", 3, 8), () => FLOORS).filter((cell) => cell.rule === "mean");
  assert.deepEqual(confirmedFailures(mean, [], () => FLOORS).failures.map(cellKey), ["ch-1 fight all mean"], "a mean cell too");
});

test("confirmation replays only the chapters and cells under their floor, on 40 fixed seeds, and reports its cost", async () => {
  assert.equal(CONFIRM_SEEDS.length, 40);
  assert.equal(new Set(CONFIRM_SEEDS).size, 40, "40 different seeds");
  assert.ok(CONFIRM_SEEDS.every((seed) => !ODDS_SEEDS.includes(seed)), "none of them an odds seed");
  const jobs = [1, 2].flatMap((seed) => ["ch-1", "ch-2"].map((chapterId) => ({ arcId: "arc", chapterId, seed })));
  const failures = floorFailures([bout("A", [1, 4, 6])], () => FLOORS);
  assert.deepEqual(confirmJobs(failures, jobs), [1, 2].map((seed) => ({ arcId: "arc", chapterId: "ch-1", seed, oddsSeeds: CONFIRM_SEEDS, cells: [{ kind: "fight", opponentId: "A" }] })));
  const played = [];
  const play = async (batch) => { played.push(...batch); return batch.map((job) => ({ chapterId: job.chapterId, seed: job.seed, bouts: [bout("A", [], { runSeed: job.seed, seeds: job.oddsSeeds.length })] })); };
  const confirmation = await confirmFloor({ failures, jobs, floorsOf: () => FLOORS, play });
  assert.equal(played.length, 2, "ch-1's two runs, not ch-2's");
  assert.deepEqual([confirmation.failures.length, confirmation.passed.length, confirmation.runs, confirmation.bouts], [0, 1, 2, 2]);
  assert.ok(Number.isFinite(confirmation.minutes) && confirmation.minutes >= 0, "the extra time is measured");
  assert.match(confirmationLine(confirmation), /^Confirmation: 1 cells under their floor on 8 odds seeds, replayed on 40 \(2 runs, 2 bouts, \d+\.\d min extra\): 0 still under, 1 cleared\.$/);
  const none = await confirmFloor({ failures: [], jobs, floorsOf: () => FLOORS, play: () => assert.fail("nothing to replay") });
  assert.match(confirmationLine(none), /^Confirmation: no cell under its floor on the 8 odds seeds, nothing to replay \(\d+\.\d min\)\.$/);
});

test("a confirmation run measures only its cells' bouts, on its own seeds, along the same run", () => {
  const env = storyEnv();
  const [arcId] = [...env.pkg.arcs.keys()];
  const chapterId = env.pkg.arcs.get(arcId).chapters[0];
  const seedsSeen = new Set();
  const playBout = (setup) => { seedsSeen.add(setup.seed); return { won: true, hpAfter: setup.seats?.[0]?.hp ?? 10, opponentHpAfter: 0 }; };
  const full = measureRun(env, { arcId, chapterId, seed: 3 }, playBout);
  const [first] = full.bouts;
  assert.ok(first, "the chapter meets bouts");
  seedsSeen.clear();
  const confirm = measureRun(env, { arcId, chapterId, seed: 3, oddsSeeds: CONFIRM_SEEDS, cells: [{ kind: first.kind, opponentId: first.opponentId }] }, playBout);
  assert.ok(confirm.bouts.length >= 1 && confirm.bouts.every((entry) => entry.kind === first.kind && entry.opponentId === first.opponentId && entry.perSeed.length === 40));
  assert.deepEqual(confirm.bouts.map((entry) => entry.level), full.bouts.filter((entry) => entry.kind === first.kind && entry.opponentId === first.opponentId).map((entry) => entry.level), "the run goes the same way");
  assert.ok(CONFIRM_SEEDS.every((seed) => seedsSeen.has(seed)) && !ODDS_SEEDS.some((seed) => seedsSeen.has(seed)), "played from the confirmation seeds");
});
