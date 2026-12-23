// The battle probe's arithmetic (scripts/lib/battle-perf-stats.mjs): the numbers every speed PR quotes.
import assert from "node:assert/strict";
import test from "node:test";
import { frameStats, quantile, renderStats, tapStats } from "../../scripts/lib/battle-perf-stats.mjs";

test("quantile is the nearest rank, and null for nothing", () => {
  assert.equal(quantile([], 0.5), null);
  assert.equal(quantile([5, 1, 3, 2, 4], 0.5), 3);
  assert.equal(quantile(Array.from({ length: 100 }, (_, i) => i + 1), 0.95), 96);
});

test("a smooth bout drops nothing; a 50 ms gap drops two frames and counts as over 33 and over 50 ms", () => {
  const smooth = frameStats(Array(60).fill(16.7), []);
  assert.equal(smooth.droppedFrames, 0);
  assert.equal(smooth.over33, 0);
  const hitch = frameStats([16.7, 16.7, 50.1, 16.7], []);
  assert.equal(hitch.droppedFrames, 2);
  assert.equal(hitch.over33, 1);
  assert.equal(hitch.over50, 1);
  assert.equal(hitch.max, 50.1);
});

test("long tasks add up, and only the part over 50 ms blocks", () => {
  const stats = frameStats([16.7], [{ duration: 120 }, { duration: 60 }]);
  assert.equal(stats.longTasks, 2);
  assert.equal(stats.longTaskMs, 180);
  assert.equal(stats.blockingMs, 80);
});

test("long animation frames split script from rendering", () => {
  assert.deepEqual(renderStats([{ duration: 80, script: 50, render: 20, layout: 10 }, { duration: 60, script: 10, render: 40, layout: 30 }]),
    { longFrames: 2, longFrameMs: 140, scriptMs: 60, renderMs: 60, layoutMs: 40 });
});

test("tap stats report how many taps and their p50, p95 and max", () => {
  assert.deepEqual(tapStats([100, 120, 80]), { taps: 3, p50: 100, p95: 120, max: 120 });
  assert.deepEqual(tapStats([]), { taps: 0, p50: null, p95: null, max: 0 });
});

test("compareRuns flags a guarded number that got more than 15% worse, and only that", async () => {
  const { compareRuns } = await import("../../scripts/lib/battle-perf-stats.mjs");
  const run = (p95, p50, response = 150, responseP95 = response + 40) => ({ frames: { p95 }, input: { p50, response: { p50: response, p95: responseP95 } } });
  const steady = compareRuns(run(16.8, 95), run(16.8, 104));
  assert.deepEqual(steady.map((row) => row.worse), [false, false, false], "a 9% slower tap is within the tolerance");
  assert.equal(compareRuns(run(16.8, 95, 120), run(16.8, 95, 160))[2].worse, true, "a tap that paints its answer 33% later fails");
  assert.equal(compareRuns(run(16.8, 95, 56, 90), run(16.8, 95, 72, 90))[2].worse, false, "one frame step on the p50 (56 → 72, +29%) with a still p95 is a frame, not a slowdown");
  assert.equal(compareRuns(run(16.8, 95, 56, 90), run(16.8, 95, 90, 90))[2].worse, false, "even two frames on the p50 need the p95 to rise too");
  assert.equal(compareRuns(run(16.8, 95, 56, 90), run(16.8, 95, 90, 130))[2].worse, true, "two frames on the p50 with the p95 rising is a slowdown");
  const regressed = compareRuns(run(16.8, 95), run(33.3, 95));
  assert.equal(regressed[0].worse, true);
  assert.equal(regressed[0].change, 98.2);
  assert.equal(compareRuns(run(33.3, 100), run(16.8, 80)).some((row) => row.worse), false, "better never fails");
  assert.equal(compareRuns(run(16.8, 95), { frames: {} })[0].worse, false, "a missing number is reported, not failed");
});
