// Dice as build pieces (framework §3.3, SM2-051, SM2-228, SM2-229): a Third die lands with every pair but bars the
// pocket, a Loaded die lets the player pick its face once and is then a plain die, the policy picks the pair to throw,
// and story:check fails a die that beats another on every measure. The engine reads these as data, never by die id.
import test from "node:test";
import assert from "node:assert/strict";
import { demoEnv, testEnv, testRaw } from "../helpers/story-fixtures.mjs";
import { createChapterRun, legalActions, step } from "../../engine/story/chapter-run.mjs";
import { autoAction, dominatedDice, pairScore } from "../../engine/story/sim.mjs";

const raw = testRaw();
raw.dice = [
  { id: "third", name: "Third die", faces: [1, 2, 3, 4, 5, 6], companion: true, noPocket: true },
  { id: "loaded", name: "Loaded die", faces: [1, 2, 3, 4, 5, 6], choose: [1, 6], becomes: "d6" },
  { id: "slow", name: "Slow die", faces: [1, 1, 2, 2, 3, 3] },
];
const ENV = testEnv(raw);
const run = (dice, seed = 3) => createChapterRun(ENV, { arcId: "arc-test", chapterId: "c1", seed, carry: { dice } });

test("the demo package has five kinds of build die, each reachable from a perk", () => {
  const env = demoEnv();
  assert.ok(env.pkg.dice.size >= 5);
  const given = new Set([...env.pkg.perks.values(), ...env.pkg.deskItems.values()].flatMap((entry) => (entry.effects ?? []).filter((effect) => effect.kind === "dice.add").map((effect) => effect.die)));
  for (const id of env.pkg.dice.keys()) assert.ok(given.has(id), `${id} is offered by a perk or a Desk Item`);
});

test("a Third die is never picked; it lands with the pair, so three dice show, and nothing can be pocketed", () => {
  const state = run(["third"]);
  assert.deepEqual(state.tray, ["d6", "d6", "third"]);
  const rolls = legalActions(ENV, state).filter((action) => action.type === "roll");
  assert.deepEqual(rolls.map((action) => action.pair), [[0, 1]]);
  const thrown = step(ENV, state, rolls[0]).state;
  if (thrown.thrown) {
    assert.equal(thrown.thrown.results.length, 3);
    const keeps = legalActions(ENV, thrown).filter((action) => action.type === "keep");
    assert.ok(keeps.some((action) => action.index === 2), "the Third die can be kept");
    assert.ok(!keeps.some((action) => action.pocket), "no pocket while it is in the throw");
    const rerolled = step(ENV, thrown, { type: "reroll" }).state;
    assert.equal(rerolled.thrown.results.length, 3);
  }
  // Without it, the same tray can pocket.
  const plain = step(ENV, run([]), { type: "roll", pair: [0, 1] }).state;
  if (plain.thrown) assert.ok(legalActions(ENV, plain).some((action) => action.pocket));
});

test("a Loaded die shows every face to pick, moves by the face picked, and is a plain die after one throw", () => {
  const state = run(["loaded"]);
  const pair = legalActions(ENV, state).find((action) => action.type === "roll" && action.pair.includes(2));
  const thrown = step(ENV, state, pair).state;
  assert.deepEqual(thrown.tray, ["d6", "d6", "d6"], "spent by its throw");
  const index = thrown.thrown.results.findIndex((result) => result.die === "loaded");
  assert.deepEqual(thrown.thrown.results[index].choose, [1, 6]);
  const faces = legalActions(ENV, thrown).filter((action) => action.type === "keep" && action.index === index && !action.pocket && !action.nudge).map((action) => action.steps);
  assert.deepEqual(faces, [1, 2, 3, 4, 5, 6]);
  const kept = step(ENV, thrown, { type: "keep", index, steps: 4 });
  assert.ok(kept.log.some((entry) => entry.kind === "moveStart" && entry.steps === 4));
});

test("the auto policy throws the pair it expects to land best, and the same state always picks the same pair", () => {
  const state = run(["slow"]);
  const pairs = legalActions(ENV, state).filter((action) => action.type === "roll");
  assert.equal(pairs.length, 2, "d6+d6 or d6+slow");
  const chosen = autoAction(ENV, state);
  const best = Math.max(...pairs.map((action) => pairScore(ENV, state, action.pair)));
  assert.equal(pairScore(ENV, state, chosen.pair), best);
  assert.deepEqual(autoAction(ENV, state), chosen);
});

test("a die that beats another on win rate, XP and goal rate by more than the margins is reported; a trade-off is not", () => {
  const measures = {
    plain: { winRate: 0.8, xpMean: 60, objectiveRate: 0.2 },
    better: { winRate: 0.9, xpMean: 70, objectiveRate: 0.3 },
    tradeOff: { winRate: 0.95, xpMean: 50, objectiveRate: 0.4 },
    close: { winRate: 0.81, xpMean: 61, objectiveRate: 0.21 },
  };
  assert.deepEqual(dominatedDice(measures).map(({ better, worse }) => `${better}>${worse}`).sort(), ["better>close", "better>plain"]);
});
