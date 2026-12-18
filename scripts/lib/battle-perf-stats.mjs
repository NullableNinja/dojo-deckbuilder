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

/** The numbers the CI perf check guards (the phone profile): the bout's p95 frame time, and the tap's p50 to the next frame and to the paint that answers it. */
export const GUARDED = [
  { key: "p95 frame", read: (run) => run?.frames?.p95 },
  { key: "tap p50", read: (run) => run?.input?.p50 },
  { key: "tap response p50", read: (run) => run?.input?.response?.p50 },
];

/**
 * Compares two probe runs of the same profile (`before` the base, `after` the change): each guarded number, its change,
 * and whether it got worse by more than `tolerance` (0.15 = 15%). A number either run lacks is reported, never failed.
 */
export function compareRuns(before, after, tolerance = 0.15) {
  return GUARDED.map(({ key, read }) => {
    const was = read(before), now = read(after);
    if (was == null || now == null) return { key, was, now, change: null, worse: false };
    const change = was ? (now - was) / was : 0;
    return { key, was, now, change: round(change * 100), worse: change > tolerance };
  });
}
