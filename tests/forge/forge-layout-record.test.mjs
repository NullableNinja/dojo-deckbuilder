// The builder's layout preference (app/forge/forge-layout.ts readOnePage / writeOnePage) moved onto defineRecord:
// the same key and the same bare words ("page" / "steps", not JSON) the hand-written store wrote, read back the same.
import test from "node:test";
import assert from "node:assert/strict";

const items = new Map();
const memory = { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => { items.set(key, String(value)); }, removeItem: (key) => { items.delete(key); }, key: (index) => [...items.keys()][index] ?? null, get length() { return items.size; }, clear: () => items.clear() };
globalThis.window ??= /** @type {any} */ ({ localStorage: memory, sessionStorage: memory, addEventListener() {}, removeEventListener() {}, dispatchEvent() { return true; } });

const { readOnePage, writeOnePage } = await import("../../app/forge/forge-layout.ts");
const { saveKey } = await import("../../app/platform/save-store.ts");
const KEY = saveKey("paper-fu-forge-layout-v1");

test("the Forge layout preference keeps its key and its bare-word bytes", () => {
  items.clear();
  assert.equal(readOnePage(), false, "nothing stored: the five-step layout");
  writeOnePage(true);
  assert.equal(items.get(KEY), "page");
  assert.equal(readOnePage(), true);
  writeOnePage(false);
  assert.equal(items.get(KEY), "steps");
  assert.equal(readOnePage(), false);
  items.set(KEY, "something else");
  assert.equal(readOnePage(), false, "an unknown word reads as the five-step layout, as before");
});
