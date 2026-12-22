// The profile bundle (app/platform/profile-bundle.ts): one portable package of everything this browser keeps.
import test from "node:test";
import assert from "node:assert/strict";
import { bundleFromFile, bundleToFile, collectBundle, decodeTransfer, describeBundle, encodeTransfer, isBundle, LIMITS, loadBundle, PREFIX, previewBundle } from "../../app/platform/profile-bundle.ts";
import { createCareerStore, economy, exportCode, parseCode } from "../../app/career/career.ts";

function fakeStorage(entries = {}) {
  const data = new Map(Object.entries(entries));
  return { get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key), data };
}
const career = () => { const state = { ...economy.newCareer({ profileId: "p1", createdAt: "2026-12-01T00:00:00Z", rngSeed: 5 }), merit: 1200, foils: ["SP:DDB-ATK-CORE-008"], usage: { "DDB-ATK-CORE-001": { plays: 12, wins: 4 } } }; return state; };
const record = async (state) => { const { crc32 } = await import("../../app/career/career.ts"); return JSON.stringify({ checksum: crc32(JSON.stringify(state)), data: state }); };

test("a bundle carries every Paper-Fu record and skips hand-offs, caches and the career's own backup", async () => {
  const storage = fakeStorage({ [`${PREFIX}paper-fu-career-v1`]: await record(career()), [`${PREFIX}paper-fu-personnel-v1`]: "{}", [`${PREFIX}paper-fu-replays-v1`]: "[1,2,3]", [`${PREFIX}paper-fu-launch-v1`]: "x", [`${PREFIX}paper-fu-career-v1-backup`]: "y", "someone-else:key": "z" });
  const full = collectBundle(storage);
  assert.deepEqual(Object.keys(full.keys).sort(), ["paper-fu-career-v1", "paper-fu-personnel-v1", "paper-fu-replays-v1"]);
  assert.deepEqual(Object.keys(collectBundle(storage, { light: true }).keys).sort(), ["paper-fu-career-v1", "paper-fu-personnel-v1"], "the transfer code leaves replays out");
  assert.equal(describeBundle(full).merit, 1200);
});

const SAVED_AT = new Date("2026-12-14T15:00:00Z");
/** A copy of the code with its last character changed, so it always differs from the original. */
const damaged = (code) => code.slice(0, -1) + (code.endsWith("0") ? "1" : "0");

test("a transfer code and a save file round-trip exactly; damaged input is refused", async () => {
  const bundle = collectBundle(fakeStorage({ [`${PREFIX}paper-fu-kata-v1`]: JSON.stringify({ solved: ["a", "b"] }), [`${PREFIX}paper-fu-theme`]: "dark" }), {}, SAVED_AT);
  const code = await encodeTransfer(bundle);
  assert.match(code, /^PFP1\.[zj]\./);
  assert.deepEqual(await decodeTransfer(code), bundle);
  assert.deepEqual(bundleFromFile(bundleToFile(bundle)), bundle);
  await assert.rejects(decodeTransfer(damaged(code)), /checksum|damaged/);
  await assert.rejects(decodeTransfer("hello"), /not a Dojo Deckbuilder transfer code/);
  assert.throws(() => bundleFromFile("{\"format\":\"other\"}"), /not a Dojo Deckbuilder save/);
});

test("a damaged code is refused even when its checksum already ends in the damage", async () => {
  // This bundle's checksum ends in 000, so overwriting the last three characters with 000 changed nothing.
  const bundle = collectBundle(fakeStorage({ [`${PREFIX}paper-fu-kata-v1`]: JSON.stringify({ solved: ["a", "b"] }), [`${PREFIX}paper-fu-theme`]: "dark", [`${PREFIX}paper-fu-kata-notes-v1`]: "816" }), {}, SAVED_AT);
  const code = await encodeTransfer(bundle);
  assert.ok(code.endsWith("000"), "the case this test guards");
  assert.notEqual(damaged(code), code);
  await assert.rejects(decodeTransfer(damaged(code)), /checksum/);
});

test("the import preview names changed records and marks this device's active runs for confirmation", () => {
  const storage = fakeStorage({
    [`${PREFIX}paper-fu-story-saga-v1`]: '{"run":{"chapterId":"old-story"}}',
    [`${PREFIX}paper-fu-field-test-v1`]: '{"run":{"status":"active"}}',
    [`${PREFIX}paper-fu-theme`]: "dark",
  });
  const bundle = collectBundle(fakeStorage({
    [`${PREFIX}paper-fu-story-saga-v1`]: '{"run":null}',
    [`${PREFIX}paper-fu-field-test-v1`]: '{"run":{"status":"won"}}',
    [`${PREFIX}paper-fu-forge-v3`]: "{}",
    [`${PREFIX}paper-fu-theme`]: "dark",
  }));
  assert.deepEqual(previewBundle(bundle, storage), {
    groups: [
      { name: "Story Mode", added: 0, replaced: 1, merged: 0 },
      { name: "Corporate Ladder", added: 0, replaced: 1, merged: 0 },
      { name: "Card Forge", added: 1, replaced: 0, merged: 0 },
    ],
    protectedRuns: ["Story Mode", "Corporate Ladder"],
  });
});

test("loading a bundle on a fresh browser writes every record back", async () => {
  const source = fakeStorage({ [`${PREFIX}paper-fu-career-v1`]: await record(career()), [`${PREFIX}paper-fu-field-test-v1`]: "{\"run\":null}" });
  const target = fakeStorage();
  await loadBundle(collectBundle(source), target);
  assert.equal(target.getItem(`${PREFIX}paper-fu-field-test-v1`), "{\"run\":null}");
  assert.equal(target.getItem(`${PREFIX}paper-fu-career-v1`), source.getItem(`${PREFIX}paper-fu-career-v1`));
});

test("restore previews replacements and protects only local runs that the backup changes", () => {
  const story = "paper-fu-story-saga-v1";
  const ladder = "paper-fu-field-test-v1";
  const theme = "paper-fu-theme";
  const previousStory = JSON.stringify({ run: null, parkedNights: { intro: { seed: 7 } } });
  const stored = fakeStorage({ [`${PREFIX}${story}`]: previousStory, [`${PREFIX}${ladder}`]: '{"run":{"status":"active"}}', [`${PREFIX}${theme}`]: "dark" });
  const incoming = collectBundle(fakeStorage({ [`${PREFIX}${story}`]: '{"run":null}', [`${PREFIX}${ladder}`]: '{"run":null}', [`${PREFIX}${theme}`]: "dark", [`${PREFIX}paper-fu-replays-v1`]: "[]" }));
  const preview = previewBundle(incoming, stored);
  assert.deepEqual(preview.protectedRuns, ["Story Mode", "Corporate Ladder"]);
  assert.deepEqual(preview.groups, [
    { name: "Story Mode", added: 0, replaced: 1, merged: 0 },
    { name: "Corporate Ladder", added: 0, replaced: 1, merged: 0 },
    { name: "Replays and postcards", added: 1, replaced: 0, merged: 0 },
  ]);
  assert.equal(stored.getItem(`${PREFIX}${story}`), previousStory);
});

test("the Dojo Record code now keeps foils and card stamps", async () => {
  const state = career();
  const back = await parseCode(await exportCode(state));
  assert.deepEqual(back.foils, state.foils);
  assert.deepEqual(back.usage, state.usage);
});

test("the Dojo Record code carries the Timesheet and Paid Time Off; an older code without them still reads (gameplay-notes d)", async () => {
  const state = { ...career(), timesheet: { day: "2026-12-11", used: 40, carried: 15, bySource: { "ladder-auto": 25, "story-auto": 15 } }, pto: { bank: 90 } };
  const back = await parseCode(await exportCode(state));
  assert.deepEqual(back.timesheet, state.timesheet, "the Timesheet round-trips");
  assert.deepEqual(back.pto, state.pto, "the PTO bank round-trips");
  assert.deepEqual([Object.keys(back.timesheet).sort(), Object.keys(back.pto)], [["bySource", "carried", "day", "used"], ["bank"]], "no account or device id rides along (decision 378)");
  const { timesheet: _timesheet, pto: _pto, ...older } = state;
  const old = await parseCode(await exportCode(older));
  assert.equal(old.pto, undefined, "a code made before PTO banks nothing");
  assert.equal(old.timesheet.used, 0, "a code made before the Timesheet reads as an empty one");
  assert.deepEqual({ ...back, timesheet: undefined, pto: undefined }, { ...old, timesheet: undefined, pto: undefined }, "every other field is kept as before");
  const store = createCareerStore({ storage: () => fakeStorage(), now: () => new Date("2026-12-11T12:00:00Z"), random: () => 0.42 });
  store.get();
  const { after } = await store.importCode(await exportCode(state));
  assert.equal(after.pto?.bank, 90, "a new device takes the code's PTO bank");
  assert.equal(after.timesheet.used, 40, "and its Timesheet day");
});

test("a save is untrusted: odd record names, oversized records and too many records are refused", () => {
  const bundle = (keys) => ({ format: "paper-fu-profile", version: 1, savedAt: "2026-12-04T00:00:00Z", keys });
  assert.ok(isBundle(bundle({ "paper-fu-career-v1": "{}" })));
  assert.ok(!isBundle(bundle({ "../evil": "x" })), "a record name outside the site's pattern");
  assert.ok(!isBundle(bundle({ "paper-fu-kata-v1": 7 })), "a record that is not text");
  assert.ok(!isBundle({ ...bundle({}), savedAt: "yesterday" }), "an unreadable saved date");
  assert.ok(!isBundle(bundle({ "paper-fu-kata-v1": "x".repeat(LIMITS.recordBytes + 1) })), "one record too large");
  assert.ok(!isBundle(bundle(Object.fromEntries(Array.from({ length: LIMITS.records + 1 }, (_, index) => [`record-${index}`, "x"])))), "too many records");
  assert.throws(() => bundleFromFile("x".repeat(LIMITS.fileBytes + 1)), /too large/);
});

test("loading is staged: if the browser runs out of room part-way, every record is put back as it was", async () => {
  const storage = fakeStorage({ [`${PREFIX}paper-fu-kata-v1`]: "old kata" });
  let writes = 0;
  const original = storage.setItem;
  storage.setItem = (key, value) => { writes += 1; if (writes === 2) throw new Error("QuotaExceededError"); return original(key, value); };
  const bundle = { format: "paper-fu-profile", version: 1, savedAt: "2026-12-04T00:00:00Z", keys: { "paper-fu-kata-v1": "new kata", "paper-fu-forge-v1": "new forge" } };
  await assert.rejects(loadBundle(bundle, storage), /ran out of room/);
  storage.setItem = original;
  assert.equal(storage.getItem(`${PREFIX}paper-fu-kata-v1`), "old kata", "restored");
  assert.equal(storage.getItem(`${PREFIX}paper-fu-forge-v1`), null, "the half-written record is removed");
});

test("junk is refused before anything is read in: wrong types, prototype tricks, nested values, broken JSON", () => {
  const bundle = (keys, extra = {}) => ({ format: "paper-fu-profile", version: 1, savedAt: "2026-12-11T00:00:00Z", keys, ...extra });
  for (const junk of [null, 7, "save", [], [bundle({})], { format: "paper-fu-profile", version: 1 }, bundle([]), bundle(null), bundle({ "paper-fu-kata-v1": { nested: true } }), bundle({ "paper-fu-kata-v1": null }), { ...bundle({}), version: 2 }]) {
    assert.ok(!isBundle(junk), JSON.stringify(junk));
  }
  assert.ok(!isBundle(JSON.parse('{"format":"paper-fu-profile","version":1,"savedAt":"x","keys":{"__proto__":"x"}}')), "a prototype key");
  assert.ok(!isBundle(bundle({ "Paper-Fu-Kata": "x" })), "upper case is not a record name");
  assert.ok(!isBundle(bundle({ "paper-fu:paper-fu-kata-v1": "x" })), "a full storage key is not a record name");
  for (const text of ["", "{", "null", "[]", "{\"format\":\"paper-fu-profile\"}", "<html>"]) assert.throws(() => bundleFromFile(text), /not a Dojo Deckbuilder save/);
});

test("a loaded save can never plant sign-in tokens or bookkeeping on this device", async () => {
  const target = fakeStorage();
  const bundle = { format: "paper-fu-profile", version: 1, savedAt: "2026-12-11T00:00:00Z", keys: { "paper-fu-kata-v1": "{}", "cloud-session-v1": "{\"accessToken\":\"stolen\"}", "cloud-pkce-v1": "{}", "save-stamps": "{}", "save-format": "99", "paper-fu-career-v1-backup": "x" } };
  await loadBundle(bundle, target);
  assert.deepEqual([...target.data.keys()], [`${PREFIX}paper-fu-kata-v1`]);
});
