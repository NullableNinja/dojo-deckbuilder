// "Auto plays the game, you read the story" (lead, Dec 22, owner priority B): with Auto-continue on, Auto takes the
// gameplay stops by the published policy (engine/story/sim.mjs autoChoreStep) and leaves the story to the player. Every
// decision kind is walked on seeded chapters of the demo package: a gameplay choice, a crossroads and a pair of build dice
// get Auto's move (legal, and the policy's own); a scene or an event gets none, with Auto's recommendation for an event.
import test from "node:test";
import assert from "node:assert/strict";
import { demoEnv, testEnv, testRaw } from "../helpers/story-fixtures.mjs";
import { createChapterRun, legalActions, step } from "../../engine/story/chapter-run.mjs";
import { autoAction, autoChoreStep, autoPlayStep, recommendedOption, simBout } from "../../engine/story/sim.mjs";

const ENV = demoEnv();
const isLegal = (env, state, action) => legalActions(env, state).some((legal) => JSON.stringify(legal) === JSON.stringify(action));

/** A chapter played as the owner plays on Auto: Auto takes what it may, the player answers scenes and events. */
function playOnAuto(env, { arcId, chapterId, seed }, visit) {
  let state = createChapterRun(env, { arcId, chapterId, seed });
  for (let guard = 0; guard < 1500 && state.status === "active"; guard += 1) {
    const pending = state.queue[0];
    if (pending?.kind === "bout") { state = step(env, state, simBout(env, state)).state; continue; }
    const auto = autoPlayStep(env, state, { steer: true }) ?? autoChoreStep(env, state);
    visit(state, pending, auto);
    state = step(env, state, auto?.action ?? autoAction(env, state)).state;
  }
  return state;
}

const CHAPTERS = [...ENV.pkg.arcs.values()].filter((arc) => arc.act === "I").map((arc) => ({ arcId: arc.id, chapterId: arc.chapters[0] }));

test("Auto-continue takes every gameplay stop by the published policy, and leaves scenes and events to the player", () => {
  const taken = new Set(); const left = new Set();
  for (const chapter of CHAPTERS) for (const seed of [1, 2, 3]) {
    playOnAuto(ENV, { ...chapter, seed }, (state, pending, auto) => {
      if (!pending) return;
      const kind = pending.kind === "choice" ? `choice:${pending.source}` : pending.kind;
      if (pending.kind === "scene" || pending.source === "event") {
        assert.equal(autoChoreStep(ENV, state), null, `${kind} stays with the player`);
        left.add(kind);
        return;
      }
      assert.ok(auto, `${kind} is Auto's`);
      assert.ok(isLegal(ENV, state, auto.action), `${kind}: a legal move`);
      assert.deepEqual(auto.action, autoAction(ENV, state), `${kind}: the published policy's own pick`);
      assert.equal(auto.chore.kind, pending.kind);
      taken.add(kind);
    });
  }
  for (const kind of ["choice:levelUp", "choice:space", "choice:lapBonus", "branch"]) assert.ok(taken.has(kind), `met and took ${kind}`);
  for (const kind of ["scene", "choice:event"]) assert.ok(left.has(kind), `met and left ${kind}`);
});

test("an event shows Auto's recommendation to pre-select: a legal option, the policy's own", () => {
  let seen = 0;
  for (const chapter of CHAPTERS) playOnAuto(ENV, { ...chapter, seed: 4 }, (state, pending) => {
    if (pending?.source !== "event") return;
    const option = recommendedOption(ENV, state);
    assert.ok(isLegal(ENV, state, { type: "choose", option }), "a legal answer");
    assert.equal(option, autoAction(ENV, state).option);
    seen += 1;
  });
  assert.ok(seen > 0);
  const board = createChapterRun(ENV, { arcId: "arc-parry", chapterId: "parry-1", seed: 4, carry: { seenScenes: ["parry-1.open"] } });
  assert.equal(board.queue.length, 0, "a board with nothing waiting");
  assert.equal(recommendedOption(ENV, board), null, "no choice, no recommendation");
});

test("with build dice in the tray, Auto-continue throws the pair the policy rates best (Auto-roll alone still waits)", () => {
  const raw = testRaw();
  raw.dice = [{ id: "slow", name: "Slow die", faces: [1, 1, 2, 2, 3, 3] }];
  const env = testEnv(raw);
  const built = createChapterRun(env, { arcId: "arc-test", chapterId: "c1", seed: 2, carry: { dice: ["slow"] } });
  assert.equal(autoPlayStep(env, built, { steer: true }), null, "Auto-roll alone leaves the pick to the player");
  const auto = autoChoreStep(env, built);
  assert.equal(auto.chore.kind, "pair");
  assert.equal(auto.action.type, "roll");
  assert.ok(isLegal(env, built, auto.action));
  assert.deepEqual(auto.action, autoAction(env, built), "pairScore's pick");
  assert.deepEqual(auto.chore.pair, auto.action.pair);
});

test("on Auto the player is asked only for the story: a whole chapter's stops are its scenes and events", () => {
  for (const chapter of CHAPTERS) {
    const stops = new Set();
    const state = playOnAuto(ENV, { ...chapter, seed: 6 }, (state, pending, auto) => { if (!auto && !(pending?.kind === "bout")) stops.add(pending ? (pending.kind === "choice" ? `choice:${pending.source}` : pending.kind) : "board"); });
    assert.notEqual(state.status, "active", `${chapter.chapterId} played to its end`);
    for (const stop of stops) assert.ok(stop === "scene" || stop === "choice:event", `${chapter.chapterId}: stopped for ${stop}`);
  }
});
