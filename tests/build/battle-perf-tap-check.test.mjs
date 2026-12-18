// The battle-perf tap check (scripts/lib/battle-perf-stats.mjs tapVerdict, scripts/measure/battle-perf.mjs --ab): the
// tap's p50 to the next frame fails only when the head's median is more than 15% slower AND slower beyond the job's own
// noise (one-sided Mann-Whitney, p < 0.01), on 30+ taps a side. The old check (the median of 5 taps from one run each)
// failed innocent PRs: main alone swings a third from run to run.
import assert from "node:assert/strict";
import test from "node:test";
import { compareRuns, median, medianShift, normalUpperTail, quantile, slowerPValue, tapVerdict } from "../../scripts/lib/battle-perf-stats.mjs";
import { Rng } from "../../engine/rng.mjs";

test("the normal tail matches the table", () => {
  assert.ok(Math.abs(normalUpperTail(0) - 0.5) < 1e-6);
  assert.ok(Math.abs(normalUpperTail(1.96) - 0.025) < 1e-4);
  assert.ok(Math.abs(normalUpperTail(2.326) - 0.01) < 1e-4);
  assert.ok(Math.abs(normalUpperTail(-1.96) - 0.975) < 1e-4);
});

test("Mann-Whitney: a head that is all slower is significant, the same build is not, ties are handled", () => {
  const low = Array.from({ length: 10 }, (_, i) => i + 1), high = low.map((value) => value + 10);
  assert.ok(slowerPValue(low, high) < 0.001, "every head tap slower: z = 3.74");
  assert.ok(slowerPValue(high, low) > 0.999, "a faster head never looks slower");
  assert.ok(Math.abs(slowerPValue(low, low) - 0.5) < 0.05, "the same taps: no evidence either way");
  assert.equal(slowerPValue([50, 50, 50], [50, 50, 50]), 1, "all tied: no spread, no evidence");
  assert.ok(slowerPValue([16.7, 16.7, 33.3, 33.3, 50], [33.3, 33.3, 50, 50, 50]) < 0.5, "ties at frame steps still rank");
});

// Taps measured with the probe (phone profile, CPU 4x, this container): tap to next frame, ms.
const MEASURED = [141, 173, 137, 102, 179, 107, 160, 151, 156, 127, 150, 124, 150, 114, 84, 114, 103, 90, 122, 129, 114, 105, 139, 117];
const draw = (rng, count, add = 0) => Array.from({ length: count }, () => MEASURED[Math.floor(rng.next() * MEASURED.length)] + add);

// These taps (median 124 ms) are slower and noisier than CI's (about 40 to 70 ms), so 30 ms is only +24% here: the
// bar this sets is harder than CI's, where 30 ms is +40% or more.
test("on the same build the check almost never fails; a head 30 ms slower a tap nearly always fails", () => {
  const rng = new Rng(20261218);
  let falseFailures = 0, caught = 0, oldFalseFailures = 0;
  const trials = 2000;
  for (let trial = 0; trial < trials; trial += 1) {
    if (tapVerdict(draw(rng, 48), draw(rng, 48)).worse) falseFailures += 1;
    if (tapVerdict(draw(rng, 48), draw(rng, 48, 30)).worse) caught += 1;
    // The old check: the median of 5 taps a side, more than 15% slower.
    if (quantile(draw(rng, 5), 0.5) * 1.15 < quantile(draw(rng, 5), 0.5)) oldFalseFailures += 1;
  }
  assert.ok(falseFailures / trials < 0.01, `same build failed ${falseFailures} of ${trials}`);
  assert.ok(caught / trials > 0.95, `a 30 ms slower tap was caught ${caught} of ${trials}`);
  assert.ok(oldFalseFailures / trials > 0.1, `the old check failed the same build ${oldFalseFailures} of ${trials} (why it changed)`);
});

test("the median shift is the median of every head-minus-base difference", () => {
  assert.equal(median([3, 1, 2]), 2);
  assert.equal(median([4, 1, 3, 2]), 2.5);
  assert.equal(median([]), null);
  assert.equal(medianShift([10, 20], [15, 25]), 5);
  assert.equal(medianShift([10, 20, 30], [10, 20, 30]), 0);
});

test("a tap check needs both a 15% slower median and evidence; too few taps is reported, never failed", () => {
  const base = Array.from({ length: 36 }, (_, i) => 100 + (i % 9));
  assert.equal(tapVerdict(base, base.map((value) => value + 20)).worse, true, "+20% on a tight spread");
  assert.equal(tapVerdict(base, base.map((value) => value + 10)).worse, false, "+10% is within the tolerance however sure");
  const few = tapVerdict(base.slice(0, 5), base.slice(0, 5).map((value) => value * 2));
  assert.equal(few.enough, false);
  assert.equal(few.worse, false);
  assert.equal(tapVerdict(base, base.map((value) => value * 0.5)).worse, false, "faster never fails");
});

test("with interleaved taps, the single-run tap p50 is left out of compareRuns and the other numbers stay", () => {
  const run = { frames: { p95: 16.8 }, input: { p50: 40, response: { p50: 64 } } };
  assert.deepEqual(compareRuns(run, run, 0.15, { skip: ["tap p50"] }).map((row) => row.key), ["p95 frame", "tap response p50"]);
  assert.equal(compareRuns(run, run).length, 3, "without --taps nothing changes");
});
