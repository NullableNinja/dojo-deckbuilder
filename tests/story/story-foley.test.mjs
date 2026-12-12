// Paper Foley on the Story board (SM2-175, SM2-176): the run's log is heard as office props in time with the animation,
// at least six of them across a chapter, silent where nothing happened, and every landing has a guarded haptic twin.
import test from "node:test";
import assert from "node:assert/strict";
import { demoEnv } from "../helpers/story-fixtures.mjs";
import { simulateChapter } from "../../engine/story/sim.mjs";
import { step } from "../../engine/story/chapter-run.mjs";
import { sagaCuesFor, sagaHaptic, stampsSpace } from "../../app/story/story-foley.ts";

const timing = { tumble: 260, hops: [370, 480, 590], reveal: 750 };

test("a roll rattles, each hop ticks with the peg, the landing stamps at the reveal and what it set off follows", () => {
  const log = [
    { kind: "throw", results: [] }, { kind: "keep" }, { kind: "moveStart" },
    { kind: "hop", to: "a" }, { kind: "hop", to: "b" }, { kind: "hop", to: "c" }, { kind: "moveEnd", at: "c" },
    { kind: "land", at: "c", space: "bout" }, { kind: "boutQueued", bout: "fight" }, { kind: "receipts", amount: 3 }, { kind: "levelUp", level: 2 },
  ];
  const cues = sagaCuesFor(log, timing);
  assert.deepEqual(cues.map((cue) => cue.sound), ["shuffle", "tick", "tick", "tick", "stamp", "bell", "register", "chime"]);
  assert.deepEqual(cues.slice(1, 4).map((cue) => cue.delay), timing.hops);
  assert.equal(cues[4].delay, timing.reveal);
  assert.ok(cues.slice(5).every((cue, index, rest) => cue.delay > timing.reveal && (!index || cue.delay > rest[index - 1].delay)), "after the stamp, in order");
  assert.ok(stampsSpace(log));
  assert.deepEqual(sagaCuesFor([{ kind: "receipts", amount: -2 }, { kind: "card", action: "remove" }], timing), [], "a cost or a removal is silent");
});

test("a whole chapter is heard as at least six different props, and its end plays the jingle", () => {
  const env = demoEnv();
  const { start, actions } = simulateChapter(env, { arcId: "arc-parry", chapterId: "parry-1", seed: 7 });
  const heard = new Set();
  let state = start;
  for (const action of actions) {
    const result = step(env, state, action);
    state = result.state;
    for (const cue of sagaCuesFor(result.log, timing)) heard.add(cue.sound);
  }
  assert.ok(heard.size >= 6, [...heard].join(", "));
  assert.ok(heard.has(state.status === "won" ? "victory" : "defeat"));
});

test("the haptic is guarded: nothing under reduced motion or without vibrate, and a refusal never throws", () => {
  const calls = [];
  const original = globalThis.navigator;
  Object.defineProperty(globalThis, "navigator", { value: { vibrate: (pattern) => { calls.push(pattern); throw new Error("refused"); } }, configurable: true });
  sagaHaptic(true);
  assert.equal(calls.length, 0);
  assert.doesNotThrow(() => sagaHaptic(false));
  assert.deepEqual(calls, [10]);
  Object.defineProperty(globalThis, "navigator", { value: {}, configurable: true });
  assert.doesNotThrow(() => sagaHaptic(false));
  Object.defineProperty(globalThis, "navigator", { value: original, configurable: true });
});
