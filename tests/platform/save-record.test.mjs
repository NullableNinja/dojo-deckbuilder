// defineRecord (app/platform/save-record.ts) and one round trip per store moved onto it: the same key, the same bytes the
// hand-written store wrote, and the same value read back. Local records must be names that have shipped
// (tests/fixtures/shipped-save-records.json), so no store was renamed on the way.
import test from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { defineRecord } from "../../app/platform/save-record.ts";
import { SAVE_PREFIX } from "../../app/platform/save-manifest.ts";

const shipped = new Set(JSON.parse(readFileSync(new URL("../fixtures/shipped-save-records.json", import.meta.url), "utf8")).local);

function memoryStore(seed = {}) {
  const items = new Map(Object.entries(seed));
  return { getItem: (key) => items.get(key) ?? null, setItem: (key, value) => { items.set(key, String(value)); }, removeItem: (key) => { items.delete(key); }, items };
}
const blocked = { getItem() { throw new Error("blocked"); }, setItem() { throw new Error("blocked"); }, removeItem() { throw new Error("blocked"); } };

test("defineRecord: missing, unreadable and blocked records read as empty; writes report whether they were kept", () => {
  const record = defineRecord({ key: "k", version: 1, parse: (value) => (Array.isArray(value) ? value : null), empty: () => [] });
  const store = memoryStore();
  assert.deepEqual(record.read(store), []);
  assert.equal(record.peek(store), null);
  assert.equal(record.write(["a"], store), true);
  assert.equal(store.items.get("k"), '["a"]');
  assert.deepEqual(record.read(store), ["a"]);
  store.items.set("k", "{not json");
  assert.deepEqual(record.read(store), []);
  assert.deepEqual(record.read(blocked), []);
  assert.equal(record.write(["b"], blocked), false);
  assert.equal(record.write(["b"], null), false);
  assert.equal(record.clear(blocked), false);
  assert.deepEqual(record.update((list) => [...list, "c"], memoryStore({ k: '["a"]' })), ["a", "c"]);
});

test("defineRecord: migrate sees the stored value and the version before parse", () => {
  const seen = [];
  const record = defineRecord({ key: "k", version: 2, migrate: (value, version) => { seen.push(version); return typeof value === "number" ? { count: value } : value; }, parse: (value) => value, empty: () => ({ count: 0 }) });
  assert.deepEqual(record.read(memoryStore({ k: "3" })), { count: 3 });
  assert.deepEqual(seen, [2]);
});

/** Each migrated store: its record, a value, and the exact text the hand-written store wrote for it. */
async function stores() {
  const { soundRecord } = await import("../../app/ui/paper-foley.ts");
  const { kataRecord } = await import("../../app/learn/kata-progress.ts");
  const { fundamentalsRecord } = await import("../../app/learn/fundamentals-progress.ts");
  const { toursRecord } = await import("../../app/learn/tour/tour-progress.ts");
  const { seenPassedRecord } = await import("../../app/learn/fundamentals-file.ts");
  const { celebratedRecord } = await import("../../app/collection/series-celebration.ts");
  const { cosmeticsRecord } = await import("../../app/collection/cosmetics.ts");
  const { owedRecord, owedLevelRecord } = await import("../../app/collection/deferred-ceremony.ts");
  const { reprintsSeenRecord } = await import("../../app/cards/reprinted-cards-gate.ts");
  const { replaysRecord } = await import("../../app/replay/replay-archive.ts");
  const { pictureRecord } = await import("../../app/platform/picture-store.ts");
  const { ledgerRecord } = await import("../../app/forge/forge-ledger.ts");
  const { binderRecord, emptyBinder } = await import("../../app/forge/forge-binder.ts");
  const { readDraftFrom, writeDraftTo, parseDraft, draftRecord, VISIT_KEY } = await import("../../app/forge/forge-draft.ts");
  const { blankDesign } = await import("../../app/forge/card-forge.ts");
  const json = (value) => JSON.stringify(value);
  const desk = { design: blankDesign(), original: blankDesign(), openUid: null, fromShare: false };
  const draft = draftRecord(desk, "2026-12-12T00:00:00.000Z");
  const draftAt = (key) => ({ key: SAVE_PREFIX + key, write: (value, store) => writeDraftTo(store, value, key).ok, read: (store) => readDraftFrom(store, key) });
  return [
    { record: soundRecord, value: { enabled: false, volume: 0.25 }, text: json({ enabled: false, volume: 0.25 }), local: true },
    { record: kataRecord, value: { "kata-1": { attempts: 2, solvedAt: "2026-12-01", clean: false } }, text: json({ "kata-1": { attempts: 2, solvedAt: "2026-12-01", clean: false } }), local: true },
    { record: fundamentalsRecord, value: { version: 1, passed: { bob: "2026-12-01" }, attempts: { bob: 1 } }, text: json({ version: 1, passed: { bob: "2026-12-01" }, attempts: { bob: 1 } }), local: true },
    { record: toursRecord, value: { "first-match": { status: "completed", version: 2, runs: 1 } }, text: json({ "first-match": { status: "completed", version: 2, runs: 1 } }), local: true },
    { record: celebratedRecord, value: ["core", "street"], text: json(["core", "street"]), local: true },
    { record: cosmeticsRecord, value: { belt: "white", wornGrants: ["founder"] }, text: json({ belt: "white", wornGrants: ["founder"] }), local: true },
    { record: reprintsSeenRecord, value: { seen: true }, text: json({ seen: true }), local: true },
    { record: replaysRecord, value: [{ id: "m1", at: "2026-12-01", mode: "quick-duel", fighters: ["a", "b"], human: 0, winner: 0, rounds: 3, code: "x" }], text: json([{ id: "m1", at: "2026-12-01", mode: "quick-duel", fighters: ["a", "b"], human: 0, winner: 0, rounds: 3, code: "x" }]), local: true },
    { record: pictureRecord, value: { source: "sign-in" }, text: json({ source: "sign-in" }), local: true },
    { record: ledgerRecord, value: { v: 1, cards: {}, recorded: ["m1"] }, text: json({ v: 1, cards: {}, recorded: ["m1"] }), local: true },
    { record: binderRecord, value: emptyBinder(), text: json(emptyBinder()), local: true },
    { record: draftAt("paper-fu-forge-draft-v2"), value: draft, text: json(draft), expected: parseDraft(json(draft)), local: true },
    { record: draftAt(VISIT_KEY), value: draft, text: json(draft), expected: parseDraft(json(draft)), local: false },
    { record: seenPassedRecord, value: ["bob"], text: json(["bob"]), local: false },
    { record: owedRecord, value: { level: 4, rewards: [], unlocks: [] }, text: json({ level: 4, rewards: [], unlocks: [] }), local: false },
    { record: owedLevelRecord, value: 4, text: "4", local: false },
  ];
}

test("every migrated store keeps its key and writes the same bytes, and reads back what it wrote", async () => {
  for (const { record, value, text, expected = value, local } of await stores()) {
    assert.ok(record.key.startsWith(SAVE_PREFIX), `${record.key} is under the save prefix`);
    if (local) assert.ok(shipped.has(record.key.slice(SAVE_PREFIX.length)), `${record.key} is a shipped record name`);
    const store = memoryStore();
    assert.equal(record.write(value, store), true, `${record.key} writes`);
    assert.equal(store.items.get(record.key), text, `${record.key} writes the same bytes as before`);
    assert.deepEqual(record.read(store), expected, `${record.key} reads back`);
    assert.doesNotThrow(() => record.read(blocked), `${record.key} never throws on blocked storage`);
  }
});

test("the Forge binder still reads the v1 list when no v3 record is kept", async () => {
  const { readBinderFrom, BINDER_V1_KEY } = await import("../../app/forge/forge-binder.ts");
  const binder = readBinderFrom(memoryStore({ [SAVE_PREFIX + BINDER_V1_KEY]: "[]" }));
  assert.equal(binder.v, 3);
  assert.deepEqual(binder.designs, []);
});

test("no app module outside app/platform touches window.localStorage", () => {
  const offenders = [];
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) { if (path !== join("app", "platform")) walk(path); }
      else if (/\.tsx?$/.test(entry.name) && /window\.localStorage/.test(readFileSync(path, "utf8"))) offenders.push(path);
    }
  };
  walk("app");
  assert.deepEqual(offenders, []);
});
