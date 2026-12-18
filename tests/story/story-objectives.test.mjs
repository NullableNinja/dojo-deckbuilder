// The objective vocabulary (rebuild-2026-12 §5.3, S2): deliver, escort, avoid, underRolls and hold as generic
// resolvers, each driven on the hand-made test board with fixed die results, plus the validator's rules for each kind.
// The ring runs t00 (start), t01 (boss gate) ... t23; t09 and t16 are the marked spaces.
import test from "node:test";
import assert from "node:assert/strict";
import { createChapterRun, describe, step } from "../../engine/story/chapter-run.mjs";
import { spaceInfo } from "../../engine/story/spaces.mjs";
import { checkPackage } from "../../engine/story/package-check.mjs";
import { OBJECTIVE_KINDS } from "../../engine/story/objectives.mjs";
import { demoRaw, testEnv, testRaw } from "../helpers/story-fixtures.mjs";
import { loadRefs } from "../../scripts/lib/story-package-fs.mjs";

const REWARD = [{ kind: "xp", amount: 5 }];

/** The test package with chapter c1's objective replaced. */
function envWith(objective) {
  const raw = testRaw();
  raw.chapters[0].chapter.objective = { label: "Test goal", reward: REWARD, ...objective };
  return testEnv(raw);
}
const fresh = (env) => createChapterRun(env, { arcId: "arc-test", chapterId: "c1", seed: 11 });
/** Stands the peg on `from` with nothing waiting, then moves exactly `steps` on a fixed die. */
function move(env, state, from, steps) {
  const ready = { ...state, peg: from, queue: [], thrown: { pair: [0, 1], results: [{ die: "d6", steps }, { die: "d6", steps }] } };
  return step(env, ready, { type: "keep", index: 0 });
}
const loseBout = (env, state) => step(env, state, { type: "boutResult", won: false, hpAfter: 1 }).state;
const lastLap = (state) => ({ ...state, lapsDone: 2 }); // the gate is open on the last of three laps

test("the vocabulary is the rebuild's eight kinds, and none is a chapter or fighter", () => {
  assert.deepEqual([...OBJECTIVE_KINDS].sort(), ["avoid", "collect", "deliver", "escort", "exact", "hold", "key", "underRolls"]);
});

test("deliver: pick up at one space, a lost bout knocks it loose, passing the dropoff with it files the goal", () => {
  const env = envWith({ kind: "deliver", pickup: "t07", dropoff: "t10" });
  let { state, log } = move(env, fresh(env), "t06", 1);
  assert.equal(state.objective.carrying, true);
  assert.ok(log.some((entry) => entry.kind === "objectivePickup" && entry.at === "t07"));
  assert.equal(describe(env, state).objective.status, "carrying");
  assert.equal(spaceInfo(env, state, "t10").objective, "dropoff");
  state = move(env, state, "t03", 1).state; // a fight on t04
  assert.equal(state.queue[0].kind, "bout");
  state = loseBout(env, state);
  assert.equal(state.status, "active", "a Spare Uniform keeps the run going");
  assert.equal(state.objective.carrying, false, "the bout knocked it loose");
  assert.equal(spaceInfo(env, state, "t07").objective, "pickup");
  state = move(env, state, "t06", 1).state;
  const xpBefore = state.xp;
  ({ state, log } = move(env, state, "t09", 2)); // passes t10
  assert.equal(state.objective.done, true);
  assert.ok(log.some((entry) => entry.kind === "objectiveDone"));
  assert.ok(state.xp >= xpBefore + 5, "the reward applies once");
  assert.equal(describe(env, state).objective.status, "done");
});

test("escort: landing on or passing a marked space loses the Witness; a lost bout does not", () => {
  const env = envWith({ kind: "escort", pickup: "t07", dropoff: "t12" });
  let state = move(env, fresh(env), "t06", 1).state;
  assert.equal(spaceInfo(env, state, "t09").objective, "avoid");
  state = move(env, state, "t08", 2).state; // passes the marked t09
  assert.equal(state.objective.carrying, false);
  state = move(env, state, "t06", 1).state;
  state = move(env, state, "t03", 1).state;
  state = loseBout(env, state);
  assert.equal(state.objective.carrying, true, "an escort is not knocked loose by a bout");
  state = move(env, state, "t10", 2).state; // lands on t12, clear of the marks
  assert.equal(state.objective.done, true);
});

test("avoid: a lap that lands on a marked space does not count; the next clean lap files the goal", () => {
  const env = envWith({ kind: "avoid" });
  let state = move(env, fresh(env), "t08", 1).state;
  assert.equal(state.objective.hits, 1);
  assert.equal(describe(env, state).objective.status, "not this lap: try the next");
  state = move(env, state, "t23", 1).state; // into the Front Desk: the lap ends
  assert.equal(state.objective.done, false);
  assert.equal(state.objective.hits, 0, "a new lap starts clean");
  state = move(env, state, "t23", 1).state;
  assert.equal(state.objective.done, true);
});

test("avoid with allowed: one marked landing a lap is still clean", () => {
  const env = envWith({ kind: "avoid", allowed: 1 });
  let state = move(env, fresh(env), "t08", 1).state;
  state = move(env, state, "t23", 1).state;
  assert.equal(state.objective.done, true);
});

test("underRolls: reaching the open gate within the rolls files the goal; one roll over misses it for good", () => {
  const env = envWith({ kind: "underRolls", count: 3 });
  let state = move(env, lastLap({ ...fresh(env), rolls: 3 }), "t00", 1).state;
  assert.equal(state.objective.done, true);
  assert.equal(state.queue.at(-1).kind, "bout", "the boss bout still follows");
  const late = move(env, lastLap({ ...fresh(env), rolls: 4 }), "t02", 1);
  assert.equal(late.state.objective.failed, true);
  assert.ok(late.log.some((entry) => entry.kind === "objectiveFailed" && entry.reason === "rolls"));
  assert.equal(describe(env, late.state).objective.status, "missed");
  assert.equal(move(env, late.state, "t00", 1).state.objective.done, false, "a missed goal stays missed at the gate");
});

test("hold: falling below the line misses the goal; reaching the gate above it files it", () => {
  const env = envWith({ kind: "hold", line: 10 });
  const held = move(env, lastLap({ ...fresh(env), hp: 12 }), "t00", 1).state;
  assert.equal(held.objective.done, true);
  const fell = move(env, { ...fresh(env), hp: 9 }, "t02", 1);
  assert.equal(fell.state.objective.failed, true);
  assert.equal(describe(env, fresh(env)).objective.status, `HP ${fresh(env).hp}, line 10`);
});

test("collect keeps its behaviour: a marked space counts once, even after the goal is met", () => {
  const env = envWith({ kind: "collect", count: 1 });
  let state = move(env, fresh(env), "t08", 1).state;
  assert.equal(state.objective.done, true);
  state = move(env, state, "t15", 1).state;
  assert.equal(state.objective.progress, 1);
  assert.equal(state.tiles.t16.objectiveTaken, true);
});

test("story:check knows each kind's needs", () => {
  const errorsFor = (objective, laps) => {
    const raw = demoRaw();
    const entry = raw.chapters.find((chapter) => chapter.chapter.id === "parry-1");
    entry.chapter.objective = { label: "Test", ...objective };
    if (laps) entry.chapter.laps = { ...entry.chapter.laps, ...laps };
    return checkPackage(raw, loadRefs(".")).errors.filter((line) => line.includes("parry-1"));
  };
  assert.ok(errorsFor({ kind: "fetch", count: 1 }).some((line) => line.includes("objective.kind")));
  assert.ok(errorsFor({ kind: "deliver", pickup: "t02", dropoff: "nowhere" }).some((line) => line.includes("objective.dropoff")));
  assert.ok(errorsFor({ kind: "deliver", pickup: "t03", dropoff: "t05" }).some((line) => line.includes("objective.pickup")), "a pickup cannot be a marked space");
  assert.ok(errorsFor({ kind: "underRolls" }).some((line) => line.includes("objective.count")));
  assert.ok(errorsFor({ kind: "hold" }).some((line) => line.includes("objective.line")));
  assert.ok(errorsFor({ kind: "hold", line: 8 }, { gateOpens: { objectiveDone: true } }).some((line) => line.includes("laps.gateOpens")));
  assert.deepEqual(errorsFor({ kind: "deliver", pickup: "t02", dropoff: "t05" }), []);
  assert.deepEqual(errorsFor({ kind: "avoid" }), []);
  assert.deepEqual(errorsFor({ kind: "underRolls", count: 16 }), []);
});
