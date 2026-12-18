// The battle probe's arithmetic (scripts/measure/battle-perf.mjs): frame gaps, long animation frames and taps into the
// numbers docs/perf/battle-baseline-2026-12.md reports. Pure, so the tests can check it without a browser.

/** The value at quantile `q` (0..1) of `values`, nearest rank; null for no values. */
export const quantile = (values, q) => { if (!values.length) return null; const sorted = [...values].sort((a, b) => a - b); return sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]; };
export const round = (value, places = 1) => (value == null ? null : Math.round(value * 10 ** places) / 10 ** places);

/** One 60 Hz frame. A gap of n frames drops n - 1 of them. */
export const FRAME_MS = 1000 / 60;

/** Long animation frames, summed: total, script, and the render part (from renderStart) and style+layout part. */
export function renderStats(loafs) {
  const sum = (key) => round(loafs.reduce((total, entry) => total + entry[key], 0), 0);
  return { longFrames: loafs.length, longFrameMs: sum("duration"), scriptMs: sum("script"), renderMs: sum("render"), layoutMs: sum("layout") };
}

/** Frame gaps (ms), long tasks ({ duration }) and long animation frames into the frame numbers. */
export function frameStats(frames, longtasks, loafs = []) {
  return {
    ...renderStats(loafs),
    frames: frames.length,
    p50: round(quantile(frames, 0.5)), p95: round(quantile(frames, 0.95)), p99: round(quantile(frames, 0.99)), max: round(Math.max(0, ...frames)),
    over33: frames.filter((gap) => gap > 33.4).length,
    over50: frames.filter((gap) => gap > 50).length,
    droppedFrames: frames.reduce((sum, gap) => sum + Math.max(0, Math.round(gap / FRAME_MS) - 1), 0),
    longTasks: longtasks.length,
    longTaskMs: round(longtasks.reduce((sum, task) => sum + task.duration, 0)),
    blockingMs: round(longtasks.reduce((sum, task) => sum + Math.max(0, task.duration - 50), 0)),
  };
}

/** Tap-to-next-frame times (ms) into p50, p95 and max. */
export function tapStats(taps) {
  return { taps: taps.length, p50: round(quantile(taps, 0.5)), p95: round(quantile(taps, 0.95)), max: round(Math.max(0, ...taps)) };
}

// ---------- Interleaved taps (battle-perf.mjs --ab) ----------
// The median of 5 taps from one run swings by a third from run to run on the same build (#279: 73.4 vs 52.7 ms), more
// than the 15% the check allows. The tap check therefore takes many taps from base and head interleaved on one runner,
// and fails only when the head is both more than the tolerance slower (by the median shift) and slower beyond this
// job's own noise (Mann-Whitney).

/** The standard normal's upper tail, P(Z > z) (Abramowitz and Stegun 7.1.26: error under 1.5e-7). */
export function normalUpperTail(z) {
  const x = Math.abs(z) / Math.SQRT2;
  const t = 1 / (1 + 0.3275911 * x);
  const erf = 1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
  return z >= 0 ? (1 - erf) / 2 : (1 + erf) / 2;
}

/**
 * Mann-Whitney U, one-sided: the chance of `head` looking at least this much slower than `base` if both came from the
 * same build. Normal approximation with the tie correction and a continuity correction (sound from about 20 a side).
 */
export function slowerPValue(base, head) {
  const pooled = [...base.map((value) => ({ value, head: false })), ...head.map((value) => ({ value, head: true }))].sort((a, b) => a.value - b.value);
  let headRanks = 0, ties = 0;
  for (let start = 0; start < pooled.length;) {
    let end = start;
    while (end + 1 < pooled.length && pooled[end + 1].value === pooled[start].value) end += 1;
    const rank = (start + end) / 2 + 1, size = end - start + 1;
    for (let index = start; index <= end; index += 1) if (pooled[index].head) headRanks += rank;
    ties += size ** 3 - size;
    start = end + 1;
  }
  const n1 = base.length, n2 = head.length, total = n1 + n2;
  const u = headRanks - (n2 * (n2 + 1)) / 2;
  const variance = ((n1 * n2) / 12) * (total + 1 - ties / (total * (total - 1)));
  if (!(variance > 0)) return 1;
  return normalUpperTail((u - (n1 * n2) / 2 - 0.5) / Math.sqrt(variance));
}

/** The middle value, averaging the two middle ones for an even count; null for none. */
export function median(values) {
  if (!values.length) return null;
  const sorted = [...values].sort((a, b) => a - b), middle = sorted.length / 2;
  return sorted.length % 2 ? sorted[Math.floor(middle)] : (sorted[middle - 1] + sorted[middle]) / 2;
}

/**
 * How much slower `head` is than `base`, as Mann-Whitney's own estimate (Hodges-Lehmann): the median of every
 * head-minus-base difference. Far steadier than the difference of the two medians on taps that land on frame steps.
 */
export const medianShift = (base, head) => median(base.flatMap((was) => head.map((now) => now - was)));

/** The tap check's least taps a side: fewer, and the test cannot tell a slower build from a noisy run. */
export const MIN_TAPS_A_SIDE = 30;

/**
 * Base and head taps (ms, interleaved on one runner) into the tap check's verdict: each side's median, the change (the
 * median shift over the base's median), the one-sided p-value, and `worse` when the head is more than `tolerance`
 * slower AND p < `alpha`. Too few taps on a side is reported, never failed.
 */
export function tapVerdict(base, head, { tolerance = 0.15, alpha = 0.01, minTaps = MIN_TAPS_A_SIDE } = {}) {
  const was = round(median(base)), now = round(median(head));
  const enough = base.length >= minTaps && head.length >= minTaps;
  if (was == null || now == null) return { key: "tap p50", was, now, change: null, p: null, taps: [base.length, head.length], enough, worse: false };
  const change = median(base) ? medianShift(base, head) / median(base) : 0;
  const p = slowerPValue(base, head);
  return { key: "tap p50", was, now, change: round(change * 100), p: round(p, 4), taps: [base.length, head.length], enough, worse: enough && change > tolerance && p < alpha };
}

/**
 * The frame check on interleaved sessions (battle-perf.mjs --ab): each side's frame gaps from every session. A single
 * bout's p95 sits on a frame step (16.7 ms while under 5% of frames drop, 33.3 ms once a few more do), so one run's p95
 * flips on noise. It fails only when the head's frames are slower as a whole, beyond the job's noise (a one-sided
 * Mann-Whitney test over sessions: each session's mean frame gap is one sample, the sessions being the independent
 * runs; p < `alpha`), AND either the pooled p95 is more than `tolerance` worse or the pooled mean frame gap is at least
 * `meanFloor` slower (the p95 cannot rise from a base already on the 33.3 ms step). One unlucky session cannot fail it;
 * a cost on every frame does.
 */
export function frameVerdict(baseSessions, headSessions, { tolerance = 0.15, meanFloor = 0.1, alpha = 0.01, minSessions = 6 } = {}) {
  const was = quantile(baseSessions.flat(), 0.95), now = quantile(headSessions.flat(), 0.95);
  const sessions = [baseSessions.length, headSessions.length];
  const enough = sessions.every((count) => count >= minSessions);
  if (was == null || now == null) return { key: "p95 frame", was, now, change: null, meanChange: null, p: null, sessions, enough, worse: false };
  const meanGap = (frames) => frames.reduce((sum, gap) => sum + gap, 0) / Math.max(1, frames.length);
  const p = slowerPValue(baseSessions.map(meanGap), headSessions.map(meanGap));
  const change = was ? (now - was) / was : 0;
  const baseMean = meanGap(baseSessions.flat()), headMean = meanGap(headSessions.flat());
  const meanChange = baseMean ? (headMean - baseMean) / baseMean : 0;
  // Either the p95 rose past the tolerance or, where the p95 cannot move (a base already on the 33.3 ms step), the mean
  // frame gap is at least `meanFloor` slower (the lead's call on #322): both only with the evidence of the test.
  const worse = enough && p < alpha && (change > tolerance || meanChange >= meanFloor);
  return { key: "p95 frame", was: round(was), now: round(now), change: round(change * 100), meanWas: round(baseMean), meanNow: round(headMean), meanChange: round(meanChange * 100), p: round(p, 4), sessions, enough, worse };
}

/** The numbers the CI perf check guards (the phone profile): the bout's p95 frame time, and the tap's p50 to the next frame and to the paint that answers it. */
export const GUARDED = [
  { key: "p95 frame", read: (run) => run?.frames?.p95 },
  { key: "tap p50", read: (run) => run?.input?.p50 },
  { key: "tap response p50", read: (run) => run?.input?.response?.p50 },
];

/**
 * Compares two probe runs of the same profile (`before` the base, `after` the change): each guarded number, its change,
 * and whether it got worse by more than `tolerance` (0.15 = 15%). A number either run lacks is reported, never failed.
 * `skip`: keys judged elsewhere (the tap p50, by tapVerdict on interleaved taps).
 */
export function compareRuns(before, after, tolerance = 0.15, { skip = [] } = {}) {
  return GUARDED.filter(({ key }) => !skip.includes(key)).map(({ key, read }) => {
    const was = read(before), now = read(after);
    if (was == null || now == null) return { key, was, now, change: null, worse: false };
    const change = was ? (now - was) / was : 0;
    return { key, was, now, change: round(change * 100), worse: change > tolerance };
  });
}
