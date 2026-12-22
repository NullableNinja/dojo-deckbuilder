// The Story odds cache (app/story/odds-cache.ts; lead, Dec 22): a measure is seeded and deterministic, so the same
// setup is never measured twice in a page load, the setups a screen still needs go to the worker in one batch, a
// measure kept on the device shows at once as approximate ("≈") after a reload, and Quick-file never waits for odds it
// already has, nor queues behind odds still being measured.
import assert from "node:assert/strict";
import test from "node:test";
import { createOddsCache, queuePlace, quickFileBlock, shownPercent, STORED_ODDS_LIMIT } from "../../app/story/odds-cache.ts";

const FIGHT = { kind: "fight", quickFile: { minOdds: 0.6 } };
const odds = (win) => ({ win, hpLost: 3, runs: 8 });

/** A measuring stand-in: records each batch, and answers when told to. */
function fakeWorker(winFor = () => 0.75) {
  const batches = [];
  const pending = [];
  const measure = (setups, options) => {
    batches.push({ setups, ...options });
    return new Promise((resolve) => pending.push(() => resolve(setups.map((setup) => odds(winFor(setup))))));
  };
  const finish = async () => { while (pending.length) pending.shift()(); await new Promise((resolve) => setImmediate(resolve)); };
  return { batches, measure, finish };
}

/** A device store in memory. */
function memoryStore(text = null) {
  const store = { text, read: () => store.text, write: (next) => { store.text = next; } };
  return store;
}

test("the same setup is measured once a page load: asked again while measuring, and after, it is not measured again", async () => {
  const worker = fakeWorker();
  const cache = createOddsCache({ measure: worker.measure });
  const ask = { key: "a", setup: "setup-a" };
  const [first] = cache.fresh([ask]);
  const [second] = cache.fresh([ask]);
  assert.equal(worker.batches.length, 1, "the second ask waits on the first measure");
  await worker.finish();
  assert.deepEqual(await first, await second);
  const [third] = cache.fresh([ask, ask]);
  assert.deepEqual(await third, odds(0.75));
  assert.equal(worker.batches.length, 1, "a measured setup is never measured again");
  assert.deepEqual(cache.known("a"), odds(0.75), "and is known at once, exact");
});

test("the setups a screen still needs go to the worker in one batch (a level-up's options)", async () => {
  const worker = fakeWorker();
  const cache = createOddsCache({ measure: worker.measure });
  cache.fresh([{ key: "before", setup: "before" }]);
  await worker.finish();
  cache.fresh(["before", "pick-1", "pick-2", "pick-3"].map((key) => ({ key, setup: key })));
  assert.equal(worker.batches.length, 2);
  assert.deepEqual(worker.batches[1].setups, ["pick-1", "pick-2", "pick-3"], "one batch, without the one already measured");
});

test("Quick-file never waits when a measure exists: this page load's, or a stored one shown as approximate", async () => {
  const worker = fakeWorker();
  const store = memoryStore();
  const cache = createOddsCache({ measure: worker.measure, store });
  assert.equal(quickFileBlock(FIGHT, cache.known("a"), false), "Measuring the odds…", "nothing known yet");
  cache.fresh([{ key: "a", setup: "a" }]);
  await worker.finish();
  assert.equal(quickFileBlock(FIGHT, cache.known("a"), false), null, "known now, open at once");

  // A reload: a new cache on the same device.
  const reloaded = fakeWorker(() => 0.5);
  const after = createOddsCache({ measure: reloaded.measure, store });
  const stored = after.known("a");
  assert.equal(stored.approximate, true);
  assert.equal(shownPercent(stored), "≈ 75%");
  assert.equal(quickFileBlock(FIGHT, stored, false), null, "the stored measure opens Quick-file at once");
  const [fresh] = after.fresh([{ key: "a", setup: "a" }]);
  assert.equal(reloaded.batches[0].behind, true, "the fresh measure waits behind the others");
  await reloaded.finish();
  assert.deepEqual(await fresh, odds(0.5));
  assert.deepEqual(after.known("a"), odds(0.5), "the fresh measure replaces the stored one");
  assert.equal(shownPercent(after.known("a")), "50%");
  assert.equal(quickFileBlock(FIGHT, after.known("a"), false), "Needs 60% odds");
});

test("Quick-file goes ahead of every waiting measure; a screen's odds go ahead of background re-measures", () => {
  const waiting = [{ rank: "normal" }, { rank: "normal" }, { rank: "behind" }];
  assert.equal(queuePlace(waiting, "first"), 0);
  assert.equal(queuePlace([{ rank: "first" }, ...waiting], "first"), 1, "after an earlier Quick-file");
  assert.equal(queuePlace(waiting, "normal"), 2, "after the screens' odds, before the re-measure");
  assert.equal(queuePlace(waiting, "behind"), 3);
});

test("the device keeps the latest measures, and a blocked or unreadable store only costs the memory", async () => {
  const worker = fakeWorker();
  const store = memoryStore();
  const cache = createOddsCache({ measure: worker.measure, store });
  cache.fresh(Array.from({ length: STORED_ODDS_LIMIT + 5 }, (_, at) => ({ key: `k${at}`, setup: at })));
  await worker.finish();
  const kept = Object.keys(JSON.parse(store.text).odds);
  assert.equal(kept.length, STORED_ODDS_LIMIT);
  assert.equal(kept[0], "k5", "the oldest go first");

  const failures = [];
  const broken = createOddsCache({ measure: worker.measure, store: { read: () => "{not json", write: () => { throw new Error("blocked"); } }, onStoreFailure: (error) => failures.push(error.message) });
  assert.equal(broken.known("k1"), null);
  broken.fresh([{ key: "k1", setup: 1 }]);
  await worker.finish();
  assert.deepEqual(broken.known("k1"), odds(0.75), "measured and known for the page load");
  assert.equal(failures.length, 2, "the unreadable record and the blocked write are both named");
});
