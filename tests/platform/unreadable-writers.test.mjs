// The rest of the silent-unreadable sweep (robustness, not migration): every remaining writer of saved progress keeps
// text this build can't read aside before writing over it, records whose parser falls back to empty still tell an
// unknown or newer version from their own, and the stash itself never costs the player the real write.
import { memory, refusingStore, reset } from "../helpers/unreadable-world.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
const { applyRecords, saveStorage } = await import("../../app/platform/save-store.ts");
const { dismissKept, keptThisVisit, stashKeyFor, STASH_FAMILY_MAX_CHARS, writeGuarded, isJsonList } = await import("../../app/platform/unreadable-saves.ts");
const { RECORD_MAX_CHARS } = await import("../../app/platform/record-limits.ts");
const { defineRecord } = await import("../../app/platform/save-record.ts");
const { recordName, saveKey } = await import("../../app/platform/save-manifest.ts");
const { fileCaseResult } = await import("../../app/play/case-files.ts");
const { commitWorkshop, workshopNow, WORKSHOP_KEY } = await import("../../app/forge/workshop-store.ts");
const { emptyWorkshop } = await import("../../app/forge/workshop.ts");
const { absorbV1, readSaga } = await import("../../app/story/story-store.ts");
const { ARCHIVE_KEY, V1_KEY } = await import("../../engine/story/saga.mjs");
const { demoEnv } = await import("../helpers/story-fixtures.mjs");
const { storeSavedTeams } = await import("../../app/play/saved-teams.ts");
const { keepFinishedAway } = await import("../../app/mat/auto-finished.ts");
const { LOST_AND_FOUND_KEY, readRecord: readLostAndFound } = await import("../../app/collection/lost-and-found-pack.ts");
const { readUserPreferences, USER_PREFERENCES_STORAGE_KEY, writeUserPreferences } = await import("../../app/platform/user-preferences.ts");
const { recordChapterWin } = await import("../../app/career/living-dojo.ts");
const { emptyPersonnel } = await import("../../app/career/personnel.ts");
const { writeFieldTest } = await import("../../app/ladder/ladder-run.ts");
const { FIELD_TEST_KEY } = await import("../../app/ladder/ladder-status.ts");
const { DUEL_SAVE_KEY } = await import("../../app/mat/auto-finished.ts");
const { updateDuelSave } = await import("../../app/mat/duel-save.ts");
const { resumableSave } = await import("../../app/mat/resumable-save.ts");

const CUT = "{\"cut\": [1, 2";
const told = () => keptThisVisit().map((entry) => [entry.key, entry.result, entry.outcome]);

/** Each writer: its key, a text it can't read, one write, and whether it tells the player (settings stay quiet). */
const ROOT_CAUSES = [
  { name: "the Case Files record", key: saveKey("paper-fu-cases-v1"), unreadable: CUT, write: () => fileCaseResult("case-1", true, 1) },
  { name: "the Workshop record from a newer build", key: WORKSHOP_KEY, unreadable: JSON.stringify({ v: 99, grants: [] }), write: () => assert.equal(commitWorkshop(emptyWorkshop()).ok, true) },
  { name: "the Story archive", key: ARCHIVE_KEY, unreadable: "[\"not an archive\"]", seed: () => memory.setItem(V1_KEY, JSON.stringify({ version: 1 })), write: () => absorbV1(demoEnv(), readSaga(saveStorage), saveStorage) },
  { name: "the saved teams list", key: saveKey("ddb-saved-teams"), unreadable: CUT, write: () => storeSavedTeams([]) },
  { name: "the finished-bout card", key: saveKey("auto-finished-v1"), unreadable: JSON.stringify({ saved: { format: 9 } }), write: () => keepFinishedAway({ saved: { format: 2, setup: {} }, filed: null, returnTo: null, at: "2026-12-14T09:00:00Z" }, saveStorage) },
  { name: "the Lost & Found record from a newer build", key: LOST_AND_FOUND_KEY, unreadable: JSON.stringify({ version: 2, salt: 5 }), write: () => readLostAndFound(saveStorage, () => 42) },
  { name: "the Living Dojo record from a newer build", key: saveKey("paper-fu-living-dojo-v1"), unreadable: JSON.stringify({ version: 2, campaigns: {} }), write: () => recordChapterWin("F1", "node-1", [{ id: "node-1" }]) },
  { name: "the Personnel File from an unknown version, replaced by a loaded save", key: saveKey("paper-fu-personnel-v1"), unreadable: JSON.stringify({ version: 7, fighters: {} }), outcome: "replaced", write: () => applyRecords({ "paper-fu-personnel-v1": JSON.stringify(emptyPersonnel()) }) },
  { name: "the Corporate Ladder record with a newer run", key: FIELD_TEST_KEY, unreadable: JSON.stringify({ run: { version: 2 }, best: {} }), write: () => writeFieldTest(null) },
  { name: "the mat's slot holding a save from other rules", key: DUEL_SAVE_KEY, unreadable: JSON.stringify({ format: 2, setup: { mode: "quick-duel", rulesVersion: "older" }, decisions: [] }),
    write: () => assert.equal(updateDuelSave(memory.getItem(DUEL_SAVE_KEY), "{\"format\": 2, \"setup\": {}}", saveStorage, resumableSave), true) },
  { name: "the preferences (a setting: kept quietly)", key: USER_PREFERENCES_STORAGE_KEY, unreadable: "[1]", quiet: true, write: () => writeUserPreferences({ ...readUserPreferences(), name: "Kept Quietly" }) },
];

for (const cause of ROOT_CAUSES) {
  test(`${cause.name}: text it can't read is kept aside before the write`, () => {
    reset();
    cause.seed?.();
    memory.setItem(cause.key, cause.unreadable);
    cause.write();
    assert.notEqual(memory.getItem(cause.key), cause.unreadable, "the write went ahead");
    assert.equal(memory.getItem(stashKeyFor(cause.key)), cause.unreadable, "the unreadable text is kept in its own stash");
    assert.deepEqual(told(), cause.quiet ? [] : [[cause.key, "kept", cause.outcome ?? "fresh"]], cause.quiet ? "a setting is kept without a word" : "and the player is told");
  });
}

test("reading a newer build's Workshop record never writes it back; only the next commit replaces it, keeping it aside", () => {
  reset();
  const newer = JSON.stringify({ v: 99, grants: [] });
  memory.setItem(WORKSHOP_KEY, newer);
  workshopNow();
  assert.equal(memory.getItem(WORKSHOP_KEY), newer, "read only");
  assert.equal(memory.getItem(stashKeyFor(WORKSHOP_KEY)), null);
});

test("the filed-matches ledger and the banter record write through the same guarded door", () => {
  const source = (path) => readFileSync(new URL(`../../app/${path}`, import.meta.url), "utf8");
  assert.match(source("result/match-filing.ts"), /writeDeclared\(storage, LEDGER_KEY, /);
  assert.match(source("mat/banter-runtime.ts"), /writeDeclared\(saveStorage, KEY, /);
  for (const path of ["result/match-filing.ts", "mat/banter-runtime.ts", "play/case-files.ts", "play/saved-teams.ts", "mat/auto-finished.ts", "collection/lost-and-found-pack.ts"]) {
    assert.doesNotMatch(source(path), /\.setItem\((KEY|LEDGER_KEY|AWAY_KEY|SAVED_TEAMS_KEY|LOST_AND_FOUND_KEY)\b|tryWrite\(/, `${path}: no unguarded write`);
  }
});

const LIST_KEY = "paper-fu:test-list-v1";
const NEWER_KEY = "paper-fu:test-versioned-v1";

test("a record whose parser reads a newer version as empty is still kept aside, by its version alone", () => {
  reset();
  const record = defineRecord({ key: NEWER_KEY, version: 1, label: "test record", parse: (value) => (value?.version === 1 ? value : { version: 1, items: [] }), empty: () => ({ version: 1, items: [] }) });
  memory.setItem(NEWER_KEY, JSON.stringify({ version: 3, items: ["kept"] }));
  record.write({ version: 1, items: [] });
  assert.equal(JSON.parse(memory.getItem(stashKeyFor(NEWER_KEY))).version, 3);
  reset();
  memory.setItem(NEWER_KEY, JSON.stringify({ version: 1, items: ["mine"] }));
  record.write({ version: 1, items: [] });
  assert.equal(memory.getItem(stashKeyFor(NEWER_KEY)), null, "its own version is not kept");
});

test("a text too large to keep is not kept, and the real write still happens", () => {
  reset();
  const huge = `[${"\"x\",".repeat(RECORD_MAX_CHARS / 4)}`;
  memory.setItem(LIST_KEY, huge);
  assert.equal(writeGuarded(memory, LIST_KEY, "[\"new\"]", "test list", isJsonList), true);
  assert.equal(memory.getItem(LIST_KEY), "[\"new\"]");
  assert.equal(memory.getItem(stashKeyFor(LIST_KEY)), null);
  assert.deepEqual(told(), [[LIST_KEY, "too-large", "fresh"]]);
});

test("no room in the stash family, or a full store refusing the stash, never stops the real write", () => {
  reset();
  memory.setItem(stashKeyFor("paper-fu:other-v1"), "y".repeat(STASH_FAMILY_MAX_CHARS - 10));
  memory.setItem(LIST_KEY, CUT);
  assert.equal(writeGuarded(memory, LIST_KEY, "[\"new\"]", "test list", isJsonList), true);
  assert.equal(memory.getItem(stashKeyFor(LIST_KEY)), null, "over the family cap: not kept");
  assert.deepEqual(told(), [[LIST_KEY, "no-room", "fresh"]]);
  reset();
  const full = refusingStore((key) => key.includes("unreadable"));
  full.setItem(LIST_KEY, CUT);
  assert.equal(writeGuarded(full, LIST_KEY, "[\"new\"]", "test list", isJsonList), true, "the store refused the stash only");
  assert.equal(full.getItem(LIST_KEY), "[\"new\"]");
  assert.deepEqual(told(), [[LIST_KEY, "no-room", "fresh"]]);
});

test("a stash that would stop the real write is undone: the record and any older stash stay as they were", () => {
  reset();
  const store = refusingStore((key, value) => key === LIST_KEY && value === "[\"new\"]");
  store.setItem(stashKeyFor(LIST_KEY), "older kept text");
  store.setItem(LIST_KEY, CUT);
  assert.equal(writeGuarded(store, LIST_KEY, "[\"new\"]", "test list", isJsonList), false);
  assert.equal(store.getItem(LIST_KEY), CUT, "the record is untouched");
  assert.equal(store.getItem(stashKeyFor(LIST_KEY)), "older kept text", "the older stash is put back");
});

test("unreadable, then readable, then unreadable again: the newest unreadable text is kept and told as news", () => {
  reset();
  memory.setItem(LIST_KEY, CUT);
  writeGuarded(memory, LIST_KEY, "[\"a\"]", "test list", isJsonList);
  dismissKept(LIST_KEY);
  writeGuarded(memory, LIST_KEY, "[\"b\"]", "test list", isJsonList);
  assert.deepEqual(told(), [], "a readable record is written as before");
  memory.setItem(LIST_KEY, "{\"cut again\"");
  writeGuarded(memory, LIST_KEY, "[\"c\"]", "test list", isJsonList);
  assert.equal(memory.getItem(stashKeyFor(LIST_KEY)), "{\"cut again\"");
  assert.deepEqual(told(), [[LIST_KEY, "kept", "fresh"]], "told again: a different text");
  memory.setItem(LIST_KEY, "{\"cut again\"");
  dismissKept(LIST_KEY);
  writeGuarded(memory, LIST_KEY, "[\"d\"]", "test list", isJsonList);
  assert.deepEqual(told(), [], "the same text once dismissed stays quiet");
  assert.equal(recordName(stashKeyFor(LIST_KEY)), "paper-fu-unreadable-v1.test-list-v1");
});
