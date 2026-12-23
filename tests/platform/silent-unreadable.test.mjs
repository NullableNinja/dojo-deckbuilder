// Saved progress this build can't read is never written over unseen (the silent-unreadable sweep, part a+b; robustness,
// not migration). For each root cause, text this build can't read is (1) not written over unseen, (2) kept aside in its
// own stash, (3) announced once per visit, and (4) the next write still works. Part b: the mat says so instead of
// deleting or bouncing, a slot holding anything asks before it is replaced, and a dropped launch is told.
import { memory, reset, visit } from "../helpers/unreadable-world.mjs";
import assert from "node:assert/strict";
import test from "node:test";
const { saveStorage } = await import("../../app/platform/save-store.ts");
const { keepAside, keptAsideWords, keptThisVisit, stashKeyFor } = await import("../../app/platform/unreadable-saves.ts");
const { RECORD_MAX_CHARS } = await import("../../app/platform/record-limits.ts");
const { isExported, isSynced, recordName } = await import("../../app/platform/save-manifest.ts");
const { defineRecord } = await import("../../app/platform/save-record.ts");
const { DUEL_SAVE_KEY } = await import("../../app/mat/auto-finished.ts");
const { updateDuelSave } = await import("../../app/mat/duel-save.ts");
const { duelSlotOccupied } = await import("../../app/mat/saved-match.ts");
const { openingSession } = await import("../../app/mat/use-match-session.ts");
const { commitSaga, readSaga } = await import("../../app/story/story-store.ts");
const { SAGA_KEY } = await import("../../engine/story/saga.mjs");
const { writeFieldTest, readFieldTest } = await import("../../app/ladder/ladder-run.ts");
const { FIELD_TEST_KEY } = await import("../../app/ladder/ladder-status.ts");
const { peekLaunch, takeDroppedLaunch } = await import("../../app/play/launch-queue.ts");
const { CAREER_KEY, createCareerStore, parseStoredRecord } = await import("../../app/career/career.ts");

const LIST_KEY = "paper-fu:test-list-v1";
const list = defineRecord({ key: LIST_KEY, version: 1, label: "test list", parse: (value) => (Array.isArray(value) ? value : null), empty: () => [] });

/** Each root cause: its key, a text it can't read, its label, one write, and whether what it stores reads back. */
const ROOT_CAUSES = [
  { name: "a record built on defineRecord (lists, Pass-and-Play, Kata, Incident Archive)", key: LIST_KEY, unreadable: "{\"cut\": [1, 2", label: "test list",
    write: () => list.update((current) => [...current, "new"]), readsBack: () => JSON.parse(memory.getItem(LIST_KEY)).includes("new") },
  { name: "the Story Mode save", key: SAGA_KEY, unreadable: "{\"version\": 9, \"arcs\": {}}", label: "Story Mode save",
    write: () => commitSaga((saga) => saga, saveStorage), readsBack: () => readSaga(saveStorage).version === 2 && JSON.parse(memory.getItem(SAGA_KEY)).version === 2 },
  { name: "the Corporate Ladder record", key: FIELD_TEST_KEY, unreadable: "{\"best\": {\"floors\": 9", label: "Corporate Ladder record",
    write: () => writeFieldTest(null), readsBack: () => typeof readFieldTest().best === "object" && JSON.parse(memory.getItem(FIELD_TEST_KEY)) !== null },
  { name: "the mat's save slot", key: DUEL_SAVE_KEY, unreadable: "{\"format\": 9, \"setup\": {}}", label: "match",
    write: () => updateDuelSave("{\"format\": 9, \"setup\": {}}", JSON.stringify({ format: 2, setup: { mode: "quick-duel" }, decisions: [] }), saveStorage),
    readsBack: () => JSON.parse(memory.getItem(DUEL_SAVE_KEY)).format === 2 },
  { name: "the career", key: CAREER_KEY, unreadable: "{\"checksum\": \"0\", \"data\": {\"merit\": 9000}}", label: "career",
    write: () => createCareerStore({ storage: () => memory }).get(), readsBack: () => parseStoredRecord(memory.getItem(CAREER_KEY)) !== null },
];

for (const cause of ROOT_CAUSES) {
  test(`${cause.name}: text it can't read is kept aside, told once, and the next write still works`, () => {
    reset();
    memory.setItem(cause.key, cause.unreadable);
    cause.write();
    assert.notEqual(memory.getItem(cause.key), cause.unreadable, "the write went ahead");
    assert.equal(memory.getItem(stashKeyFor(cause.key)), cause.unreadable, "(1, 2) the unreadable text is kept in its own stash, not lost");
    assert.deepEqual(keptThisVisit().map((entry) => [entry.key, entry.label, entry.result]), [[cause.key, cause.label, "kept"]], "(3) announced");
    cause.write();
    assert.equal(keptThisVisit().length, 1, "(3) once per record per visit");
    assert.ok(cause.readsBack(), "(4) the next write still works");
  });
}

test("the stash holds the latest unreadable text only, stays on this device, and refuses one too large to keep", () => {
  reset();
  keepAside(LIST_KEY, "first", "test list", memory);
  keepAside(LIST_KEY, "second", "test list", memory);
  assert.equal(memory.getItem(stashKeyFor(LIST_KEY)), "second", "overwritten, never accumulated");
  assert.equal(keptThisVisit().length, 1, "one notice per record");
  const name = recordName(stashKeyFor(LIST_KEY));
  assert.deepEqual([isExported(name), isSynced(name)], [false, false], "never in a save file, code or the cloud");
  reset();
  keepAside(LIST_KEY, "older", "test list", memory);
  assert.equal(keepAside(LIST_KEY, "x".repeat(RECORD_MAX_CHARS + 1), "test list", memory), null);
  assert.equal(memory.getItem(stashKeyFor(LIST_KEY)), null, "too large: not kept, and the stale stash is cleared");
  assert.equal(keptThisVisit()[0].result, "too-large", "told again: the result changed");
  assert.match(keptAsideWords(keptThisVisit()[0]).message, /too large to keep aside/, "and the notice says so");
});

test("the notice's words come from one place, name the record, say what happens next and carry no ids", () => {
  const words = (result, outcome) => keptAsideWords({ key: "paper-fu:paper-fu-field-test-v1", label: "Corporate Ladder record", result, outcome });
  assert.deepEqual(words("kept", "fresh"), { heading: "Kept aside", title: "A saved Corporate Ladder record couldn't be read; it's been kept aside", message: "This version starts it fresh. The old copy stays on this device." });
  assert.equal(words("kept", "restored").message, "Your last good copy was restored. The old copy stays on this device.");
  assert.equal(words("no-room", "replaced").title, "A saved Corporate Ladder record couldn't be read");
  assert.equal(words("no-room", "replaced").message, "There was no room left on this device to keep it aside. Your other saved copy took its place.");
  const headings = { kept: "Kept aside", "too-large": "Kept aside", "no-room": "Kept aside", "not-stored": "Not saved on this device" };
  for (const result of ["kept", "too-large", "no-room", "not-stored"]) for (const outcome of ["fresh", "restored", "replaced", "kept-here"]) {
    const { heading, title, message } = words(result, outcome);
    assert.equal(heading, headings[result], `the heading follows the result (${result})`);
    assert.doesNotMatch(`${heading} ${title} ${message}`, /paper-fu|-v1|:/);
  }
});

test("readable, missing and empty records are written as before, with nothing kept", () => {
  for (const stored of [undefined, "[\"a\"]", "null", "", "{}"]) {
    reset();
    if (stored !== undefined) memory.setItem(LIST_KEY, stored);
    list.write(["b"]);
    assert.equal(memory.getItem(stashKeyFor(LIST_KEY)), null, `stored ${JSON.stringify(stored)}`);
    assert.deepEqual(keptThisVisit(), []);
  }
});

const OPTIONS = { rulesVersion: "test", table: {}, difficulty: "certified" };

test("the mat's own slot that isn't a mat save, or a save from other rules, opens the notice and is kept (1, 2)", () => {
  reset();
  assert.deepEqual(openingSession("resume", OPTIONS, "{\"cut\": "), { session: null, notice: { kind: "unreadable", kept: true } });
  assert.deepEqual(openingSession("resume", OPTIONS, JSON.stringify({ format: 2, setup: { mode: "quick-duel", rulesVersion: "older" }, decisions: [] })), { session: null, notice: { kind: "unreadable", kept: true } });
  assert.deepEqual(openingSession("resume", OPTIONS, null), { session: null }, "an empty slot is just empty");
});

test("a result that can't be shown opens the notice with Back, instead of bouncing (10)", () => {
  reset();
  const launch = { mode: "quick-duel", fighterId: "A", opponentId: "B", seed: 1, table: {}, difficulty: "certified", resultOnly: true };
  assert.deepEqual(openingSession(launch, OPTIONS, null), { session: null, notice: { kind: "unreadable", kept: false } });
});

test("a slot holding anything counts as occupied, so a new match asks before replacing it (3)", () => {
  reset();
  assert.equal(duelSlotOccupied(), false, "empty");
  memory.setItem(DUEL_SAVE_KEY, "{\"format\": 9}");
  assert.equal(duelSlotOccupied(), true, "a record this build can't read");
  memory.setItem(DUEL_SAVE_KEY, "null");
  assert.equal(duelSlotOccupied(), false);
});

test("a queued launch this build can't read is dropped once, and Play is told (9)", () => {
  reset();
  visit.setItem("paper-fu:paper-fu-launch-v1", JSON.stringify({ fighterId: "nobody", seed: 1, table: {}, difficulty: "certified", event: { kind: "case" } }));
  assert.equal(peekLaunch(), null);
  assert.equal(takeDroppedLaunch(), true);
  assert.equal(takeDroppedLaunch(), false, "told once");
});
