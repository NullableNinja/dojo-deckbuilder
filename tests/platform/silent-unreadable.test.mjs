// The silent-unreadable sweep (lead brief after #296): a save, replay code or launch this build can't read is never
// written over, deleted or dropped without a word. Each test drives one store or opening path from the sweep's list
// (docs/qa/bug-hunt-2026-12.md) and checks the player is told and the old text is kept.
import "../helpers/tsx-hooks.mjs";
import assert from "node:assert/strict";
import test from "node:test";

function area() {
  const data = new Map();
  return { data, get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) };
}
const memory = area();
const visit = area();
globalThis.window = { localStorage: memory, sessionStorage: visit, location: { hash: "" }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {} };
const { setSaveBackend, saveStorage } = await import("../../app/platform/save-store.ts");
setSaveBackend("local", () => memory);
setSaveBackend("visit", () => visit);
const { UNREADABLE_KEY, acknowledgeKept, keptThisVisit } = await import("../../app/platform/unreadable-saves.ts");
const { DUEL_SAVE_KEY } = await import("../../app/mat/auto-finished.ts");
const { updateDuelSave } = await import("../../app/mat/duel-save.ts");
const { openingSession } = await import("../../app/mat/use-match-session.ts");
const { commitSaga, readSaga } = await import("../../app/story/story-store.ts");
const { SAGA_KEY } = await import("../../engine/story/saga.mjs");
const { writeFieldTest } = await import("../../app/ladder/ladder-run.ts");
const { FIELD_TEST_KEY } = await import("../../app/ladder/ladder-status.ts");
const { peekLaunch, takeDroppedLaunch } = await import("../../app/play/launch-queue.ts");
const { loadBundle } = await import("../../app/platform/profile-bundle.ts");

const OPTIONS = { rulesVersion: "test", table: {}, difficulty: "certified" };
const keptText = (key) => JSON.parse(memory.getItem(UNREADABLE_KEY) ?? "{}")[key]?.text;
const reset = () => { memory.data.clear(); visit.data.clear(); acknowledgeKept(); };

test("the mat's own slot: a record that isn't a mat save, or a save from other rules, opens the notice and is kept (1, 2)", () => {
  reset();
  assert.deepEqual(openingSession("resume", OPTIONS, "{\"cut\": "), { session: null, notice: { kind: "unreadable", kept: true } });
  assert.deepEqual(openingSession("resume", OPTIONS, JSON.stringify({ format: 2, setup: { mode: "quick-duel", rulesVersion: "older" }, decisions: [] })), { session: null, notice: { kind: "unreadable", kept: true } });
  assert.deepEqual(openingSession("resume", OPTIONS, null), { session: null }, "an empty slot is just empty");
});

test("a result that can't be shown opens the notice instead of bouncing (10)", () => {
  reset();
  const launch = { mode: "quick-duel", fighterId: "A", opponentId: "B", seed: 1, table: {}, difficulty: "certified", resultOnly: true };
  assert.deepEqual(openingSession(launch, OPTIONS, null), { session: null, notice: { kind: "unreadable", kept: false } });
});

test("a new match never replaces an unreadable slot without keeping it aside (3)", () => {
  reset();
  memory.setItem(DUEL_SAVE_KEY, "{\"format\": 3, \"setup\": {}}");
  assert.ok(updateDuelSave("{\"format\": 3, \"setup\": {}}", JSON.stringify({ format: 2, setup: {}, decisions: [] }), saveStorage));
  assert.equal(keptText(DUEL_SAVE_KEY), "{\"format\": 3, \"setup\": {}}");
  assert.deepEqual(keptThisVisit().map((entry) => entry.label), ["a saved match"]);
});

test("Story Mode: a Saga this build can't read is kept aside before the next write (4, 5)", () => {
  for (const unreadable of ["{\"version\": 3, \"arcs\": {}}", "not json", JSON.stringify({ version: 2, run: { arcId: "x" } })]) {
    reset();
    memory.setItem(SAGA_KEY, unreadable);
    assert.ok(commitSaga((saga) => saga, saveStorage));
    assert.equal(keptText(SAGA_KEY), unreadable, unreadable);
    assert.deepEqual(keptThisVisit().map((entry) => entry.label), ["your Story Mode progress"]);
  }
  reset();
  commitSaga((saga) => saga, saveStorage);
  commitSaga((saga) => saga, saveStorage);
  assert.equal(memory.getItem(UNREADABLE_KEY), null, "a readable Saga is written as before");
  assert.equal(readSaga(saveStorage).version, 2);
});

test("the Ladder: a record that isn't JSON is kept aside before the next write wipes its bests (6)", () => {
  reset();
  memory.setItem(FIELD_TEST_KEY, "{\"best\": {\"floors\": 9");
  writeFieldTest(null);
  assert.equal(keptText(FIELD_TEST_KEY), "{\"best\": {\"floors\": 9");
  assert.deepEqual(keptThisVisit().map((entry) => entry.label), ["your Corporate Ladder record"]);
});

test("a queued launch this build can't read is dropped once, and Play is told (9)", () => {
  reset();
  visit.setItem("paper-fu:paper-fu-launch-v1", JSON.stringify({ fighterId: "nobody", seed: 1, table: {}, difficulty: "certified", event: { kind: "case" } }));
  assert.equal(peekLaunch(), null);
  assert.equal(takeDroppedLaunch()?.title, "That match couldn't be opened");
  assert.equal(takeDroppedLaunch(), null, "told once");
});

test("a save file whose career can't be read is refused whole, with nothing written (17)", async () => {
  const target = area();
  target.setItem("paper-fu:paper-fu-kata-v1", "mine");
  const bundle = { format: "paper-fu-profile", version: 1, savedAt: "2026-12-18T00:00:00Z", keys: { "paper-fu-career-v1": "{\"checksum\": 1, \"data\": {}}", "paper-fu-kata-v1": "theirs" } };
  await assert.rejects(loadBundle(bundle, target), /career in that save can't be read/);
  assert.equal(target.getItem("paper-fu:paper-fu-kata-v1"), "mine");
});
