// A rate's 95% interval when its samples come in clusters (a Daily challenge's tries share a card, a floor's bouts
// share nothing): the spread of the cluster means, two standard errors either side of their mean, as the Job Board
// floor judges a contract (docs/decisions/job-board-floor.md). One sample per cluster is the plain binomial interval.

/** The 95% half-width in standard errors (Student's t is near 2 for the cluster counts these checks use). */
export const T95 = 2;

/** The mean of the cluster means and its 95% interval; `clusters` is an array of arrays of 0/1 outcomes. */
export function clusteredInterval(clusters) {
  const means = clusters.filter((cluster) => cluster.length).map((cluster) => cluster.reduce((sum, value) => sum + value, 0) / cluster.length);
  if (means.length < 2) return { mean: means[0] ?? 0, low: 0, high: 1, clusters: means.length };
  const mean = means.reduce((sum, value) => sum + value, 0) / means.length;
  const halfWidth = T95 * Math.sqrt(means.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (means.length - 1) / means.length);
  return { mean, low: Math.max(0, mean - halfWidth), high: Math.min(1, mean + halfWidth), clusters: means.length };
}
