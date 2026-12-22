// Story odds measured ahead (lead, Dec 22): while a throw waits to be kept, the bouts it can reach are measured at the
// back of the queue; a screen that asks for one brings that measure forward (never a second measure); once the move
// lands, what has not started is cancelled, which is not a failure. A measure still running after 20 s fails, its
// worker is stopped, and the next view may retry once.
import assert from "node:assert/strict";
import test from "node:test";
import { CANCELLED, createOddsCache } from "../../app/story/odds-cache.ts";
import { createWorkerPool, TIMED_OUT, WATCHDOG_MS } from "../../app/story/odds-pool.ts";
import { boutSetup, createChapterRun, reachableBouts, step } from "../../engine/story/chapter-run.mjs";
import { autoAction } from "../../engine/story/sim.mjs";
import { oddsKey } from "../../engine/story/odds.mjs";
import { measuredArcs, storyEnv } from "../../scripts/measure/story-credit-measure.mjs";

const VERSION = "test";
const odds = (win) => ({ win, hpLost: 2, runs: 8 });
const tick = () => new Promise((resolve) => setImmediate(resolve));

/** A measuring stand-in that answers when told: `fail` names setups whose measure fails with a given reason. */
function fakeMeasure(fail = new Map()) {
  const batches = [];
  const pending = [];
  const measure = (setups, options) => {
    batches.push({ setups, ...options });
    const outcomes = new Promise((resolve) => pending.push(() => resolve(setups.map((setup) => (fail.has(setup) ? { error: fail.get(setup) } : odds(0.7))))));
    return setups.map((_, at) => outcomes.then((each) => each[at]));
  };
  return { batches, measure, finish: async () => { while (pending.length) pending.shift()(); await tick(); } };
}

test("a screen asking for a setup measured ahead waits on that measure and brings it forward: never a second measure", async () => {
  const worker = fakeMeasure();
  const wanted = [];
  const cache = createOddsCache({ measure: worker.measure, version: VERSION, onWanted: (key) => wanted.push(key) });
  cache.oddsOf([{ key: "a", setup: "a" }, { key: "b", setup: "b" }], { ahead: true });
  assert.deepEqual(worker.batches.map(({ ahead, keys }) => ({ ahead, keys })), [{ ahead: true, keys: ["a", "b"] }]);
  const [shown] = cache.oddsOf([{ key: "a", setup: "a" }]);
  assert.equal(worker.batches.length, 1, "the screen's ask joins the measure made ahead");
  assert.deepEqual(wanted, ["a"], "and asks the queue to bring it forward");
  cache.oddsOf([{ key: "a", setup: "a" }]);
  assert.deepEqual(wanted, ["a"], "once");
  await worker.finish();
  assert.deepEqual(await shown, odds(0.7));
});

test("a measure cancelled when the move lands is not a failure: asked again, it is measured", async () => {
  const worker = fakeMeasure(new Map([["a", CANCELLED]]));
  const cache = createOddsCache({ measure: worker.measure, version: VERSION });
  const [ahead] = cache.oddsOf([{ key: "a", setup: "a" }], { ahead: true });
  await worker.finish();
  await assert.rejects(ahead, new RegExp(CANCELLED));
  for (let view = 0; view < 3; view += 1) cache.oddsOf([{ key: "a", setup: "a" }]);
  assert.equal(worker.batches.length, 2, "measured again once asked, cancellations not counted against it");
});

test("a setup whose measure fails is tried once more on the next view, then fails at once", async () => {
  const worker = fakeMeasure(new Map([["a", TIMED_OUT]]));
  const cache = createOddsCache({ measure: worker.measure, version: VERSION });
  const [first] = cache.oddsOf([{ key: "a", setup: "a" }]);
  await worker.finish();
  await assert.rejects(first, /unavailable right now/);
  const [second] = cache.oddsOf([{ key: "a", setup: "a" }]);
  assert.equal(worker.batches.length, 2, "the next view retries");
  await worker.finish();
  await assert.rejects(second);
  await assert.rejects(cache.oddsOf([{ key: "a", setup: "a" }])[0], /unavailable right now/);
  assert.equal(worker.batches.length, 2, "then no more measures this page load");
});

/** Workers that answer when told, and timers run by hand. */
function fakePool(size = 1) {
  const made = [];
  const timers = new Map();
  let next = 1;
  const spawn = () => { const worker = { sent: [], terminated: false, onmessage: null, onerror: null, postMessage(message) { this.sent.push(message); }, terminate() { this.terminated = true; } }; made.push(worker); return worker; };
  const setTimer = (run, ms) => { const id = next++; timers.set(id, { run, ms }); return id; };
  const clearTimer = (id) => timers.delete(id);
  const pool = createWorkerPool({ size, spawn, setTimer, clearTimer });
  const answer = (worker) => { const message = worker.sent.at(-1); worker.onmessage({ data: { id: message.id, result: message.job } }); };
  const fire = (ms) => { for (const [id, timer] of [...timers]) if (timer.ms === ms) { timers.delete(id); timer.run(); } };
  return { pool, made, answer, fire };
}

test("the queue: measures ahead wait behind a screen's, a screen's ask brings one forward, a landing cancels the rest", async () => {
  const { pool, made, answer } = fakePool(1);
  const running = pool.run({ job: "screen" }, "normal");
  const aheadA = pool.run({ job: "ahead-a" }, "ahead", "a");
  const aheadB = pool.run({ job: "ahead-b" }, "ahead", "b");
  const later = pool.run({ job: "later-screen" }, "normal");
  pool.promote("b", "normal");
  answer(made[0]);
  assert.equal(made[0].sent.at(-1).job, "later-screen", "screens first");
  answer(made[0]);
  assert.equal(made[0].sent.at(-1).job, "ahead-b", "then the one a screen brought forward");
  pool.cancel("ahead", CANCELLED);
  await assert.rejects(aheadA, new RegExp(CANCELLED), "the move landed: the one not started is cancelled");
  answer(made[0]);
  assert.deepEqual(await Promise.all([running, later, aheadB]), ["screen", "later-screen", "ahead-b"], "the running one finished");
});

test("the watchdog: a request still running after 20 s fails, its worker is stopped, and the queue moves on", async () => {
  const { pool, made, answer, fire } = fakePool(1);
  const stuck = pool.run({ job: "stuck" }, "normal");
  const next = pool.run({ job: "next" }, "normal");
  assert.equal(WATCHDOG_MS, 20_000);
  fire(WATCHDOG_MS);
  await assert.rejects(stuck, new RegExp(TIMED_OUT.replace(".", "\\.")));
  assert.equal(made[0].terminated, true, "the worker that hung is stopped");
  assert.equal(made.length, 2, "a new one takes the queue");
  answer(made[1]);
  assert.equal(await next, "next");
});

test("the bouts a throw can reach: dry runs only, and most bouts that follow a throw were among them", () => {
  const env = storyEnv();
  let followed = 0;
  let foreseen = 0;
  for (const arcId of measuredArcs()) for (const chapterId of env.pkg.arcs.get(arcId).chapters) {
    let run = createChapterRun(env, { arcId, chapterId, seed: 5 });
    let ahead = null;
    for (let guard = 0; guard < 3000 && run.status === "active"; guard += 1) {
      if (run.thrown && !run.queue.length) {
        const before = JSON.stringify(run);
        ahead = new Set(reachableBouts(env, run).map(oddsKey));
        assert.equal(JSON.stringify(run), before, "the run is never changed");
      } else assert.deepEqual(reachableBouts(env, run), [], "nothing is reachable without a throw to keep");
      const setup = boutSetup(env, run);
      if (setup && ahead) { followed += 1; foreseen += ahead.has(oddsKey(setup)) ? 1 : 0; ahead = null; }
      run = step(env, run, autoAction(env, run)).state;
    }
  }
  assert.ok(followed > 10, `${followed} bouts followed a throw`);
  assert.ok(foreseen / followed >= 0.75, `${foreseen} of ${followed} were measured ahead`);
});

test("a measure cancelled while another runs, then asked for by a screen, is measured for it (Codex on #473)", async () => {
  for (const sameTick of [false, true]) {
    const { pool, made } = fakePool(1);
    const outcomeOf = (error) => ({ error: error.message });
    const cache = createOddsCache({
      version: VERSION,
      measure: (setups, { ahead, keys }) => setups.map((setup, at) => pool.run({ job: "story-odds-seeds", setup }, ahead ? "ahead" : "normal", keys[at]).then(() => odds(0.6), outcomeOf)),
      onWanted: (key) => pool.promote(key, "normal"),
    });
    const answer = () => { const message = made.at(-1).sent.at(-1); made.at(-1).onmessage({ data: { id: message.id, result: [] } }); };
    cache.oddsOf([{ key: "A", setup: "A" }, { key: "B", setup: "B" }], { ahead: true });
    pool.cancel("ahead", CANCELLED);
    if (!sameTick) await tick();
    const [shown] = cache.oddsOf([{ key: "B", setup: "B" }]);
    await tick();
    answer();
    await tick();
    assert.equal(made.at(-1).sent.at(-1).setup, "B", `${sameTick ? "asked in the same tick" : "asked after"}: B is measured once A is done`);
    answer();
    assert.deepEqual(await shown, odds(0.6), "the bout card gets its odds, not 'unavailable'");
  }
});
