// The clustered 95% interval (scripts/lib/clustered-interval.mjs) used by the Daily challenge rates and the Auto mode
// floor: cluster means, two standard errors either side; one sample per cluster is the plain binomial interval.
import assert from "node:assert/strict";
import test from "node:test";
import { clusteredInterval } from "../../scripts/lib/clustered-interval.mjs";

test("clusters are the samples: a card's tries count once, through their mean", () => {
  const { mean, low, high, clusters } = clusteredInterval([[1, 1, 1, 1], [0, 0, 0, 0], [1, 1, 0, 0], [1, 0, 0, 0]]);
  const means = [1, 0, 0.5, 0.25];
  const middle = 0.4375;
  const se = Math.sqrt(means.reduce((sum, value) => sum + (value - middle) ** 2, 0) / 3 / 4);
  assert.equal(clusters, 4);
  assert.equal(mean, middle);
  assert.ok(Math.abs(low - Math.max(0, middle - 2 * se)) < 1e-12 && Math.abs(high - Math.min(1, middle + 2 * se)) < 1e-12);
});

test("one sample per cluster is the binomial interval, and too few clusters say nothing", () => {
  const { low, high } = clusteredInterval([...Array(30).fill([1]), ...Array(70).fill([0])]);
  const se = Math.sqrt((0.3 * 0.7 * 100) / 99 / 100);
  assert.ok(Math.abs(low - (0.3 - 2 * se)) < 1e-12 && Math.abs(high - (0.3 + 2 * se)) < 1e-12);
  assert.deepEqual(clusteredInterval([[1, 0]]), { mean: 0.5, low: 0, high: 1, clusters: 1 });
});
