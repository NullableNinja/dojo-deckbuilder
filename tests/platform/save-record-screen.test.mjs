// Records arriving from the cloud or a loaded save are checked before they are trusted (app/platform/record-screen.ts,
// docs/decisions/save-record-validation.md). For each kind of record that travels (the career, a mode's progress, a
// setting, a device record in a save file, the account's own record in the cloud) a record its own reader can't read is
// kept aside through the kept-aside path and never merged or loaded, while the rest of the save goes on; a save whose
// records all read comes through exactly as before; and a save whose records are not text, or too large, is refused whole.
import { memory, reset, visit } from "../helpers/unreadable-world.mjs";
import assert from "node:assert/strict";
import test from "node:test";
const { applyRecords, listRecords, readStamps, saveStorage, setSaveBackend, setSaveClock } = await import("../../app/platform/save-store.ts");
const { keptAsideWords, keptThisVisit, stashKeyFor } = await import("../../app/platform/unreadable-saves.ts");
const { saveKey } = await import("../../app/platform/save-manifest.ts");
const { RECORD_MAX_CHARS } = await import("../../app/platform/record-limits.ts");
const { cloudSaveOf, isCloudSave, mergeSaves, syncOnce } = await import("../../app/platform/cloud-sync.ts");
const { isBundle, loadBundle, previewBundle } = await import("../../app/platform/profile-bundle.ts");
const { CAREER_KEY, careerStore, createCareerStore, parseStoredRecord } = await import("../../app/career/career.ts");
const { cosmeticsRecord } = await import("../../app/collection/cosmetics.ts");
const { soundRecord } = await import("../../app/ui/paper-foley.ts");
const { packSeenRecord } = await import("../../app/collection/pack-seen.ts");
const { pictureRecord } = await import("../../app/platform/picture-store.ts");

const EARLY = "2026-12-01T00:00:00.000Z", LATE = "2026-12-10T00:00:00.000Z";
const nameOf = (key) => key.slice(saveKey("").length);
const told = () => keptThisVisit().map((entry) => [entry.key, entry.result, entry.outcome]);
/** "a progress record", "an account record". */
const aKind = (kind) => `${/^[aeiou]/.test(kind) ? "an" : "a"} ${kind}`;
const bundle = (keys) => ({ format: "paper-fu-profile", version: 1, savedAt: "2026-12-14T09:00:00.000Z", keys });

/** A career this build reads, as stored text (a fresh store writes one). */
function readableCareer() {
  const store = new Map();
  const storage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value)), removeItem: (key) => store.delete(key) };
  createCareerStore({ storage: () => storage }).get();
  return store.get(CAREER_KEY);
}

/**
 * One record of each kind: a copy its reader reads, and one it can't (cut short, or the wrong shape for that record).
 * `quiet`: a setting is kept aside without a note, as the kept-aside path keeps every setting.
 */
const KINDS = {
  career: { key: CAREER_KEY, good: readableCareer, bad: "{\"checksum\": \"0\", \"data\": {\"merit\": 9}}" },
  progress: { key: cosmeticsRecord.key, good: () => JSON.stringify({ equipped: { cardBack: "standard" } }), bad: "[\"a list where an object belongs\"]" },
  setting: { key: soundRecord.key, good: () => JSON.stringify({ enabled: false, volume: 0.4 }), bad: "{\"enabled\": fal", quiet: true },
  device: { key: packSeenRecord.key, good: () => JSON.stringify({ profileId: "p1", serial: 3 }), bad: JSON.stringify({ profileId: "p1", serial: "three" }) },
  account: { key: pictureRecord.key, good: () => JSON.stringify({ source: "sign-in" }), bad: "{\"source\": \"sign" },
};
const MERGED_KINDS = ["career", "progress", "setting", "account"]; // device records never travel to the cloud
const LOADED_KINDS = ["progress", "setting", "device"]; // the account's record never travels in a file; the career: below

/** This device as app/platform/cloud-runtime.ts gives it to the sync: the save adapter's records and change times. */
const thisDevice = { read: () => ({ records: listRecords(saveStorage), stamps: readStamps() }), apply: (records, stamps) => { applyRecords(records, stamps); } };

/** A cloud row as the database keeps it, and every save stored to it. */
function cloud(keys, stamps) {
  const db = { row: keys ? { save: { format: "paper-fu-profile", version: 1, savedAt: LATE, keys, stamps }, revision: 1, updatedAt: LATE } : null, stored: [] };
  return { db, async load() { return db.row && structuredClone(db.row); }, async store(save, expected) { db.stored.push(structuredClone(save)); db.row = { save, revision: expected + 1, updatedAt: LATE }; return { ok: true, row: structuredClone(db.row) }; } };
}

/** This device holding `records` (by key), each written at EARLY. */
function deviceHolds(records) {
  reset();
  setSaveClock(() => new Date(EARLY));
  for (const [key, text] of Object.entries(records)) saveStorage.setItem(key, text);
}

for (const kind of MERGED_KINDS) {
  test(`merge: a cloud copy of ${aKind(kind)} record its reader can't read is kept aside on this device and never merged; the rest of the save merges`, async () => {
    const { key, good, bad, quiet } = KINDS[kind];
    const mine = good();
    deviceHolds({ [key]: mine });
    const kata = JSON.stringify({ version: 1, solved: ["k1"] });
    const backend = cloud({ [nameOf(key)]: bad, "paper-fu-kata-v1": kata }, { [nameOf(key)]: LATE, "paper-fu-kata-v1": LATE });
    const result = await syncOnce(backend, thisDevice);
    assert.equal(result.status, "synced");
    assert.equal(memory.getItem(key), mine, "this device's copy is untouched");
    assert.equal(memory.getItem(stashKeyFor(key)), bad, "the cloud's copy is kept aside in the record's own stash");
    assert.deepEqual(told(), quiet ? [] : [[key, "kept", "kept-here"]], "the player is told, as for any kept-aside record (settings quietly)");
    assert.equal(memory.getItem("paper-fu:paper-fu-kata-v1"), kata, "the rest of the cloud save merged");
    assert.equal(backend.db.row.save.keys[nameOf(key)], mine, "the next upload holds the readable copy");
    assert.equal(backend.db.row.save.stamps[nameOf(key)], EARLY, "with its own change time, not the unread copy's");
  });

  test(`merge: ${aKind(kind)} record on this device its reader can't read is never uploaded; a readable cloud copy replaces it and it is kept aside`, async () => {
    const { key, good, bad } = KINDS[kind];
    deviceHolds({ [key]: bad });
    const empty = cloud(null);
    await syncOnce(empty, thisDevice);
    assert.equal(empty.db.row.save.keys[nameOf(key)], undefined, "not uploaded");
    assert.equal(memory.getItem(key), bad, "and not removed from this device");

    const theirs = good();
    deviceHolds({ [key]: bad });
    const backend = cloud({ [nameOf(key)]: theirs }, { [nameOf(key)]: EARLY });
    await syncOnce(backend, thisDevice);
    assert.equal(memory.getItem(stashKeyFor(key)), bad, "this device's copy is kept aside before it is replaced");
    if (kind === "career") assert.ok(parseStoredRecord(memory.getItem(key)), "the career store reads the cloud's career");
    else assert.equal(memory.getItem(key), theirs, "the cloud's readable copy takes its place");
  });
}

test("merge: a save whose records all read merges exactly as before, with nothing kept aside", async () => {
  const records = Object.fromEntries(MERGED_KINDS.map((kind) => [KINDS[kind].key, KINDS[kind].good()]));
  deviceHolds(records);
  const before = thisDevice.read();
  const remoteKeys = { [nameOf(KINDS.progress.key)]: JSON.stringify({ equipped: { cardBack: "foil" } }), [nameOf(KINDS.setting.key)]: JSON.stringify({ enabled: true, volume: 1 }) };
  const remoteStamps = { [nameOf(KINDS.progress.key)]: LATE, [nameOf(KINDS.setting.key)]: "2026-11-01T00:00:00.000Z" };
  const backend = cloud(remoteKeys, remoteStamps);
  const expected = mergeSaves(cloudSaveOf(before.records, before.stamps, new Date(LATE)), structuredClone(backend.db.row.save), new Date(LATE));
  await syncOnce(backend, thisDevice, { now: () => new Date(LATE) });
  assert.deepEqual(backend.db.stored, [expected], "the upload is byte for byte the merge of the two saves");
  assert.equal(memory.getItem(KINDS.progress.key), remoteKeys[nameOf(KINDS.progress.key)], "the newer cloud copy landed");
  assert.equal(memory.getItem(KINDS.setting.key), records[KINDS.setting.key], "the newer device copy stayed");
  assert.deepEqual(told(), []);
  assert.equal(Object.keys(listRecords(saveStorage)).some((name) => name.startsWith("paper-fu-unreadable-v1.")), false, "no stash");
});

for (const kind of LOADED_KINDS) {
  test(`load: ${aKind(kind)} record in a save file its reader can't read is kept aside, not loaded; the rest of the save loads`, async () => {
    const { key, good, bad, quiet } = KINDS[kind];
    const mine = good();
    deviceHolds({ [key]: mine });
    const kata = JSON.stringify({ version: 1, solved: ["k1"] });
    const file = bundle({ [nameOf(key)]: bad, "paper-fu-kata-v1": kata });
    assert.ok(isBundle(file), "the save itself is well formed");
    assert.equal(previewBundle(file, memory).groups.reduce((sum, group) => sum + group.added + group.replaced, 0), 1, "the preview lists only what will load");
    await loadBundle(file, memory);
    assert.equal(memory.getItem(key), mine, "this device's copy is untouched");
    assert.equal(memory.getItem(stashKeyFor(key)), bad, "the file's copy is kept aside in the record's own stash");
    assert.deepEqual(told(), quiet ? [] : [[key, "kept", "kept-here"]]);
    assert.equal(memory.getItem("paper-fu:paper-fu-kata-v1"), kata, "the rest of the save loaded");
  });
}

test("load: a save file whose career can't be read is still refused whole, and nothing is written", async () => {
  deviceHolds({});
  await assert.rejects(loadBundle(bundle({ [nameOf(CAREER_KEY)]: KINDS.career.bad, "paper-fu-kata-v1": "{}" }), memory), /career in that save can't be read/);
  assert.equal(memory.getItem("paper-fu:paper-fu-kata-v1"), null);
});

test("load: a save whose records all read lands byte for byte, with nothing kept aside", async () => {
  deviceHolds({});
  const keys = Object.fromEntries(LOADED_KINDS.map((kind) => [nameOf(KINDS[kind].key), KINDS[kind].good()]));
  await loadBundle(bundle(keys), memory);
  for (const [name, text] of Object.entries(keys)) assert.equal(memory.getItem(saveKey(name)), text, name);
  assert.deepEqual(told(), []);
  assert.equal([...memory.data.keys()].some((key) => key.includes("paper-fu-unreadable-v1.")), false, "no stash");
});

test("a save whose records are not text, or longer than one record may hold, is refused whole at load and at merge", async () => {
  const name = nameOf(KINDS.progress.key);
  for (const [why, value] of [["not text", { equipped: {} }], ["too large", `"${"x".repeat(RECORD_MAX_CHARS)}"`]]) {
    assert.equal(isBundle(bundle({ [name]: value })), false, `load: ${why}`);
    assert.equal(isCloudSave({ format: "paper-fu-profile", version: 1, savedAt: LATE, keys: { [name]: value }, stamps: {} }), false, `merge: ${why}`);
    deviceHolds({ [KINDS.progress.key]: KINDS.progress.good() });
    await assert.rejects(loadBundle(bundle({ [name]: value }), memory), /not a Dojo Deckbuilder save/);
    assert.equal(memory.getItem(KINDS.progress.key), KINDS.progress.good(), `load: ${why}: nothing written`);
  }
});

test("the note for a copy kept aside on arrival says the device's own copy stayed", () => {
  assert.deepEqual(keptAsideWords({ key: KINDS.progress.key, label: "Wardrobe record", result: "kept", outcome: "kept-here" }), {
    heading: "Kept aside",
    title: "A saved Wardrobe record couldn't be read; it's been kept aside",
    message: "The copy on this device stays as it was. The copy that couldn't be read stays on this device.",
  });
});

test("load: the note for a record kept aside survives the reload a loaded save makes, and is shown once after it", async () => {
  const { key, good, bad } = KINDS.progress;
  deviceHolds({ [key]: good() });
  await loadBundle(bundle({ [nameOf(key)]: bad, "paper-fu-kata-v1": "{}" }), memory);
  assert.deepEqual(told(), [[key, "kept", "kept-here"]]);
  // The reload: a fresh copy of the module, reading the same tab's visit storage.
  const reloaded = await import("../../app/platform/unreadable-saves.ts?after-reload");
  assert.deepEqual(reloaded.keptThisVisit().map((entry) => [entry.key, entry.label, entry.result, entry.outcome]), [[key, "Wardrobe record", "kept", "kept-here"]]);
  reloaded.dismissKept(key);
  const again = await import("../../app/platform/unreadable-saves.ts?second-reload");
  assert.deepEqual(again.keptThisVisit(), [], "once dismissed, it is not shown again");
  assert.equal(visit.getItem(saveKey("paper-fu-kept-aside-v1")), null);
});

/** A device store that refuses any write taking it past `room` characters in all (a nearly full browser store). */
function nearlyFull(room) {
  const data = new Map(memory.data);
  const used = () => [...data].reduce((sum, [key, value]) => sum + key.length + value.length, 0);
  return { data, get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, removeItem: (key) => data.delete(key),
    setItem(key, value) {
      const after = used() - (data.has(key) ? key.length + data.get(key).length : 0) + key.length + String(value).length;
      if (after > room) throw new Error("QuotaExceededError");
      data.set(key, String(value));
    } };
}

test("merge: on a nearly full device, keeping an unreadable cloud copy aside never costs a readable record its write", async () => {
  const { key, good } = KINDS.progress;
  deviceHolds({ [key]: good() });
  const full = nearlyFull(0);
  const room = [...full.data].reduce((sum, [name, value]) => sum + name.length + value.length, 0) + 3_000;
  const store = nearlyFull(room);
  setSaveBackend("local", () => store);
  try {
    const kata = JSON.stringify({ version: 1, solved: ["k1"], note: "k".repeat(2_000) });
    const unread = `["${"u".repeat(2_000)}"]`; // a list where the Wardrobe record keeps an object
    const backend = cloud({ [nameOf(key)]: unread, "paper-fu-kata-v1": kata }, { [nameOf(key)]: LATE, "paper-fu-kata-v1": LATE });
    await syncOnce(backend, thisDevice);
    assert.equal(store.getItem("paper-fu:paper-fu-kata-v1"), kata, "the readable cloud record is written first");
    assert.equal(store.getItem(stashKeyFor(key)), null, "the stash, which no longer fits, is the write left out");
    assert.deepEqual(told(), [[key, "no-room", "kept-here"]], "and the player is told it could not be kept aside");
  } finally { setSaveBackend("local", () => memory); }
});

test("load: on a nearly full device, keeping an unreadable record aside never costs a readable record its write", async () => {
  const { key, good } = KINDS.progress;
  deviceHolds({ [key]: good() });
  careerStore.get(); // the page's career store has read this device already, as it has before any save is loaded
  const room = [...memory.data].reduce((sum, [name, value]) => sum + name.length + value.length, 0) + 3_000;
  const store = nearlyFull(room);
  setSaveBackend("local", () => store);
  try {
    const kata = JSON.stringify({ version: 1, solved: ["k1"], note: "k".repeat(2_000) });
    await loadBundle(bundle({ [nameOf(key)]: `["${"u".repeat(2_000)}"]`, "paper-fu-kata-v1": kata }), store);
    assert.equal(store.getItem("paper-fu:paper-fu-kata-v1"), kata, "the readable record is written first");
    assert.equal(store.getItem(stashKeyFor(key)), null, "the stash, which no longer fits, is the write left out");
    assert.deepEqual(told(), [[key, "no-room", "kept-here"]]);
  } finally { setSaveBackend("local", () => memory); }
});

test("merge: a readable cloud record this device has no room to write is told, and the sync is not up to date until it lands", async () => {
  const { syncDevice } = await import("../../app/platform/cloud-runtime.ts");
  const { syncMessage } = await import("../../app/platform/cloud-sync.ts");
  deviceHolds({});
  const kata = JSON.stringify({ version: 1, solved: ["k1"], note: "k".repeat(2_000) });
  const theme = "\"dark\"";
  const backend = cloud({ "paper-fu-kata-v1": kata, "paper-fu-theme": theme }, { "paper-fu-kata-v1": LATE, "paper-fu-theme": LATE });
  const store = nearlyFull(1_000); // room for the small record, not for the kata
  setSaveBackend("local", () => store);
  try {
    for (const round of ["first sync", "next sync"]) {
      const result = await syncOnce(backend, syncDevice);
      assert.equal(result.status, "device-full", `${round}: never reported up to date while the record is missing here`);
      assert.match(syncMessage(result), /^Sync isn't complete/, `${round}: the status says so`);
      assert.equal(store.getItem("paper-fu:paper-fu-kata-v1"), null, `${round}: the record did not fit`);
      assert.ok(!result.applied.includes("paper-fu-kata-v1"), `${round}: a record not written never counts as arrived`);
    }
    assert.equal(store.getItem("paper-fu:paper-fu-theme"), theme, "the record that fits is still written");
    assert.deepEqual(told(), [["paper-fu:paper-fu-kata-v1", "not-stored", "kept-here"]], "the player is told once, through the kept-aside notice");
    assert.equal(backend.db.row.save.keys["paper-fu-kata-v1"], kata, "the cloud still holds it");
    const roomy = nearlyFull(Infinity);
    for (const [key, value] of store.data) roomy.data.set(key, value);
    setSaveBackend("local", () => roomy);
    const landed = await syncOnce(backend, syncDevice);
    assert.equal(landed.status, "up-to-date", "with room again, the next sync writes it");
    assert.deepEqual(landed.applied, ["paper-fu-kata-v1"]);
    assert.equal(roomy.getItem("paper-fu:paper-fu-kata-v1"), kata);
  } finally { setSaveBackend("local", () => memory); }
});

test("the note for an arriving copy that had no room to be written says the device's copy stayed and the next sync tries again", () => {
  assert.deepEqual(keptAsideWords({ key: KINDS.progress.key, label: "Wardrobe record", result: "not-stored", outcome: "kept-here" }), {
    heading: "Not saved on this device",
    title: "An arriving copy of your Wardrobe record couldn't be saved on this device",
    message: "There was no room left on this device to save it. The copy on this device stays as it was. The next sync tries again.",
  });
});
