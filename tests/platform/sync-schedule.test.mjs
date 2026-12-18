// Cloud sync after a change waits for the saves to settle, but never past a ceiling: an auto-continue chain that saves
// every second still syncs, and a page being hidden or closed flushes what waits.
import assert from "node:assert/strict";
import test from "node:test";
import { createSyncSchedule } from "../../app/platform/sync-schedule.ts";

function fakeClock() {
  let now = 0; const timers = new Map(); let next = 1;
  return {
    timers: { now: () => now, setTimer: (run, ms) => { timers.set(next, { run, at: now + ms }); return next++; }, clearTimer: (id) => timers.delete(id) },
    advance(ms) { const until = now + ms; for (;;) { const due = [...timers].filter(([, t]) => t.at <= until).sort((a, b) => a[1].at - b[1].at)[0]; if (!due) break; now = due[1].at; timers.delete(due[0]); due[1].run(); } now = until; },
  };
}

test("a steady stream of saves still syncs by the max wait", () => {
  const clock = fakeClock(); let runs = 0;
  const schedule = createSyncSchedule(() => { runs += 1; }, { wait: 20_000, maxWait: 90_000 }, clock.timers);
  for (let second = 0; second < 89; second += 1) { schedule.schedule(); clock.advance(1_000); }
  assert.equal(runs, 0);
  schedule.schedule(); clock.advance(1_000);
  assert.equal(runs, 1, "synced at the ceiling, though saves never paused");
});

test("a lone save syncs after the wait; flush and cancel act on what waits", () => {
  const clock = fakeClock(); let runs = 0;
  const schedule = createSyncSchedule(() => { runs += 1; }, { wait: 20_000, maxWait: 90_000 }, clock.timers);
  schedule.schedule(); clock.advance(19_999); assert.equal(runs, 0); clock.advance(1); assert.equal(runs, 1);
  assert.equal(schedule.flush(), false, "nothing waits");
  schedule.schedule(); assert.equal(schedule.flush(), true); assert.equal(runs, 2);
  schedule.schedule(); schedule.cancel(); clock.advance(100_000); assert.equal(runs, 2);
});
