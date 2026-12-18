// The battle-perf frame check on interleaved sessions (scripts/lib/battle-perf-stats.mjs frameVerdict, battle-perf.mjs
// --ab): it fails only when the head's sessions are slower as a whole (one-sided Mann-Whitney over the sessions' mean
// frame gaps, p < 0.01) AND the pooled p95 is more than 15% worse or the pooled mean gap at least 10% slower. One bout's p95 sits on a frame step and flipped 16.8 -> 33.2 ms between two runs of one build in 1 of 20
// CI runs (#303's calibration).
import assert from "node:assert/strict";
import test from "node:test";
import { compareRuns, frameVerdict } from "../../scripts/lib/battle-perf-stats.mjs";
import { Rng } from "../../engine/rng.mjs";

/** A session of `count` frame gaps, each dropped (33.3 ms) with chance `drops`, else on time (16.7 ms). */
const session = (rng, drops, count = 1200, cost = 0) => Array.from({ length: count }, () => (rng.next() < drops ? 33.3 : 16.7) + cost);
/** Eight sessions whose drop rates vary as a bout does: mostly 1 to 4%, one session in ten as bad as 9%. */
const sessions = (rng, cost = 0) => Array.from({ length: 8 }, () => session(rng, rng.next() < 0.1 ? 0.09 : 0.01 + rng.next() * 0.03, 1200, cost));

test("the same build almost never fails; a cost on every frame fails every time", () => {
  const rng = new Rng(20261218);
  let falseFailures = 0, caught = 0;
  const trials = 200;
  for (let trial = 0; trial < trials; trial += 1) {
    if (frameVerdict(sessions(rng), sessions(rng)).worse) falseFailures += 1;
    if (frameVerdict(sessions(rng), sessions(rng, 16.6)).worse) caught += 1;
  }
  assert.ok(falseFailures / trials < 0.01, `same build failed ${falseFailures} of ${trials}`);
  assert.equal(caught, trials, `a cost on every frame was caught ${caught} of ${trials}`);
});

// Where the base's p95 already sits on the 33.3 ms step, a slower head cannot raise it: the mean frame gap carries the
// verdict then (the lead's call on #322), at least 10% slower and with the test's evidence.
test("on a base already at a 33.3 ms p95, a mean frame gap 10% or more slower fails; a smaller shift does not", () => {
  const rng = new Rng(11);
  const atStep = (drops, cost = 0) => Array.from({ length: 8 }, () => session(rng, drops, 1200, cost));
  const base = atStep(0.3);
  const slower = frameVerdict(base, atStep(0.3, 4.5));
  assert.equal(slower.was, 33.3, "the base is on the step");
  assert.ok(slower.meanChange >= 10 && slower.p < 0.01, JSON.stringify(slower));
  assert.equal(slower.worse, true, "the mean rose more than 10% with the evidence");
  const slightly = frameVerdict(base, atStep(0.3, 1.5));
  assert.ok(slightly.p < 0.01 && slightly.meanChange < 10, JSON.stringify(slightly));
  assert.equal(slightly.worse, false, "a significant shift under 10% is within the floor");
});

test("one bad session cannot fail the check; the same drops in every session do", () => {
  const rng = new Rng(7);
  const calm = () => session(rng, 0.02);
  const base = Array.from({ length: 8 }, calm);
  const oneBad = [...Array.from({ length: 7 }, calm), session(rng, 0.6)];
  const verdict = frameVerdict(base, oneBad);
  assert.equal(verdict.worse, false, `one session at 60% drops: p ${verdict.p}, ${verdict.was} -> ${verdict.now} ms`);
  const everyBad = Array.from({ length: 8 }, () => session(rng, 0.1));
  assert.equal(frameVerdict(base, everyBad).worse, true, "10% drops in every session moves p95 to 33.3 ms");
});

test("better never fails, too few sessions is reported, and the verdict is repeatable", () => {
  const rng = new Rng(3);
  const bad = Array.from({ length: 8 }, () => session(rng, 0.1));
  const good = Array.from({ length: 8 }, () => session(rng, 0.01));
  assert.equal(frameVerdict(bad, good).worse, false);
  const few = frameVerdict(good.slice(0, 2), bad.slice(0, 2));
  assert.equal(few.enough, false);
  assert.equal(few.worse, false);
  assert.deepEqual(frameVerdict(good, bad), frameVerdict(good, bad), "the same sessions, the same verdict");
});

test("with interleaved frames, the single-run p95 frame is left out of compareRuns", () => {
  const run = { frames: { p95: 16.8 }, input: { p50: 40, response: { p50: 64 } } };
  assert.deepEqual(compareRuns(run, run, 0.15, { skip: ["tap p50", "p95 frame"] }).map((row) => row.key), ["tap response p50"]);
});
