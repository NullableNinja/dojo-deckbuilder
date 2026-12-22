// The browser checks' pool and waits (scripts/check/check-pool.mjs, check-waits.mjs): every case runs once, at most
// `limit` at a time, results in order; a wait polls its condition to a limit; a phase that throws is filed by name.
import test from "node:test";
import assert from "node:assert/strict";
import { inPool } from "../../scripts/check/check-pool.mjs";
import { filedOnThrow, until } from "../../scripts/check/check-waits.mjs";

test("every case runs once, at most `limit` at a time, results in order", async () => {
  let running = 0, most = 0;
  const ran = [];
  const results = await inPool([30, 5, 20, 1, 10], 2, async (ms, index) => {
    running += 1; most = Math.max(most, running); ran.push(index);
    await new Promise((done) => setTimeout(done, ms));
    running -= 1;
    return ms * 2;
  });
  assert.deepEqual(results, [60, 10, 40, 2, 20]);
  assert.deepEqual([...ran].sort(), [0, 1, 2, 3, 4]);
  assert.equal(most, 2);
});

test("an empty list runs nothing, and a failing case rejects", async () => {
  assert.deepEqual(await inPool([], 3, async () => { throw new Error("never"); }), []);
  await assert.rejects(inPool([1, 2], 2, async (item) => { if (item === 2) throw new Error("case 2"); return item; }), /case 2/);
});

const fakePage = { waitForTimeout: (ms) => new Promise((done) => setTimeout(done, ms)) };

test("until polls its condition and says whether it came true in time", async () => {
  let calls = 0;
  assert.equal(await until(fakePage, async () => (calls += 1) >= 3, 2_000), true);
  assert.equal(calls, 3);
  const started = Date.now();
  assert.equal(await until(fakePage, async () => false, 250), false, "a condition that never holds returns false at the limit");
  assert.ok(Date.now() - started < 1_000);
});

test("a phase that throws is filed by name and the rest still resolve", async () => {
  const failures = [];
  const results = await Promise.all([filedOnThrow(Promise.resolve(5), "fine", failures), filedOnThrow(Promise.reject(new Error("boom\nstack")), "broken", failures)]);
  assert.deepEqual(results, [5, 0]);
  assert.deepEqual(failures, ["broken: boom"]);
});
