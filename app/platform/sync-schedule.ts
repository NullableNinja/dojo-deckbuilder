// When cloud sync runs after a change: a debounce with a ceiling. Each change pushes the run back by `wait`, but never
// past `maxWait` after the first change still waiting, so a stream of saves (an auto-continue chain files one every
// second) still syncs on time. `flush` runs a waiting sync at once (the page is being hidden or closed).
// Framework-free: the clock and timers come in, so Node tests drive it.

type Timers = { now: () => number; setTimer: (run: () => void, ms: number) => unknown; clearTimer: (handle: unknown) => void };

export function createSyncSchedule(run: () => void, { wait, maxWait }: { wait: number; maxWait: number }, timers: Timers) {
  let handle: unknown = null;
  let firstAt: number | null = null;
  const fire = () => { handle = null; firstAt = null; run(); };
  return {
    /** A change: sync `delay` from now (default `wait`), no later than `maxWait` after the first change waiting. */
    schedule(delay = wait) {
      const at = timers.now();
      firstAt ??= at;
      if (handle !== null) timers.clearTimer(handle);
      handle = timers.setTimer(fire, Math.max(0, Math.min(at + delay, firstAt + maxWait) - at));
    },
    /** Run a waiting sync now; nothing when none waits. */
    flush() {
      if (handle === null) return false;
      timers.clearTimer(handle);
      fire();
      return true;
    },
    /** Drop a waiting sync without running it (the device let go of the account). */
    cancel() { if (handle !== null) timers.clearTimer(handle); handle = null; firstAt = null; },
    pending: () => handle !== null,
  };
}
