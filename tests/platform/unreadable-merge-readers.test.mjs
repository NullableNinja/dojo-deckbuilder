// A cloud merge or a loaded save file replacing a hand-written record keeps text this build can't read aside first,
// even at startup, before Story Mode or the Ladder has loaded (robustness, not migration). This file loads only what
// the startup merge loads (the save adapter and cloud sync), never the record modules or the keep-aside module itself.
import "../helpers/tsx-hooks.mjs";
import assert from "node:assert/strict";
import test from "node:test";

function area() {
  const data = new Map();
  return { data, get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) };
}
const memory = area();
globalThis.window ??= { localStorage: memory, sessionStorage: area(), location: { hash: "" }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {} };
const { applyRecords, saveKey, setSaveBackend } = await import("../../app/platform/save-store.ts");
setSaveBackend("local", () => memory);
await import("../../app/platform/cloud-sync.ts");

const CUT = "{\"cut\": [1, 2";
const stashOf = (name) => memory.getItem(saveKey(`paper-fu-unreadable-v1.${name}`));

/** Each hand-written record: a text this build can't read, and one it can. */
const RECORDS = {
  "paper-fu-cases-v1": [CUT, "{}"],
  "paper-fu-forge-workshop-v1": [JSON.stringify({ v: 99, grants: [] }), JSON.stringify({ v: 2, grants: [] })],
  "paper-fu-story-saga-v1": [JSON.stringify({ version: 9, arcs: {} }), JSON.stringify({ version: 2, arcs: {} })],
  "paper-fu-story-archive-v1": ["[\"not an archive\"]", "{}"],
  "paper-fu-field-test-v1": [JSON.stringify({ run: { version: 2 }, best: {} }), JSON.stringify({ run: null, best: {} })],
  "ddb-saved-teams": [CUT, "[]"],
  "paper-fu-postcards-v1": [CUT, "[]"],
  "paper-fu-banter-v1": [CUT, "{}"],
  "paper-fu-lost-and-found-v1": [JSON.stringify({ version: 2, salt: 5 }), JSON.stringify({ version: 1, salt: 5, claimed: null })],
  "filed-matches-v1": [CUT, "[]"],
  "finished-bouts-v1": [CUT, "[]"],
  "paper-fu-redos-v1": [CUT, "[]"],
  "auto-finished-v1": [JSON.stringify({ saved: { format: 9 } }), JSON.stringify({ saved: { format: 2, setup: {} } })],
  "ddb-engine-duel": [JSON.stringify({ format: 9 }), JSON.stringify({ format: 2, setup: {}, decisions: [] })],
};

test("the startup merge keeps every hand-written record aside before replacing one it can't read, with no record module loaded", () => {
  for (const [name, [unreadable, readable]] of Object.entries(RECORDS)) {
    memory.data.clear();
    memory.setItem(saveKey(name), unreadable);
    applyRecords({ [name]: readable });
    assert.equal(memory.getItem(saveKey(name)), readable, `${name}: the merge still lands`);
    assert.equal(stashOf(name), unreadable, `${name}: kept aside first`);
    memory.data.clear();
    memory.setItem(saveKey(name), readable);
    applyRecords({ [name]: readable });
    assert.equal(stashOf(name), null, `${name}: a readable record is replaced as before`);
  }
});

test("a progress record with no reader of its own is still kept when its text isn't JSON at all", () => {
  memory.data.clear();
  memory.setItem(saveKey("paper-fu-kata-v1"), CUT);
  applyRecords({ "paper-fu-kata-v1": "{}" });
  assert.equal(stashOf("paper-fu-kata-v1"), CUT);
});

test("a loaded save file keeps every exported hand-written record it replaces aside first", async () => {
  const { loadBundle } = await import("../../app/platform/profile-bundle.ts");
  const { isExported } = await import("../../app/platform/save-manifest.ts");
  const exported = Object.entries(RECORDS).filter(([name]) => isExported(name));
  assert.ok(exported.length >= 10, "most of them travel in a save file");
  memory.data.clear();
  for (const [name, [unreadable]] of exported) memory.setItem(saveKey(name), unreadable);
  await loadBundle({ format: "paper-fu-profile", version: 1, savedAt: "2026-12-14T09:00:00.000Z", keys: Object.fromEntries(exported.map(([name, [, readable]]) => [name, readable])) }, memory);
  for (const [name, [unreadable]] of exported) assert.equal(stashOf(name), unreadable, name);
});

test("the table's version numbers match their owners", async () => {
  const { STORY_SAGA_VERSION, WORKSHOP_VERSION } = await import("../../app/platform/record-readers.ts");
  const { SAGA_VERSION } = await import("../../engine/story/saga.mjs");
  const { REPRINTED } = await import("../../app/forge/workshop.ts");
  assert.deepEqual([STORY_SAGA_VERSION, WORKSHOP_VERSION], [SAGA_VERSION, REPRINTED]);
});

test("a read-only view of a record registers no reader of its own (the temp contract keeps one)", async () => {
  await import("../../app/ladder/hiring/temp-contract-record.ts");
  memory.data.clear();
  const later = JSON.stringify({ version: 3, contract: null });
  memory.setItem(saveKey("paper-fu-temp-contract-v1"), later);
  applyRecords({ "paper-fu-temp-contract-v1": JSON.stringify({ version: 1, contract: null }) });
  assert.equal(stashOf("paper-fu-temp-contract-v1"), null, "the view's version 1 never judged the record");
  await import("../../app/ladder/hiring/temp-contract-save.ts");
  memory.setItem(saveKey("paper-fu-temp-contract-v1"), later);
  applyRecords({ "paper-fu-temp-contract-v1": JSON.stringify({ version: 1, contract: null }) });
  assert.equal(stashOf("paper-fu-temp-contract-v1"), later, "the full record, once loaded, does");
});

test("a Living Dojo record whose campaigns aren't an object is unreadable", async () => {
  await import("../../app/career/living-dojo.ts");
  memory.data.clear();
  const odd = JSON.stringify({ version: 1, campaigns: "lost" });
  memory.setItem(saveKey("paper-fu-living-dojo-v1"), odd);
  applyRecords({ "paper-fu-living-dojo-v1": JSON.stringify({ version: 1, campaigns: {}, seenPostCredits: [] }) });
  assert.equal(stashOf("paper-fu-living-dojo-v1"), odd);
});

test("the preferences' stash is undone when the real write is refused", async () => {
  const { USER_PREFERENCES_STORAGE_KEY, readUserPreferences, writeUserPreferences } = await import("../../app/platform/user-preferences.ts");
  memory.data.clear();
  memory.setItem(USER_PREFERENCES_STORAGE_KEY, "[1]");
  const setItem = memory.setItem;
  memory.setItem = (key, value) => { if (key === USER_PREFERENCES_STORAGE_KEY) throw new Error("QuotaExceededError"); setItem(key, value); };
  try { writeUserPreferences({ ...readUserPreferences(), name: "Refused" }); } finally { memory.setItem = setItem; }
  assert.equal(memory.getItem(USER_PREFERENCES_STORAGE_KEY), "[1]", "the record is untouched");
  assert.equal(memory.getItem(saveKey("paper-fu-unreadable-v1.paper-fu-user-profile-v1")), null, "and no stash is left behind");
});
