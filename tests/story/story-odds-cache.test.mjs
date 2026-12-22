// The Story odds cache (app/story/odds-cache.ts; lead, Dec 22): a measure is seeded and deterministic, so the same
// setup is never measured twice in a page load, the setups a screen still needs go to the worker in one batch, and a
// measure kept on the device under the same version (rules revision, build, seed set) serves at once after a reload,
// Quick-file included. A record of another version is dropped, so Quick-file waits for a fresh measure. One setup's
// failure fails only that setup; writes merge with what another tab stored; a Boss fight's profile is in the key.
import assert from "node:assert/strict";
import test from "node:test";
import { createOddsCache, queuePlace, quickFileBlock, STORED_ODDS_LIMIT } from "../../app/story/odds-cache.ts";
import { oddsKey } from "../../engine/story/odds.mjs";

const FIGHT = { kind: "fight", quickFile: { minOdds: 0.6 } };
const VERSION = "rules-7|build-a|1009.2003";
const odds = (win) => ({ win, hpLost: 3, runs: 8 });

/** A measuring stand-in: records each batch, and answers when told to (`fail` names setups that throw). */
function fakeWorker(winFor = () => 0.75, fail = new Set()) {
  const batches = [];
  const pending = [];
  const measure = (setups) => {
    batches.push(setups);
    const outcomes = new Promise((resolve) => pending.push(() => resolve(setups.map((setup) => (fail.has(setup) ? { error: `${setup} threw` } : odds(winFor(setup)))))));
    return setups.map((_, at) => outcomes.then((each) => each[at]));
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
  const cache = createOddsCache({ measure: worker.measure, version: VERSION });
  const ask = { key: "a", setup: "setup-a" };
  const [first] = cache.oddsOf([ask]);
  const [second] = cache.oddsOf([ask]);
  assert.equal(worker.batches.length, 1, "the second ask waits on the first measure");
  await worker.finish();
  assert.deepEqual(await first, await second);
  const [third] = cache.oddsOf([ask, ask]);
  assert.deepEqual(await third, odds(0.75));
  assert.equal(worker.batches.length, 1, "a measured setup is never measured again");
  assert.deepEqual(cache.known("a"), odds(0.75), "and is known at once");
});

test("the setups a screen still needs go to the worker in one batch (a level-up's options)", async () => {
  const worker = fakeWorker();
  const cache = createOddsCache({ measure: worker.measure, version: VERSION });
  cache.oddsOf([{ key: "before", setup: "before" }]);
  await worker.finish();
  cache.oddsOf(["before", "pick-1", "pick-2", "pick-3"].map((key) => ({ key, setup: key })));
  assert.deepEqual(worker.batches, [["before"], ["pick-1", "pick-2", "pick-3"]], "one batch, without the one already measured");
});

test("after a reload, a measure stored under the same version serves at once and opens Quick-file without a measure", async () => {
  const store = memoryStore();
  const first = fakeWorker();
  const cache = createOddsCache({ measure: first.measure, store, version: VERSION });
  assert.equal(quickFileBlock(FIGHT, cache.known("a"), false), "Measuring the odds…", "nothing known yet");
  cache.oddsOf([{ key: "a", setup: "a" }]);
  await first.finish();
  assert.equal(quickFileBlock(FIGHT, cache.known("a"), false), null, "known now, open at once");

  const reloaded = fakeWorker();
  const after = createOddsCache({ measure: reloaded.measure, store, version: VERSION });
  assert.deepEqual(after.known("a"), odds(0.75));
  assert.equal(quickFileBlock(FIGHT, after.known("a"), false), null);
  assert.deepEqual(await after.oddsOf([{ key: "a", setup: "a" }])[0], odds(0.75));
  assert.equal(reloaded.batches.length, 0, "a same-version measure is the measure a fresh one gives: none is made");
});

test("a new version (rules, build or seeds) drops what was stored: Quick-file waits for a fresh measure", async () => {
  const store = memoryStore();
  const first = fakeWorker();
  createOddsCache({ measure: first.measure, store, version: VERSION }).oddsOf([{ key: "a", setup: "a" }]);
  await first.finish();

  const deployed = fakeWorker(() => 0.5);
  const after = createOddsCache({ measure: deployed.measure, store, version: "rules-8|build-b|1009.2003" });
  assert.equal(after.known("a"), null, "the old version's measure is ignored");
  assert.equal(quickFileBlock(FIGHT, after.known("a"), false), "Measuring the odds…", "Quick-file waits");
  const [fresh] = after.oddsOf([{ key: "a", setup: "a" }]);
  assert.equal(deployed.batches.length, 1);
  await deployed.finish();
  assert.deepEqual(await fresh, odds(0.5));
  assert.equal(quickFileBlock(FIGHT, after.known("a"), false), "Needs 60% odds");
  assert.equal(JSON.parse(store.text).version, "rules-8|build-b|1009.2003", "the record is the new version's now");
  assert.deepEqual(Object.keys(JSON.parse(store.text).odds), ["a"], "with nothing of the old one");
});

test("one setup that fails in a batch fails alone; the others land", async () => {
  const worker = fakeWorker(() => 0.75, new Set(["pick-2"]));
  const cache = createOddsCache({ measure: worker.measure, version: VERSION });
  const [one, two, three] = cache.oddsOf(["pick-1", "pick-2", "pick-3"].map((key) => ({ key, setup: key })));
  await worker.finish();
  assert.deepEqual(await one, odds(0.75));
  await assert.rejects(two, /pick-2 threw/);
  assert.deepEqual(await three, odds(0.75));
  assert.equal(cache.known("pick-2"), null, "a failed setup is not kept");
});

test("a write merges with what another tab stored, keeps the latest 200, and skips malformed entries", async () => {
  const store = memoryStore(JSON.stringify({ version: VERSION, odds: { other: odds(0.4), broken: { win: 7 }, nothing: null } }));
  const worker = fakeWorker();
  const cache = createOddsCache({ measure: worker.measure, store, version: VERSION });
  assert.equal(cache.known("broken"), null, "a malformed entry is never served");
  // Another tab writes after this one loaded.
  store.text = JSON.stringify({ version: VERSION, odds: { ...JSON.parse(store.text).odds, later: odds(0.3) } });
  cache.oddsOf([{ key: "mine", setup: "mine" }]);
  await worker.finish();
  assert.deepEqual(Object.keys(JSON.parse(store.text).odds), ["other", "later", "mine"], "merged, malformed ones dropped");

  cache.oddsOf(Array.from({ length: STORED_ODDS_LIMIT + 5 }, (_, at) => ({ key: `k${at}`, setup: at })));
  await worker.finish();
  const kept = Object.keys(JSON.parse(store.text).odds);
  assert.equal(kept.length, STORED_ODDS_LIMIT);
  assert.equal(kept.at(-1), `k${STORED_ODDS_LIMIT + 4}`, "the newest stay");
});

test("a blocked or unreadable store only costs the device copy: the page load still measures and knows", async () => {
  const failures = [];
  const worker = fakeWorker();
  const cache = createOddsCache({ measure: worker.measure, version: VERSION, store: { read: () => "{not json", write: () => { throw new Error("blocked"); } }, onStoreFailure: (error) => failures.push(error.message) });
  assert.equal(cache.known("k1"), null);
  cache.oddsOf([{ key: "k1", setup: 1 }]);
  await worker.finish();
  assert.deepEqual(cache.known("k1"), odds(0.75));
  assert.ok(failures.length >= 2, "the unreadable record and the blocked write are both named");
});

test("Quick-file goes ahead of every waiting measure", () => {
  const waiting = [{ rank: "normal" }, { rank: "normal" }];
  assert.equal(queuePlace(waiting, "first"), 0);
  assert.equal(queuePlace([{ rank: "first" }, ...waiting], "first"), 1, "after an earlier Quick-file");
  assert.equal(queuePlace(waiting, "normal"), 2);
});

test("a Boss fight's profile, stage, encounter and corner are part of the odds key", () => {
  const base = { kind: "boss", protagonistId: "p", opponentId: "o", difficulty: "master", opponentHp: 40, seats: [{ hp: 20 }] };
  const boss = (changes) => oddsKey({ ...base, bossFight: { bossProfileId: "rm", stage: "rival", encounter: null, corner: ["a", "b"], ...changes } });
  assert.notEqual(oddsKey(base), boss({}));
  assert.notEqual(boss({}), boss({ stage: "final" }));
  assert.notEqual(boss({}), boss({ bossProfileId: "cfo" }));
  assert.notEqual(boss({}), boss({ encounter: "hearing" }));
  assert.notEqual(boss({}), boss({ corner: ["b", "a"] }));
  assert.equal(oddsKey(base), oddsKey({ ...base, seed: 99, scene: "x" }), "the seed and scene still are not");
});
