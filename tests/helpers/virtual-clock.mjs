// A clock a test moves by hand. Code that reads its timers from `window` (setTimeout, clearTimeout,
// requestAnimationFrame) gets this clock's, and only `advance(ms)` makes them fire: in due order, each one inside the
// test's own wrapper (React's act, say), so what a test sees never depends on how busy the machine is.

/** Frames tick at 60 per second of virtual time; a frame at 0ms that asks for the next frame would never let time pass. */
const FRAME_MS = 16;
/** More firings than this in one advance is a timer rescheduling itself at 0ms forever: fail loudly instead of hanging. */
const MAX_FIRINGS = 100_000;

export function virtualClock() {
  let now = 0;
  let lastId = 0;
  const pending = new Map();

  const setTimeout = (callback, ms = 0, ...args) => {
    lastId += 1;
    pending.set(lastId, { id: lastId, at: now + Math.max(0, Number(ms) || 0), fire: () => callback(...args) });
    return lastId;
  };
  const clearTimeout = (id) => { pending.delete(id); };
  /** The earliest timer due by `deadline`, oldest first among equals (the order a browser keeps). */
  const nextDue = (deadline) => {
    let first = null;
    for (const timer of pending.values()) if (timer.at <= deadline && (!first || timer.at < first.at)) first = timer;
    return first;
  };

  /** Moves time forward `ms`, firing every timer that falls due on the way through `run` (which may return a promise). */
  async function advance(ms, run = (fire) => fire()) {
    const deadline = now + ms;
    for (let firings = 0, timer = nextDue(deadline); timer; timer = nextDue(deadline)) {
      if ((firings += 1) > MAX_FIRINGS) throw new Error(`virtual clock: over ${MAX_FIRINGS} timers fired in one advance of ${ms}ms`);
      pending.delete(timer.id);
      now = timer.at;
      await run(timer.fire);
    }
    now = deadline;
  }

  return {
    window: { setTimeout, clearTimeout, requestAnimationFrame: (callback) => setTimeout(() => callback(now), FRAME_MS), cancelAnimationFrame: clearTimeout },
    advance,
    /** How many timers are still waiting: none once everything that set one has been torn down. */
    get pending() { return pending.size; },
  };
}
