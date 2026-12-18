// A page file that failed to load is never cached as failed (P2-08): the next attempt loads it again, a retry tells the
// page to try, and a page opened again after a failure starts a fresh attempt.
import assert from "node:assert/strict";
import test from "node:test";
import { retryableImport } from "../../app/shell/retryable-import.ts";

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
});
