// The 95% interval of a measured rate when its samples share a unit: the bouts of one Job Board day share their deal,
// the bouts of a Story run share their HP and level, and every Story bout plays the same odds seeds. Treating such
// samples as independent makes the interval far too narrow (docs/qa/seed-clustering-2026-12-23.md). The interval is
// the spread of the cluster means, each cluster weighing the same, at Student's t. One helper for every floor and
// window rule that adopted #526's form: fail only when the whole interval is outside the bound. Pure.

/** Student's t for a two-sided 95% interval at `df` degrees of freedom (2.00 from 60 on, as #526 rounded it). */
const T95 = [12.71, 4.3, 3.18, 2.78, 2.57, 2.45, 2.36, 2.31, 2.26, 2.23, 2.2, 2.18, 2.16, 2.14, 2.13, 2.12, 2.11, 2.1, 2.09, 2.09];
export function t95(df) {
  if (df < 1) return Infinity;
  if (df <= T95.length) return T95[df - 1];
  return df < 30 ? 2.05 : df < 60 ? 2.02 : 2;
}

const mean = (values) => values.reduce((sum, value) => sum + value, 0) / values.length;

/**
 * The mean of `items` (`valueOf` each) with the half-width of its 95% interval, clustered by `keyOf`: the standard
 * error of the cluster means, times `t` (by default Student's t at clusters − 1). With fewer than two clusters the
 * half-width is infinite: one cluster cannot tell anything apart.
 */
export function clusteredInterval(items, { keyOf, valueOf = (item) => item, t = null }) {
  const byCluster = Map.groupBy(items, keyOf);
  const means = [...byCluster.values()].map((cluster) => mean(cluster.map(valueOf)));
  const clusters = means.length;
  if (clusters < 2) return { mean: items.length ? mean(items.map(valueOf)) : NaN, halfWidth: Infinity, clusters };
  const middle = mean(means);
  const halfWidth = (t ?? t95(clusters - 1)) * Math.sqrt(means.reduce((sum, value) => sum + (value - middle) ** 2, 0) / (clusters - 1) / clusters);
  return { mean: middle, halfWidth, clusters };
}

/**
 * The 95% half-width of the mean of `items` clustered two ways at once (a Story bout's run and its odds seed), by
 * Cameron, Gelbach and Miller's rule: the two one-way variances added, less the variance clustered by their
 * intersection, which both of them count. Adding the two alone counts that shared part twice and makes the interval too
 * wide, so too lenient for a rule that fails only when the whole interval is past its bound. When the difference falls
 * below the larger one-way variance (it can go negative in small samples), that one-way interval is kept, at its own
 * Student's t. Otherwise t is Student's at the smaller cluster count − 1.
 */
export function twoWayHalfWidth(items, { keysOf: [firstKeyOf, secondKeyOf], valueOf = (item) => item }) {
  const varianceBy = (keyOf) => {
    const { halfWidth, clusters } = clusteredInterval(items, { keyOf, valueOf, t: 1 });
    return { variance: halfWidth ** 2, clusters };
  };
  const first = varianceBy(firstKeyOf);
  const second = varianceBy(secondKeyOf);
  const both = varianceBy((item) => `${firstKeyOf(item)}|${secondKeyOf(item)}`);
  const combined = first.variance + second.variance - both.variance;
  const larger = first.variance >= second.variance ? first : second;
  if (combined < larger.variance) return t95(larger.clusters - 1) * Math.sqrt(larger.variance);
  return t95(Math.min(first.clusters, second.clusters) - 1) * Math.sqrt(combined);
}

/** Where an interval of `rate` ± `halfWidth` sits against a floor: wholly under it, under it but reaching it, or not under. */
export function againstFloor(rate, halfWidth, floor) {
  if (rate >= floor) return "pass";
  return rate + halfWidth < floor ? "under" : "near";
}

/** Whether an interval of `value` ± `halfWidth` lies wholly outside the window [low, high] (only then a failure). */
export const whollyOutside = (value, halfWidth, [low, high]) => value + halfWidth < low || value - halfWidth > high;
