// Optional storage writes (tryWrite and tryRemove in app/platform/save-store.ts): a blocked or missing store reports
// false instead of throwing, so callers that only remember a convenience need no try/catch of their own.
import assert from "node:assert/strict";
import test from "node:test";
import { tryRemove, tryWrite } from "../../app/platform/save-store.ts";

const memory = () => {
  const items = new Map();
  return { items, setItem: (key, value) => items.set(key, value), removeItem: (key) => items.delete(key) };
};
const blocked = {
  setItem() { throw new DOMException("quota", "QuotaExceededError"); },
  removeItem() { throw new DOMException("denied", "SecurityError"); },
};

test("tryWrite writes and reports true on a working store", () => {
  const store = memory();
  assert.equal(tryWrite(store, "k", "v"), true);
  assert.equal(store.items.get("k"), "v");
});

test("tryRemove removes and reports true on a working store", () => {
  const store = memory();
  store.setItem("k", "v");
  assert.equal(tryRemove(store, "k"), true);
  assert.equal(store.items.has("k"), false);
});

test("a blocked store reports false and never throws", () => {
  assert.equal(tryWrite(blocked, "k", "v"), false);
  assert.equal(tryRemove(blocked, "k"), false);
});

test("no store at all reports false", () => {
  assert.equal(tryWrite(null, "k", "v"), false);
  assert.equal(tryRemove(undefined, "k"), false);
});
