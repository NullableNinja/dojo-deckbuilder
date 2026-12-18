// The objective vocabulary (rebuild-2026-12 §5.3, S2): deliver, escort, avoid, underRolls and hold as generic
// resolvers, each driven on the hand-made test board with fixed die results, plus the validator's rules for each kind.
// The ring runs t00 (start), t01 (boss gate) ... t23; t09 and t16 are the marked spaces.
import test from "node:test";
import assert from "node:assert/strict";
import { createChapterRun, describe, step } from "../../engine/story/chapter-run.mjs";
import { spaceInfo } from "../../engine/story/spaces.mjs";
import { applyEffects } from "../../engine/story/effects.mjs";
import { checkPackage } from "../../engine/story/package-check.mjs";
import { OBJECTIVE_KINDS } from "../../engine/story/objectives.mjs";
import { logNotes } from "../../app/story/story-view.ts";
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
/** Lands on the fight at t04 and loses it, leaving `hpAfter`; a Spare Uniform keeps the run going. */
function loseFight(env, state, hpAfter = 1) {
  const queued = move(env, state, "t03", 1).state;
  assert.equal(queued.queue[0].kind, "bout");
  return step(env, queued, { type: "boutResult", won: false, hpAfter });
}
const lastLap = (state) => ({ ...state, lapsDone: 2 }); // the gate is open on the last of three laps

test("the vocabulary is the rebuild's eight kinds, and none is a chapter or fighter", () => {
  assert.deepEqual([...OBJECTIVE_KINDS].sort(), ["avoid", "collect", "deliver", "escort", "exact", "hold", "key", "underRolls"]);
});

test("deliver: pick up at one space, pass the dropoff with it, and the reward applies exactly once", () => {
  const env = envWith({ kind: "deliver", pickup: "t07", dropoff: "t10" });
  let { state, log } = move(env, fresh(env), "t06", 1);
  assert.equal(state.objective.carrying, true);
  assert.ok(log.some((entry) => entry.kind === "objectivePickup" && entry.at === "t07"));
  assert.equal(describe(env, state).objective.status, "carrying");
  assert.equal(spaceInfo(env, state, "t10").objective, "dropoff");
  assert.equal(spaceInfo(env, state, "t07").objective, null, "a carried thing's pickup is no longer a goal space");
  const xpBefore = state.xp;
  ({ state, log } = move(env, state, "t09", 2)); // passes t10, lands on t11 (a crossroads: no XP)
  assert.equal(state.objective.done, true);
  assert.deepEqual(logNotes(log).filter((note) => note.startsWith("Board bonus")), ["Board bonus met"]);
  assert.equal(state.xp, xpBefore + 5, "the reward applies once, and only the reward pays XP here");
  assert.equal(describe(env, state).objective.status, "done");
  assert.equal(spaceInfo(env, state, "t10").objective, null, "a met goal leaves no rings on the board");
});

test("deliver: a lost fight while carrying misses the goal for good", () => {
  const env = envWith({ kind: "deliver", pickup: "t07", dropoff: "t10" });
  let state = move(env, fresh(env), "t06", 1).state;
  const { state: after, log } = loseFight(env, state);
  assert.equal(after.status, "active", "a Spare Uniform keeps the run going");
  assert.equal(after.objective.failed, true);
  assert.deepEqual(logNotes(log).filter((note) => note.startsWith("Board bonus")), ["Board bonus missed: a lost fight dropped it"]);
  state = move(env, move(env, after, "t06", 1).state, "t09", 2).state;
  assert.equal(state.objective.done, false, "neither the pickup nor the dropoff counts again");
  assert.equal(describe(env, state).objective.status, "missed");
  assert.equal(spaceInfo(env, state, "t07").objective, null);
});

test("escort: landing on a marked space loses the Witness; passing one does too; a lost fight does not", () => {
  const env = envWith({ kind: "escort", pickup: "t07", dropoff: "t12" });
  const carrying = move(env, fresh(env), "t06", 1).state;
  assert.equal(spaceInfo(env, carrying, "t09").objective, "avoid");
  const landed = move(env, carrying, "t08", 1);
  assert.equal(landed.state.objective.failed, true);
  assert.ok(landed.log.some((entry) => entry.kind === "objectiveFailed" && entry.reason === "hazard"));
  assert.equal(move(env, carrying, "t08", 2).state.objective.failed, true, "passing a marked space loses it too");
  const fought = loseFight(env, carrying).state;
  assert.equal(fought.objective.carrying, true, "an escort is not knocked loose by a bout");
  assert.equal(move(env, fought, "t10", 2).state.objective.done, true, "landing on t12, clear of the marks");
});

test("avoid: a lap that lands on a marked space does not count; the next clean lap files the goal", () => {
  const env = envWith({ kind: "avoid" });
  assert.equal(spaceInfo(env, fresh(env), "t09").objective, "avoid");
  assert.equal(spaceInfo(env, fresh(env), "t10").objective, null);
  let { state, log } = move(env, fresh(env), "t08", 1);
  assert.equal(state.objective.hits, 1);
  assert.ok(logNotes(log).includes("Landed on a keep-clear space"));
  assert.equal(describe(env, state).objective.status, "not this lap: try the next");
  state = move(env, state, "t23", 1).state; // into the Front Desk: the lap ends
  assert.equal(state.objective.done, false);
  assert.equal(state.objective.hits, 0, "a new lap starts clean");
  state = move(env, state, "t23", 1).state;
  assert.equal(state.objective.done, true);
  assert.equal(spaceInfo(env, state, "t09").objective, null, "a met goal drops its keep-clear rings");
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
  assert.deepEqual(logNotes(late.log).filter((note) => note.startsWith("Board bonus")), ["Board bonus missed: too many rolls"]);
  assert.equal(describe(env, late.state).objective.status, "missed");
  assert.equal(move(env, late.state, "t00", 1).state.objective.done, false, "a missed goal stays missed at the gate");
});

test("underRolls: the roll that reaches the gate counts, so a pocket die over the line misses at the gate", () => {
  const env = envWith({ kind: "underRolls", count: 3 });
  const ready = lastLap({ ...fresh(env), rolls: 3, peg: "t00", queue: [], thrown: null, pocket: [{ die: "d6", steps: 1 }] });
  const { state, log } = step(env, ready, { type: "usePocket", index: 0 });
  assert.equal(state.rolls, 4);
  assert.equal(state.peg, "t01");
  assert.equal(state.objective.done, false);
  assert.ok(log.some((entry) => entry.kind === "objectiveFailed" && entry.reason === "rolls"));
});

test("hold: HP exactly on the line holds; one below misses, and so does a lost fight that drops below it", () => {
  const env = envWith({ kind: "hold", line: 10 });
  assert.equal(move(env, lastLap({ ...fresh(env), hp: 10 }), "t00", 1).state.objective.done, true, "on the line is holding");
  const fell = move(env, { ...fresh(env), hp: 9 }, "t02", 1);
  assert.equal(fell.state.objective.failed, true);
  const knocked = loseFight(env, { ...fresh(env), hp: 20 }, 0).state;
  assert.equal(knocked.hp, Math.ceil(knocked.maxHp / 2), "the Spare Uniform puts the run back on its feet above the line");
  assert.equal(knocked.objective.failed, true, "the K.O. itself broke the line");
  assert.equal(loseFight(env, { ...fresh(env), hp: 20 }, 12).state.objective.failed, undefined, "a lost fight above the line keeps it");
  assert.equal(describe(env, fresh(env)).objective.status, `HP ${fresh(env).hp}, line 10`);
});

test("objective.progress moves only a counting goal, and never a met or missed one", () => {
  const counted = envWith({ kind: "collect", count: 2 });
  const missed = { ...fresh(counted), objective: { progress: 0, done: false, failed: true } };
  applyEffects(counted, missed, [{ kind: "objective.progress", amount: 5 }], []);
  assert.deepEqual(missed.objective, { progress: 0, done: false, failed: true });
  for (const objective of [{ kind: "underRolls", count: 3 }, { kind: "deliver", pickup: "t07", dropoff: "t10" }, { kind: "hold", line: 5 }]) {
    const env = envWith(objective);
    const state = fresh(env);
    const log = [];
    applyEffects(env, state, [{ kind: "objective.progress", amount: 9 }], log);
    assert.deepEqual(state.objective, { progress: 0, done: false }, objective.kind);
    assert.deepEqual(log, [], `${objective.kind}: no "Goal n/undefined" on the ticker`);
  }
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
  // Parry's case counts steps; `uncounted` turns its objective.progress effects into XP, as a non-counting case must.
  const uncount = (value) => JSON.parse(JSON.stringify(value).replace(/\{"kind":"objective\.progress"(,"amount":\d+)?\}/g, '{"kind":"xp","amount":1}'));
  const errorsFor = (objective, { laps, tiles, uncounted } = {}) => {
    const raw = demoRaw();
    const entry = raw.chapters.find((chapter) => chapter.chapter.id === "parry-1");
    if (uncounted) for (const part of ["board", "script", "events"]) entry[part] = uncount(entry[part]);
    entry.chapter.objective = { label: "Test", ...objective };
    if (laps) entry.chapter.laps = { ...entry.chapter.laps, ...laps };
    if (tiles) entry.board.tiles = entry.board.tiles.map((tile) => ({ ...tile, ...tiles(tile) }));
    return checkPackage(raw, loadRefs(".")).errors.filter((line) => line.includes("parry-1"));
  };
  const has = (errors, path) => errors.some((line) => line.includes(path));
  const unmarked = (tile) => ({ objective: undefined, exact: tile.exact?.effects?.some((effect) => effect.kind === "objective.progress") ? undefined : tile.exact });
  assert.ok(has(errorsFor({ kind: "fetch", count: 1 }), "objective.kind"));
  assert.ok(has(errorsFor({ kind: "deliver", pickup: "t02", dropoff: "nowhere" }), "objective.dropoff"));
  assert.ok(has(errorsFor({ kind: "deliver", pickup: "t03", dropoff: "t05" }), "objective.pickup"), "a pickup cannot be a marked space");
  assert.ok(has(errorsFor({ kind: "underRolls" }), "objective.count"));
  assert.ok(has(errorsFor({ kind: "hold" }), "objective.line"));
  assert.ok(has(errorsFor({ kind: "hold", line: 99 }), "objective.line"), "a line above the starting HP");
  assert.ok(has(errorsFor({ kind: "hold", line: 8 }, { laps: { gateOpens: { objectiveDone: true } } }), "laps.gateOpens"));
  assert.ok(has(errorsFor({ kind: "avoid" }, { tiles: unmarked }), "tiles"), "avoid needs a marked space");
  assert.ok(has(errorsFor({ kind: "escort", pickup: "t02", dropoff: "t05" }, { tiles: unmarked }), "tiles"), "escort needs a marked space");
  assert.ok(has(errorsFor({ kind: "avoid", allowed: 3 }), "objective.allowed"), "allowed covers every mark");
  assert.ok(has(errorsFor({ kind: "underRolls", count: 16 }, { tiles: (tile) => (tile.id === "t03" ? { exact: { effects: [{ kind: "objective.progress" }] } } : {}) }), "objective.kind"), "nothing may give progress to a goal that does not count");
  const story = demoRaw().chapters.find((chapter) => chapter.chapter.id === "parry-1").board.tiles.find((tile) => tile.kind === "story").id;
  assert.ok(has(errorsFor({ kind: "deliver", pickup: "t02", dropoff: story }, { tiles: unmarked, uncounted: true }), `tiles.${story}`), "a story stop halts a move, so it cannot be a dropoff");
  assert.deepEqual(errorsFor({ kind: "deliver", pickup: "t02", dropoff: "t04" }, { tiles: unmarked, uncounted: true }), []);
  assert.deepEqual(errorsFor({ kind: "avoid" }, { uncounted: true }), []);
  assert.deepEqual(errorsFor({ kind: "underRolls", count: 16 }, { tiles: unmarked, uncounted: true }), []);
});

test("a lost Carbon is judged on the half HP it leaves, and it still drops a carried thing", () => {
  const carbon = (state) => ({ ...state, queue: [{ kind: "bout", boutKind: "carbon", opponentId: "DDB-CHR-CORE-012", tile: "t04", attempt: 1 }] });
  const hold = envWith({ kind: "hold", line: 10 });
  const onTheLine = step(hold, carbon({ ...fresh(hold), hp: 20 }), { type: "boutResult", won: false, hpAfter: 0 });
  assert.equal(onTheLine.state.hp, 10);
  assert.equal(onTheLine.state.objective.failed, undefined, "10 HP is on the line, so the goal holds");
  assert.ok(!logNotes(onTheLine.log).some((note) => note.startsWith("Board bonus missed")));
  assert.equal(step(hold, carbon({ ...fresh(hold), hp: 19 }), { type: "boutResult", won: false, hpAfter: 0 }).state.objective.failed, true, "9 HP is below it");
  const deliver = envWith({ kind: "deliver", pickup: "t07", dropoff: "t10" });
  const carried = move(deliver, fresh(deliver), "t06", 1).state;
  assert.equal(step(deliver, carbon(carried), { type: "boutResult", won: false, hpAfter: 0 }).state.objective.failed, true, "a lost Carbon is a lost fight (S2-3)");
});

test("story:check: the follow-up rules (no-road escort, pickup = dropoff, a reachable roll limit, progress from any dealt event)", () => {
  const raw = () => demoRaw();
  const errorsOf = (edit) => { const copy = raw(); const entry = copy.chapters.find((chapter) => chapter.chapter.id === "parry-1"); edit(entry, copy); return checkPackage(copy, loadRefs(".")); };
  const uncount = (value) => JSON.parse(JSON.stringify(value).replace(/\{"kind":"objective\.progress"(,"amount":\d+)?\}/g, '{"kind":"xp","amount":1}'));
  const nonCounting = (entry, objective) => { entry.chapter.objective = { label: "Test", ...objective }; for (const part of ["board", "script", "events"]) entry[part] = uncount(entry[part]); entry.board.tiles = entry.board.tiles.map((tile) => ({ ...tile, objective: undefined })); };
  const mine = (result, path) => result.errors.some((line) => line.includes("parry-1") && line.includes(path));
  assert.ok(mine(errorsOf((entry) => nonCounting(entry, { kind: "deliver", pickup: "t02", dropoff: "t02" })), "objective.dropoff"), "the pickup cannot be the dropoff");
  assert.ok(mine(errorsOf((entry) => { nonCounting(entry, { kind: "escort", pickup: "t02", dropoff: "t04" }); entry.board.tiles = entry.board.tiles.map((tile) => ({ ...tile, objective: !["t02", "t04"].includes(tile.id) && tile.kind !== "story" ? true : undefined })); }), "objective.dropoff"), "every road from the pickup crosses a mark");
  const short = errorsOf((entry) => nonCounting(entry, { kind: "underRolls", count: 2 }));
  assert.ok(!mine(short, "objective.count"), "a tight roll limit is not an error: nudges and pocket dice can beat six steps a roll");
  assert.ok(short.warnings.some((line) => line.includes("parry-1") && line.includes("objective.count")));
  assert.ok(mine(errorsOf((entry) => { nonCounting(entry, { kind: "underRolls", count: 16 }); entry.chapter.events = { ...entry.chapter.events, act: "I", mix: { chapter: 1, act: 0.3, global: 0 } }; }), "act-i-w06"), "the act pool it draws on gives progress");
  assert.ok(mine(errorsOf((entry, copy) => {
    nonCounting(entry, { kind: "underRolls", count: 16 });
    entry.chapter.events = { ...entry.chapter.events, mix: { chapter: 1, act: 0, global: 0 } };
    const target = copy.events.global[0];
    target.options = [{ label: "Progress", effects: [{ kind: "objective.progress" }] }, ...(target.options ?? []).slice(1)];
    entry.events[0].next = [{ event: target.id, delay: { laps: 0 } }];
  }), "event "), "a chain from its own events reaches an event that gives progress");
});
