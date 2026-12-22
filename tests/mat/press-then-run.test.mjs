// A heavy tap paints its press first and runs its move after that frame (docs/decisions/speed-battle.md, B23).
import test from "node:test";
import assert from "node:assert/strict";

/** A fake frame clock: animation callbacks run on `frame()`, timers on `tasks()`. */
function clock() {
  const frames = [], timers = [];
  globalThis.requestAnimationFrame = (callback) => frames.push(callback);
  globalThis.window = { setTimeout: (callback) => timers.push(callback) };
  return { frame: () => frames.splice(0).forEach((callback) => callback()), tasks: () => timers.splice(0).forEach((callback) => callback()) };
}
function button() {
  const attributes = new Map();
  return { hasAttribute: (name) => attributes.has(name), setAttribute: (name, value) => attributes.set(name, value), removeAttribute: (name) => attributes.delete(name), attributes };
}

test("the press shows now and the move runs only after the next frame is painted", async () => {
  const time = clock();
  const { pressThenRun } = await import("../../app/mat/press-then-run.ts");
  const target = button();
  let moves = 0;
  pressThenRun(target, () => { moves += 1; });
  assert.equal(target.hasAttribute("data-pressing"), true, "pressed in the tap's own frame");
  assert.equal(moves, 0);
  time.frame();
  assert.equal(moves, 0, "not inside the frame's own callbacks either");
  time.tasks();
  assert.equal(moves, 1);
  assert.equal(target.hasAttribute("data-pressing"), false);
});

test("a second tap while the first waits is one move, not two", async () => {
  const time = clock();
  const { pressThenRun } = await import("../../app/mat/press-then-run.ts");
  const target = button();
  let moves = 0;
  pressThenRun(target, () => { moves += 1; });
  pressThenRun(target, () => { moves += 1; });
  time.frame(); time.tasks();
  assert.equal(moves, 1);
  pressThenRun(target, () => { moves += 1; });
  time.frame(); time.tasks();
  assert.equal(moves, 2, "a later tap is a new move");
});
