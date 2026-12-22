// The Story odds' worker pool (app/story/odds-pool.ts; lead, Dec 22): a bout's seeds are played side by side in
// min(2, cores − 1) workers (at least one; one under 4 GB of device memory), then tallied in seed order, so the odds are byte-identical to one worker
// playing every seed. The pool starts on first need, stops after 30 s idle, keeps Quick-file first, and replaces a
// worker that crashes.
import assert from "node:assert/strict";
import test from "node:test";
import { ODDS_SEEDS, boutOdds } from "../../engine/story/odds.mjs";
import { createWorkerPool, IDLE_MS, MOST_WORKERS, poolSize, SECOND_WORKER_MEMORY_GB, seedShares, tallyShares } from "../../app/story/odds-pool.ts";

const SETUP = { kind: "fight", seats: [{ hp: 25 }, { hp: 18 }] };
/** A stand-in bout: a seeded result per seed (wins and losses, varied HP), as playSagaBout would give. */
const play = ({ seed }) => ({ won: seed % 3 !== 0, hpAfter: 25 - (seed % 11) });

test("the pool is min(2, cores − 1) workers, never fewer than one, and one on a device short of memory", () => {
  assert.equal(MOST_WORKERS, 2);
  assert.deepEqual([undefined, 1, 2, 3, 4, 8, 16].map((cores) => poolSize(cores)), [1, 1, 1, 2, 2, 2, 2]);
  assert.equal(SECOND_WORKER_MEMORY_GB, 4);
  assert.deepEqual([0.5, 1, 2, 3].map((memory) => poolSize(8, memory)), [1, 1, 1, 1], "under 4 GB: one worker");
  assert.deepEqual([4, 8].map((memory) => poolSize(8, memory)), [2, 2]);
  assert.equal(poolSize(8, undefined), 2, "a browser that does not report memory goes by cores");
});

test("a bout's seeds tallied from shares are byte-identical to one worker playing them all, in any share count", () => {
  const whole = JSON.stringify(boutOdds(SETUP, play));
  for (const parts of [1, 2, 3, 4, 8, 9]) {
    const shares = seedShares(ODDS_SEEDS, parts);
    assert.deepEqual(shares.flat(), [...ODDS_SEEDS], `${parts} shares keep every seed once, in order`);
    // Shares finish in any order; each is a list of its own seeds' results.
    const results = shares.map((share) => share.map((seed) => play({ seed })));
    assert.equal(JSON.stringify(tallyShares(SETUP, ODDS_SEEDS, shares, results)), whole, `${parts} shares`);
  }
});

/** Workers that answer when told to, and record what they were sent. */
function fakeWorkers() {
  const made = [];
  const spawn = () => {
    const worker = { sent: [], terminated: false, onmessage: null, onerror: null, postMessage(message) { this.sent.push(message); }, terminate() { this.terminated = true; } };
    made.push(worker);
    return worker;
  };
  const answer = (worker) => { const message = worker.sent.at(-1); worker.onmessage({ data: { id: message.id, result: message.job } }); };
  return { made, spawn, answer };
}

/** Timers a test runs by hand. */
function handTimers() {
  const timers = new Map();
  let next = 1;
  return { setTimer: (run, ms) => { const id = next++; timers.set(id, { run, ms }); return id; }, clearTimer: (id) => timers.delete(id), pending: () => [...timers.values()], fire: () => { const all = [...timers.values()]; timers.clear(); all.forEach(({ run }) => run()); } };
}

test("the pool starts workers only as needed, keeps Quick-file first, and stops after 30 s with nothing to do", async () => {
  const workers = fakeWorkers();
  const timers = handTimers();
  const pool = createWorkerPool({ size: 2, spawn: workers.spawn, setTimer: timers.setTimer, clearTimer: timers.clearTimer });
  assert.equal(pool.running(), 0, "nothing started before the first request");
  const odds = [pool.run({ job: "odds-a" }, "normal"), pool.run({ job: "odds-b" }, "normal"), pool.run({ job: "odds-c" }, "normal")];
  const quick = pool.run({ job: "quick" }, "first");
  assert.equal(workers.made.length, 2, "two workers, no more");
  assert.deepEqual(workers.made.map((worker) => worker.sent.at(-1).job), ["odds-a", "odds-b"]);
  workers.answer(workers.made[0]);
  assert.equal(workers.made[0].sent.at(-1).job, "quick", "Quick-file goes ahead of the waiting odds");
  workers.answer(workers.made[0]);
  workers.answer(workers.made[1]);
  workers.answer(workers.made[0]);
  assert.deepEqual(await Promise.all([...odds, quick]), ["odds-a", "odds-b", "odds-c", "quick"]);
  assert.deepEqual(timers.pending().map(({ ms }) => ms), [IDLE_MS], "idle: one stop timer");
  assert.equal(IDLE_MS, 30_000);
  timers.fire();
  assert.equal(pool.running(), 0);
  assert.ok(workers.made.every((worker) => worker.terminated), "every worker stopped");
  const again = pool.run({ job: "later" }, "normal");
  assert.equal(workers.made.length, 3, "a new request starts a worker again");
  workers.answer(workers.made[2]);
  assert.equal(await again, "later");
});

test("a worker that crashes fails its own job only, and the queue moves on in a new worker", async () => {
  const workers = fakeWorkers();
  const timers = handTimers();
  const pool = createWorkerPool({ size: 1, spawn: workers.spawn, setTimer: timers.setTimer, clearTimer: timers.clearTimer });
  const lost = pool.run({ job: "lost" }, "normal");
  const next = pool.run({ job: "next" }, "normal");
  workers.made[0].onerror();
  await assert.rejects(lost, /stopped/);
  assert.equal(workers.made.length, 2);
  workers.answer(workers.made[1]);
  assert.equal(await next, "next");
});

test("on a real Story bout, the pool's shares tally to exactly what one worker measures", async () => {
  const { boutSetup, createChapterRun, step } = await import("../../engine/story/chapter-run.mjs");
  const { autoAction } = await import("../../engine/story/sim.mjs");
  const { measuredArcs, storyEnv } = await import("../../scripts/measure/story-credit-measure.mjs");
  const { playSagaBout } = await import("../../app/story/story-bout-play.ts");
  const { withEdition } = await import("../../app/play/editions.ts");
  const table = withEdition({ tempo: true, locations: true, balancedMarket: true, houseRules: [] }, "second-printing");
  const env = storyEnv();
  const arcId = measuredArcs()[0];
  let run = createChapterRun(env, { arcId, chapterId: env.pkg.arcs.get(arcId).chapters[0], seed: 7 });
  let setup = null;
  for (let guard = 0; guard < 400 && !setup && run.status === "active"; guard += 1) {
    setup = boutSetup(env, run);
    if (!setup) run = step(env, run, autoAction(env, run)).state;
  }
  assert.ok(setup, "the chapter deals a bout");
  // What the worker sends back for a share: each seed's { won, hpAfter } (app/mat/bout.worker.ts "story-odds-seeds").
  const playShare = (seeds) => seeds.map((seed) => { const { won, hpAfter } = playSagaBout({ ...setup, seed }, table); return { won, hpAfter }; });
  const shares = seedShares(ODDS_SEEDS, 2);
  const pooled = tallyShares(setup, ODDS_SEEDS, shares, shares.map(playShare));
  const single = boutOdds(setup, (seeded) => playSagaBout(seeded, table));
  assert.equal(JSON.stringify(pooled), JSON.stringify(single));
});
