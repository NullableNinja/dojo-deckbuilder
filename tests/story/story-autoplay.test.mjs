// Auto-play (framework §7, SM2-147, SM2-148, SM2-174): Auto-roll plays the board's rolls and trivial keeps, Auto-steer
// also keeps by the published policy, and neither ever answers a decision the rules keep for the player. The
// preferences are one settings record; Fast animations halves every Story duration.
import test from "node:test";
import assert from "node:assert/strict";
import { demoEnv, testEnv, testRaw } from "../helpers/story-fixtures.mjs";
import { createChapterRun, legalActions, step } from "../../engine/story/chapter-run.mjs";
import { autoAction, autoPlayStep, simBout } from "../../engine/story/sim.mjs";
import { DEFAULT_SAGA_PREFS, DEFAULT_SPEEDS, SAGA_PREFS_KEY, paced, readSagaPrefs, withSpeed, writeSagaPrefs } from "../../app/story/story-prefs.ts";
import { resetSaveBackends, setSaveBackend } from "../../app/platform/save-store.ts";
import { recordSpec } from "../../app/platform/save-manifest.ts";

const ENV = demoEnv();

/** Plays a chapter with auto-play on, answering only what it leaves to the player; counts board moves and stops. */
function playAuto(env, arcId, chapterId, seed, steer) {
  let state = createChapterRun(env, { arcId, chapterId, seed });
  const counts = { autoMoves: 0, boardMoves: 0, reservedTaken: 0 };
  for (let guard = 0; guard < 1500 && state.status === "active"; guard += 1) {
    const auto = autoPlayStep(env, state, { steer });
    const pending = state.queue[0];
    const boardMove = !pending;
    if (boardMove) counts.boardMoves += 1;
    if (auto) {
      if (pending) counts.reservedTaken += 1;
      counts.autoMoves += 1;
      state = step(env, state, auto.action).state;
      continue;
    }
    state = step(env, state, pending?.kind === "bout" ? simBout(env, state) : autoAction(env, state)).state;
  }
  return { state, ...counts };
}

test("with Auto-roll and Auto-steer on, at least 80% of the board's rolls and keeps play themselves, in every demo chapter", () => {
  for (const arc of ENV.pkg.arcs.values()) for (const chapterId of arc.chapters) {
    if (!ENV.pkg.chapters.get(chapterId)?.board) continue;
    let auto = 0;
    let board = 0;
    for (const seed of [1, 2, 3, 4, 5]) { const run = playAuto(ENV, arc.id, chapterId, seed, true); auto += run.autoMoves; board += run.boardMoves; assert.equal(run.reservedTaken, 0); }
    assert.ok(auto / board >= 0.8, `${chapterId}: ${auto} of ${board}`);
  }
});

test("auto-play never answers a story scene, an event, a level-up, a shop, a reward, a branch or a bout", () => {
  let state = createChapterRun(ENV, { arcId: "arc-parry", chapterId: "parry-1", seed: 9 });
  const reserved = new Set();
  for (let guard = 0; guard < 1500 && state.status === "active"; guard += 1) {
    const pending = state.queue[0];
    if (pending) {
      assert.equal(autoPlayStep(ENV, state, { steer: true }), null, `${pending.kind}:${pending.source ?? ""}`);
      reserved.add(pending.kind === "choice" ? pending.source : pending.kind);
      state = step(ENV, state, pending.kind === "bout" ? simBout(ENV, state) : autoAction(ENV, state)).state;
      continue;
    }
    state = step(ENV, state, (autoPlayStep(ENV, state, { steer: true }) ?? { action: autoAction(ENV, state) }).action).state;
  }
  for (const kind of ["scene", "event", "levelUp", "bout"]) assert.ok(reserved.has(kind), `met a ${kind}`);
});

test("Auto-roll alone keeps only when the throw leaves one move; it never pockets, nudges, rerolls or picks build dice", () => {
  const state = createChapterRun(ENV, { arcId: "arc-parry", chapterId: "parry-1", seed: 4, carry: { seenScenes: ["parry-1.open"] } });
  const roll = autoPlayStep(ENV, state);
  assert.equal(roll.action.type, "roll");
  const thrown = step(ENV, state, roll.action).state;
  if (thrown.thrown) {
    const [a, b] = thrown.thrown.results;
    const keep = autoPlayStep(ENV, thrown);
    if (a.steps !== b.steps) assert.equal(keep, null, "two different moves wait for the player");
    const steered = autoPlayStep(ENV, thrown, { steer: true });
    assert.equal(steered.action.type, "keep");
    assert.ok(!steered.action.pocket && !steered.action.nudge);
    assert.ok(steered.steered === null || Number.isFinite(steered.steered.steps));
  }
  const raw = testRaw();
  raw.dice = [{ id: "slow", name: "Slow die", faces: [1, 1, 2, 2, 3, 3] }];
  const env = testEnv(raw);
  const built = createChapterRun(env, { arcId: "arc-test", chapterId: "c1", seed: 2, carry: { dice: ["slow"] } });
  assert.ok(legalActions(env, built).filter((action) => action.type === "roll").length > 1);
  assert.equal(autoPlayStep(env, built, { steer: true }), null, "which dice to throw is the player's when the tray holds build dice");
});

test("the preferences: off by default, Auto-steer needs Auto-roll, one settings record; Fast halves a duration", () => {
  const data = new Map();
  const memory = { get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) };
  setSaveBackend("local", () => memory);
  test.after?.(resetSaveBackends);
  assert.deepEqual(readSagaPrefs(), DEFAULT_SAGA_PREFS);
  data.set(SAGA_PREFS_KEY, "{not json");
  assert.deepEqual(readSagaPrefs(), DEFAULT_SAGA_PREFS);
  assert.deepEqual(writeSagaPrefs({ autoRoll: false, autoSteer: true, fast: true, speeds: DEFAULT_SPEEDS }), { autoRoll: false, autoSteer: false, autoFight: false, autoEvents: false, autoPreset: "steady", fightView: "watch", fast: true, speeds: DEFAULT_SPEEDS });
  assert.deepEqual(writeSagaPrefs({ autoRoll: true, autoSteer: true, fast: false, speeds: DEFAULT_SPEEDS }), readSagaPrefs());
  // Ringside remembers a rate per bout kind (SM2-144): fights 2x, elites and the boss 1x until changed; junk is ignored.
  assert.deepEqual(DEFAULT_SPEEDS, { fight: 1, elite: 1, boss: 1, carbon: 1 }, "every Story reel opens at 1x");
  writeSagaPrefs(withSpeed(readSagaPrefs(), "elite", 4));
  assert.equal(readSagaPrefs().speeds.elite, 4);
  const prefs = readSagaPrefs();
  assert.equal(withSpeed(prefs, "nonsense", 4), prefs, "an unknown bout kind changes nothing");
  data.set(SAGA_PREFS_KEY, JSON.stringify({ version: 2, speeds: { fight: 3, boss: 0 } }));
  assert.deepEqual(readSagaPrefs().speeds, { ...DEFAULT_SPEEDS, boss: 0 });
  // A record from before every reel opened at 1x forgets its speeds once, and keeps the rest.
  data.set(SAGA_PREFS_KEY, JSON.stringify({ autoRoll: true, autoSteer: false, fast: true, speeds: { fight: 2, boss: 4 } }));
  assert.deepEqual(readSagaPrefs(), { autoRoll: true, autoSteer: false, autoFight: false, autoEvents: false, autoPreset: "steady", fightView: "watch", fast: true, speeds: DEFAULT_SPEEDS });
  writeSagaPrefs(withSpeed(readSagaPrefs(), "fight", 2));
  assert.equal(readSagaPrefs().speeds.fight, 2, "a speed chosen after the reset is remembered");
  assert.equal(recordSpec(SAGA_PREFS_KEY.split(":")[1])?.policy, "setting");
  assert.equal(paced(260, true), 130);
  assert.equal(paced(260, false), 260);
  resetSaveBackends();
});
