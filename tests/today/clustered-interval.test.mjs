// The shared 95% interval for samples that share a unit (scripts/lib/clustered-interval.mjs): the Job Board floor's
// days, the Story Auto floor's runs and odds seeds, and the Auto styles' win windows all read it (#526's rule).
import assert from "node:assert/strict";
import test from "node:test";
import { againstFloor, clusteredInterval, t95, twoWayHalfWidth, whollyOutside } from "../../scripts/lib/clustered-interval.mjs";

test("the interval is the spread of the cluster means, each cluster weighing the same, at Student's t", () => {
  // Two clusters of one and of three samples: the means are 1 and 0, so the mean is 0.5, not the samples' 0.25.
  const items = [{ day: "a", won: 1 }, { day: "b", won: 0 }, { day: "b", won: 0 }, { day: "b", won: 0 }];
  const interval = clusteredInterval(items, { keyOf: (item) => item.day, valueOf: (item) => item.won });
  assert.equal(interval.mean, 0.5);
  assert.equal(interval.clusters, 2);
  assert.equal(interval.halfWidth, 12.71 * 0.5, "t at 1 degree of freedom times the standard error 0.5");
  assert.equal(clusteredInterval(items, { keyOf: (item) => item.day, valueOf: (item) => item.won, t: 2 }).halfWidth, 1, "a fixed t, as the Job Board's 64 days use");
  assert.equal(clusteredInterval([{ won: 1 }, { won: 0 }], { keyOf: () => "one", valueOf: (item) => item.won }).halfWidth, Infinity, "one cluster tells nothing apart");
});

test("Student's t falls to 2.00 by 60 degrees of freedom", () => {
  assert.deepEqual([t95(7), t95(13), t95(63)], [2.36, 2.16, 2]);
  assert.equal(t95(0), Infinity);
});

test("two clusterings at once: both one-way variances, less the intersection's that both count", () => {
  const cell = (run, seed, value) => ({ run, seed, value });
  const keysOf = [(item) => item.run, (item) => item.seed];
  const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-12, `${actual} is not ${expected}`);
  // A run effect and a seed effect of 1 each: run and seed variances 1/4 each, the four cells' 1/6.
  const both = [cell("a", 0, 0), cell("a", 1, 1), cell("b", 0, 1), cell("b", 1, 2)];
  near(twoWayHalfWidth(both, { keysOf, valueOf: (item) => item.value }), 12.71 * Math.sqrt(1 / 4 + 1 / 4 - 1 / 6));
  // A run effect alone: 1/4 + 0 - 1/12 falls under the run's own 1/4, which is kept.
  const runOnly = [cell("a", 0, 1), cell("a", 1, 1), cell("b", 0, 0), cell("b", 1, 0)];
  near(twoWayHalfWidth(runOnly, { keysOf, valueOf: (item) => item.value }), 12.71 * Math.sqrt(1 / 4));
});

test("a floor fails only when the whole interval is under it; a window only when the whole interval is outside it", () => {
  assert.equal(againstFloor(0.9, 0.05, 0.85), "pass");
  assert.equal(againstFloor(0.83, 0.05, 0.85), "near", "under the floor, but the interval reaches it");
  assert.equal(againstFloor(0.7, 0.05, 0.85), "under");
  assert.equal(whollyOutside(0.08, 0.05, [-0.15, 0.05]), false, "a gap of +8 ± 5 still reaches the window");
  assert.equal(whollyOutside(0.12, 0.05, [-0.15, 0.05]), true);
  assert.equal(whollyOutside(-0.25, 0.05, [-0.15, 0.05]), true);
});
