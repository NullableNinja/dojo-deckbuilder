// A kept-aside copy stays on this device (robustness, not migration): it never travels in a cloud save, a merge, a save
// file, a transfer code or the account slot. And the career, the one record with a backup, tells the player which copy
// it went on with: its own last good copy, or the one a cloud merge or a loaded save brought in.
import { memory, reset } from "../helpers/unreadable-world.mjs";
import assert from "node:assert/strict";
import test from "node:test";
const { applyRecords, exportableRecords, listRecords, readStamps, saveStorage } = await import("../../app/platform/save-store.ts");
const { keepAside, keptThisVisit, stashKeyFor } = await import("../../app/platform/unreadable-saves.ts");
const { movesWithPlayer, recordName } = await import("../../app/platform/save-manifest.ts");
const { cloudSaveOf, mergeCareerRecords, mergeSaves } = await import("../../app/platform/cloud-sync.ts");
const { collectBundle, decodeTransfer, encodeTransfer, loadBundle } = await import("../../app/platform/profile-bundle.ts");
const { emptyPersonnel } = await import("../../app/career/personnel.ts");
const { CAREER_BACKUP_KEY, CAREER_KEY, careerRecordText, createCareerStore, parseStoredRecord } = await import("../../app/career/career.ts");

const CUT = "{\"checksum\": \"0\", \"data\": {\"merit\"";
const CAREER = recordName(CAREER_KEY);
const STASH = recordName(stashKeyFor(CAREER_KEY));
const told = () => keptThisVisit().map((entry) => [entry.key, entry.result, entry.outcome]);

/** A career this build reads, as stored text. */
function readableCareer() {
  const store = new Map();
  const storage = { getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value)), removeItem: (key) => store.delete(key) };
  createCareerStore({ storage: () => storage }).get();
  const text = store.get(CAREER_KEY);
  assert.ok(parseStoredRecord(text), "a fresh career is written and reads back");
  return text;
}

test("a kept-aside copy never leaves this device: not in a cloud save, a merge, a save file, a code, the stamps or the account slot", async () => {
  reset();
  memory.setItem(CAREER_KEY, readableCareer());
  keepAside(CAREER_KEY, CUT, "career", saveStorage);
  assert.equal(listRecords(memory)[STASH], CUT, "it is on the device");
  const local = cloudSaveOf(listRecords(memory), readStamps(memory));
  assert.ok(local.keys[CAREER], "the career itself travels");
  assert.equal(local.keys[STASH], undefined, "not in the cloud save");
  const remote = { ...local, keys: { ...local.keys, [STASH]: "from another device" } };
  assert.equal(mergeSaves(local, remote).keys[STASH], undefined, "a stash named in a cloud row is never merged in");
  for (const light of [false, true]) {
    const bundle = collectBundle(memory, { light });
    assert.equal(bundle.keys[STASH], undefined, `not in the ${light ? "transfer code's" : "save file's"} bundle`);
    assert.equal((await decodeTransfer(await encodeTransfer(bundle))).keys[STASH], undefined, "nor in the code built from it");
  }
  assert.equal(exportableRecords(memory)[STASH], undefined);
  assert.equal(readStamps(memory)[STASH], undefined, "no change time: it is never compared or synced");
  assert.equal(movesWithPlayer(STASH), false, "it stays when the account slot changes");
});

test("an unreadable career with a good backup: kept aside, the backup restored, and the notice says so", () => {
  reset();
  // A backup from an older track: settling it writes once, and that write must already say "restored".
  const { curveRevision: _older, ...backup } = parseStoredRecord(readableCareer());
  memory.setItem(CAREER_BACKUP_KEY, careerRecordText(backup));
  memory.setItem(CAREER_KEY, CUT);
  createCareerStore({ storage: () => memory }).get();
  assert.equal(memory.getItem(stashKeyFor(CAREER_KEY)), CUT);
  assert.ok(parseStoredRecord(memory.getItem(CAREER_KEY)), "the career reads again");
  assert.deepEqual(told(), [[CAREER_KEY, "kept", "restored"]]);
});

test("an unreadable career replaced by a cloud merge or a loaded save is kept aside first, and the notice says which copy", () => {
  reset();
  memory.setItem(CAREER_KEY, CUT);
  applyRecords({ [CAREER]: readableCareer() });
  assert.equal(memory.getItem(stashKeyFor(CAREER_KEY)), CUT);
  assert.deepEqual(told(), [[CAREER_KEY, "kept", "replaced"]]);
});

test("a career merge keeps the copy this build can read, whichever side it is on (DS-3)", () => {
  const good = readableCareer();
  assert.equal(mergeCareerRecords(CUT, good), good, "an unreadable local copy gives way to the cloud's");
  assert.equal(mergeCareerRecords(good, CUT), good, "an unreadable cloud copy never replaces this device's");
  assert.equal(mergeCareerRecords(CUT, undefined), CUT, "nothing to merge: the local text stays as it is");
});

test("a loaded save file replacing a record this build can't read keeps it aside first, and never loads a stash", async () => {
  reset();
  const personnel = "paper-fu:paper-fu-personnel-v1", newer = JSON.stringify({ version: 7, fighters: {} });
  memory.setItem(personnel, newer);
  const keys = { "paper-fu-personnel-v1": JSON.stringify(emptyPersonnel()), [recordName(stashKeyFor(personnel))]: "from an older build's file" };
  await loadBundle({ format: "paper-fu-profile", version: 1, savedAt: "2026-12-14T09:00:00.000Z", keys }, memory);
  assert.equal(JSON.parse(memory.getItem(personnel)).version, 2, "the file's copy is loaded");
  assert.equal(memory.getItem(stashKeyFor(personnel)), newer, "this device's unreadable copy is what was kept, not the file's stash");
  assert.deepEqual(told(), [[personnel, "kept", "replaced"]]);
});
