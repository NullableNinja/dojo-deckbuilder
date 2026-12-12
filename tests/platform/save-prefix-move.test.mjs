// The prefix move (repository move, Dec 12): every `dojo-deckbuilder-v2:*` record is copied to `paper-fu:*` once, nothing
// is lost or removed, a second start changes nothing, and the cloud save is the same as before the move.
import test from "node:test";
import assert from "node:assert/strict";
import { exportableRecords, listRecords, moveSavePrefix, readStamps, resetSaveBackends, runSaveMigrations, saveKey, saveStorage, setSaveBackend } from "../../app/platform/save-store.ts";
import { LEGACY_SAVE_PREFIX, SAVE_PREFIX, SAVE_RECORDS } from "../../app/platform/save-manifest.ts";
import { cloudSaveOf } from "../../app/platform/cloud-sync.ts";
import { SAGA_KEY, ARCHIVE_KEY } from "../../engine/story/saga.mjs";

function fakeStorage(entries = {}) {
  const data = new Map(Object.entries(entries));
  return { get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => { data.set(key, String(value)); }, removeItem: (key) => { data.delete(key); }, data };
}

// A veteran device: every record the manifest lists, under the old prefix, with change times and fingerprints, the
// save format already at the newest number, and records of the classic game (bare names) on the same origin.
function veteranDevice() {
  const names = SAVE_RECORDS.filter((spec) => spec.area === "local" && !spec.family).map((spec) => spec.name)
    .filter((name) => !["save-stamps", "save-prints", "save-format", "save-prefix-moved"].includes(name));
  const entries = Object.fromEntries(names.map((name) => [`${LEGACY_SAVE_PREFIX}${name}`, JSON.stringify({ veteran: name })]));
  entries[`${LEGACY_SAVE_PREFIX}auto-style.agent-1`] = "combo-hunter";
  entries[`${LEGACY_SAVE_PREFIX}save-stamps`] = JSON.stringify({ "paper-fu-career-v1": "2026-12-01T00:00:00.000Z", "paper-fu-theme": "2026-12-02T00:00:00.000Z" });
  entries[`${LEGACY_SAVE_PREFIX}save-prints`] = JSON.stringify({ "paper-fu-career-v1": "x.y" });
  entries[`${LEGACY_SAVE_PREFIX}save-format`] = "2";
  entries["paper-fu-career-v1"] = "classic career"; // the classic game's own record: never touched
  entries["paper-fu-theme"] = "dark";
  return { device: fakeStorage(entries), names: [...names, "auto-style.agent-1", "save-stamps", "save-prints", "save-format"] };
}
test.afterEach(() => resetSaveBackends());

test("the new prefix is not the classic game's and not a dojo-deckbuilder prefix", () => {
  assert.equal(SAVE_PREFIX, "paper-fu:");
  assert.ok(!SAVE_PREFIX.startsWith("dojo-deckbuilder"));
  assert.equal(saveKey("paper-fu-kata-v1"), "paper-fu:paper-fu-kata-v1");
  assert.ok(SAGA_KEY.startsWith(SAVE_PREFIX) && ARCHIVE_KEY.startsWith(SAVE_PREFIX), "the engine's Story keys use the same prefix");
});

test("a veteran save moves once: every record copied, nothing lost, old records kept, classic records untouched", () => {
  const { device, names } = veteranDevice();
  const before = new Map(device.data);
  setSaveBackend("local", () => device);
  assert.equal(runSaveMigrations(device), 2, "the format number moved with the rest, so no migration runs again");
  for (const name of names) {
    assert.equal(device.getItem(saveKey(name)), before.get(`${LEGACY_SAVE_PREFIX}${name}`), `${name} copied`);
  }
  for (const [key, value] of before) assert.equal(device.getItem(key), value, `${key} kept as it was`);
  assert.equal(device.getItem("paper-fu:save-prefix-moved"), "1");
  assert.deepEqual(readStamps(device), JSON.parse(before.get(`${LEGACY_SAVE_PREFIX}save-stamps`)), "change times moved with the records");
  assert.equal(saveStorage.getItem(saveKey("paper-fu-career-v1")), JSON.stringify({ veteran: "paper-fu-career-v1" }));
  assert.ok(!Object.keys(listRecords(device)).some((name) => name.includes(":")), "record names carry no prefix");
});

test("the second start is a no-op, and a record removed after the move stays removed", () => {
  const { device } = veteranDevice();
  runSaveMigrations(device);
  const once = new Map(device.data);
  runSaveMigrations(device);
  assert.deepEqual(device.data, once, "nothing changes on the second load");
  setSaveBackend("local", () => device);
  saveStorage.removeItem(saveKey("paper-fu-replays-v1"));
  assert.equal(saveStorage.getItem(saveKey("paper-fu-replays-v1")), null, "no fallback to the old copy after the move");
  assert.deepEqual(moveSavePrefix(device), [], "the move never runs again");
  assert.equal(device.getItem(saveKey("paper-fu-replays-v1")), null);
});

test("a record already under the new prefix is never overwritten", () => {
  const device = fakeStorage({ "dojo-deckbuilder-v2:paper-fu-kata-v1": "old", "paper-fu:paper-fu-kata-v1": "new", "dojo-deckbuilder-v2:paper-fu-daily-v1": "daily" });
  assert.deepEqual(moveSavePrefix(device), ["paper-fu-daily-v1"]);
  assert.equal(device.getItem("paper-fu:paper-fu-kata-v1"), "new");
});

test("a move that fails part-way is finished on the next start; reads fall back to the old copy meanwhile", () => {
  const device = fakeStorage({ "dojo-deckbuilder-v2:paper-fu-kata-v1": "kata", "dojo-deckbuilder-v2:paper-fu-daily-v1": "daily" });
  const setItem = device.setItem;
  let writes = 0;
  device.setItem = (key, value) => { if (++writes > 1) throw new Error("QuotaExceededError"); setItem(key, value); };
  assert.deepEqual(moveSavePrefix(device), []);
  assert.equal(device.getItem("paper-fu:save-prefix-moved"), null, "not marked: tried again next start");
  setSaveBackend("local", () => device);
  assert.equal(saveStorage.getItem(saveKey("paper-fu-daily-v1")), "daily", "the old copy is read until the move finishes");
  device.setItem = setItem;
  moveSavePrefix(device);
  assert.equal(device.getItem("paper-fu:paper-fu-daily-v1"), "daily");
  assert.equal(device.getItem("paper-fu:paper-fu-kata-v1"), "kata");
  assert.equal(device.getItem("paper-fu:save-prefix-moved"), "1");
});

test("the cloud save and the save file are the same before and after the move", () => {
  const { device } = veteranDevice();
  // The same device as an earlier build saw it: the old prefix stripped.
  const asBefore = fakeStorage(Object.fromEntries([...device.data].filter(([key]) => key.startsWith(LEGACY_SAVE_PREFIX)).map(([key, value]) => [`${SAVE_PREFIX}${key.slice(LEGACY_SAVE_PREFIX.length)}`, value])));
  const now = new Date("2026-12-12T00:00:00Z");
  const expected = cloudSaveOf(listRecords(asBefore), readStamps(asBefore), now);
  runSaveMigrations(device);
  assert.deepEqual(cloudSaveOf(listRecords(device), readStamps(device), now), expected);
  assert.ok(Object.keys(expected.keys).length > 10, "the veteran's synced records travel");
  assert.ok(Object.keys(expected.keys).every((name) => !name.includes(":")), "cloud record names have no prefix");
  assert.deepEqual(exportableRecords(device), exportableRecords(asBefore), "the save file carries exactly the same records");
});
