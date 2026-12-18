// Saved progress this build can't read is never written over without a trace (the silent-unreadable sweep, finding 16
// and the shared guard for 4, 6, 7 and 8): a record built on defineRecord keeps an unreadable stored text aside before
// it writes, tells the player once, and leaves readable or empty records alone.
import assert from "node:assert/strict";
import test from "node:test";
import { defineRecord } from "../../app/platform/save-record.ts";
import { acknowledgeKept, keptThisVisit, onKeptAside, UNREADABLE_KEY } from "../../app/platform/unreadable-saves.ts";

function store(entries = {}) {
  const map = new Map(Object.entries(entries));
  return { map, getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}
const KEY = "paper-fu:test-list-v1";
const list = defineRecord({ key: KEY, version: 1, label: "your postcard duels", parse: (value) => (Array.isArray(value) ? value : null), empty: () => [] });
const kept = (memory) => JSON.parse(memory.getItem(UNREADABLE_KEY) ?? "{}");

test("an unreadable stored record is kept aside, with its label, before it is written over", () => {
  acknowledgeKept();
  const memory = store({ [KEY]: "{\"duels\": [1, 2" });
  let told = 0;
  const stop = onKeptAside(() => { told += 1; });
  list.update((current) => [...current, "new"], memory);
  stop();
  assert.deepEqual(JSON.parse(memory.getItem(KEY)), ["new"], "the write still happens");
  assert.equal(kept(memory)[KEY].text, "{\"duels\": [1, 2", "the old text is kept");
  assert.equal(kept(memory)[KEY].label, "your postcard duels");
  assert.deepEqual(keptThisVisit().map((entry) => [entry.key, entry.label]), [[KEY, "your postcard duels"]]);
  assert.equal(told, 1, "the player is told once");
  list.update((current) => [...current, "again"], memory);
  assert.equal(keptThisVisit().length, 1, "a readable record written again is not kept twice");
});

test("a readable, missing or empty record is written as before, with nothing kept", () => {
  acknowledgeKept();
  for (const stored of [undefined, "[\"a\"]", "null", "", "{}"]) {
    const memory = store(stored === undefined ? {} : { [KEY]: stored });
    list.write(["b"], memory);
    assert.equal(memory.getItem(UNREADABLE_KEY), null, `stored ${JSON.stringify(stored)}`);
  }
  assert.deepEqual(keptThisVisit(), []);
});

test("the same unreadable text is kept once, and a store with no reads still writes", () => {
  acknowledgeKept();
  const memory = store({ [KEY]: "%%%" });
  list.write(["x"], memory);
  memory.setItem(KEY, "%%%");
  list.write(["y"], memory);
  assert.equal(keptThisVisit().length, 1);
  const writeOnly = { map: new Map(), setItem(key, value) { this.map.set(key, value); } };
  assert.equal(list.write(["z"], writeOnly), true);
});
