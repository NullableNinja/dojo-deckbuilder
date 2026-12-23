// A screen transition's update waits for the page, not its loading note, and for no longer than its limit
// (app/shell/page-shown.ts). No animation frame runs while the update is pending, so the wait must not depend on one:
// a frame-driven wait never ended, and the browser aborted the move after 4 s with the old page frozen on screen.
import assert from "node:assert/strict";
import test from "node:test";
import { pageShown } from "../../app/shell/page-shown.ts";

/** As during a transition's update: animation frames never run. */
function withoutFrames(run) {
  const real = globalThis.requestAnimationFrame;
  globalThis.requestAnimationFrame = () => 0;
  return run().finally(() => { globalThis.requestAnimationFrame = real; });
}

test("a page still loading is waited for no longer than the limit, with no animation frame", () => withoutFrames(async () => {
  const started = performance.now();
  await pageShown(120, () => true);
  const waited = performance.now() - started;
  assert.ok(waited >= 110 && waited < 1_000, `waited ${Math.round(waited)} ms`);
}));

test("the wait ends as the page replaces its loading note", () => withoutFrames(async () => {
  let loading = true;
  setTimeout(() => { loading = false; }, 40);
  const started = performance.now();
  await pageShown(2_000, () => loading);
  assert.ok(performance.now() - started < 500);
}));

test("a page already shown is not waited for", async () => {
  const started = performance.now();
  await pageShown(2_000, () => false);
  assert.ok(performance.now() - started < 50);
});
