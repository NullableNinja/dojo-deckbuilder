// A page file that failed to load is never cached as failed (P2-08): the next attempt loads it again, a retry tells the
// page to try, a page opened again after a failure starts a fresh attempt, and so does a page left while it loaded.
import assert from "node:assert/strict";
import test from "node:test";
import { retryableImport } from "../../app/shell/retryable-import.ts";

/** A load the test settles by hand. */
const pending = () => {
  let calls = 0;
  const settle = [];
  const load = () => { calls += 1; return new Promise((resolve, reject) => settle.push({ resolve, reject })); };
  return { load, calls: () => calls, fail: (at) => settle[at].reject(new Error("offline")), pass: (at) => settle[at].resolve({ default: "page" }) };
};

const failOnce = () => {
  let calls = 0;
  const load = () => { calls += 1; return calls === 1 ? Promise.reject(new Error("offline")) : Promise.resolve({ default: "page" }); };
  return { load, calls: () => calls };
};

test("a load that fails once and then passes is loaded again, not cached as failed", async () => {
  const { load, calls } = failOnce();
  const source = retryableImport(load);
  await assert.rejects(source.get());
  assert.deepEqual(await source.get(), { default: "page" });
  assert.equal(calls(), 2);
  assert.equal(source.get(), source.get(), "a load in flight is shared");
});

test("retry bumps the version and tells every subscriber", () => {
  const source = retryableImport(() => Promise.resolve({ default: "page" }));
  let told = 0;
  const stop = source.subscribe(() => { told += 1; });
  const before = source.version();
  source.retry();
  assert.equal(source.version(), before + 1);
  assert.equal(told, 1);
  stop();
  source.retry();
  assert.equal(told, 1);
});

test("a page opened again starts afresh only after a failure", async () => {
  const { load } = failOnce();
  const source = retryableImport(load);
  const stop = source.subscribe(() => {}); // the failure is shown: the page that shows it is subscribed
  source.freshAfterFailure();
  assert.equal(source.version(), 0, "nothing failed yet");
  await assert.rejects(source.get());
  source.freshAfterFailure();
  assert.equal(source.version(), 1, "the failed version is left behind");
  source.freshAfterFailure();
  assert.equal(source.version(), 1, "and only once");
  await source.get();
  source.freshAfterFailure();
  assert.equal(source.version(), 1, "a page that loaded is kept");
  stop();
});

test("left while pending, failed later: the next visit loads afresh", async () => {
  const { load, calls, fail } = pending();
  const source = retryableImport(load);
  const first = source.get(); // the visit's render suspends on it, never commits, so it never subscribes
  fail(0);
  await assert.rejects(first);
  assert.equal(source.version(), 1, "the failure no one saw is left behind");
  source.get();
  assert.equal(calls(), 2, "the next visit tries again");
});

test("a render still waiting on the page shows the next failure instead of loading forever", async () => {
  const { load, calls, fail } = pending();
  const source = retryableImport(load);
  const first = source.get();
  fail(0);
  await assert.rejects(first);
  const second = source.get(); // the waiting render, pinged by the failure, renders version 1
  fail(1);
  await assert.rejects(second);
  assert.equal(source.version(), 1, "version 1's failure is kept for the render waiting on it");
  assert.equal(calls(), 2);
  source.subscribe(() => {})(); // that failure was shown, then left
  source.retry();
  const later = source.get(); // left while this one loads too
  fail(2);
  await assert.rejects(later);
  assert.equal(source.version(), 3, "once a failure was shown, the next unwatched one is left behind again");
});

test("a failure while a page watches keeps its version: the notice it shows retries in place", async () => {
  const { load, fail } = pending();
  const source = retryableImport(load);
  const stop = source.subscribe(() => {});
  const first = source.get();
  fail(0);
  await assert.rejects(first);
  assert.equal(source.version(), 0);
  stop();
});

test("only a version made by retry() counts as trying again in place", async () => {
  const { load, fail } = pending();
  const source = retryableImport(load);
  assert.equal(source.startedByRetry(0), false, "the first load is not a retry");
  const first = source.get();
  fail(0);
  await assert.rejects(first);
  assert.equal(source.startedByRetry(source.version()), false, "nor is the fresh version a left page gets");
  source.retry();
  assert.equal(source.startedByRetry(source.version()), true);
});
