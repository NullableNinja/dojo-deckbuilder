// Career records on defineRecord (app/platform/save-record.ts): the away record and the Living Dojo save keep their
// keys and bytes, read a damaged or missing record as the empty one, and never throw on blocked storage.
import test from "node:test";
import assert from "node:assert/strict";
import { readAway } from "../../engine/economy/away.mjs";
import { AWAY_KEY, AWAY_RULES, markHere, readAwayRecord, setDrill } from "../../app/career/away.ts";
import { emptyLivingSave, parseLivingSave } from "../../app/career/living-dojo.ts";

const memoryStore = (seed = {}) => {
  const items = new Map(Object.entries(seed));
  return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => items.set(key, String(value)), removeItem: (key) => items.delete(key), items };
};
const blockedStore = () => ({ getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); }, removeItem() { throw new Error("blocked"); } });

test("the away record round-trips under its own key, as plain JSON", () => {
  const store = memoryStore();
  markHere({ storage: store, now: () => 1_000 });
  setDrill("F1", { storage: store });
  const stored = store.items.get(AWAY_KEY);
  const record = readAwayRecord(store);
  assert.equal(record.drill, "F1");
  assert.equal(stored, JSON.stringify(record), "same bytes: the stored text is the record's JSON");
});

test("a missing, damaged or blocked away record reads as the empty one", () => {
  const empty = readAway(null, AWAY_RULES.maxReports);
  assert.deepEqual(readAwayRecord(memoryStore()), empty);
  assert.deepEqual(readAwayRecord(memoryStore({ [AWAY_KEY]: "{not json" })), readAway(null));
  assert.deepEqual(readAwayRecord(blockedStore()), readAway(null));
  assert.deepEqual(readAwayRecord(null), readAway(null));
  assert.doesNotThrow(() => setDrill("F1", { storage: blockedStore() }));
  assert.doesNotThrow(() => markHere({ storage: null, now: () => 1 }));
});

test("the Living Dojo save parses field by field and falls back to empty", () => {
  const save = { version: 1, campaigns: { F1: { nodes: ["a", 3, "b"], completedAt: "x", startedAt: 7 } }, seenPostCredits: ["F1", 2] };
  assert.deepEqual(parseLivingSave(JSON.stringify(save)), { version: 1, campaigns: { F1: { nodes: ["a", "b"], completedAt: "x", startedAt: "" } }, seenPostCredits: ["F1"] });
  for (const text of [null, "null", "{broken", JSON.stringify({ version: 2, campaigns: {} })]) assert.deepEqual(parseLivingSave(text), emptyLivingSave());
});
