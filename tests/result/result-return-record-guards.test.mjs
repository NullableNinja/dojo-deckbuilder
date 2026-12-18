// Mutation sweep 2 (docs/decisions/test-integrity-mutation-sweep-2.md): the shapes app/result/result-return.ts and
// app/platform/slot-state.ts accept from storage. A kept record is read back from storage anyone can edit, so a record
// that is not exactly the shape this code wrote is dropped: it never opens a mat, never jumps a replay to another
// replay's cursor, and never names whose records are in use.
import "../helpers/tsx-hooks.mjs";
import assert from "node:assert/strict";
import test from "node:test";

/** A storage area of its own: the device's saves and the visit (tab) storage never share keys. */
function area() {
  const data = new Map();
  return { data, get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) };
}
const memory = area();
const visit = area();
globalThis.window = { localStorage: memory, sessionStorage: visit, location: { hash: "" }, addEventListener() {}, removeEventListener() {}, dispatchEvent() {} };
const { setSaveBackend, saveKey } = await import("../../app/platform/save-store.ts");
setSaveBackend("local", () => memory);
setSaveBackend("visit", () => visit);

const { clearLaunch } = await import("../../app/play/launch-queue.ts");
const { keepReplayPractice, keepResultFor, reopenShownResult, replayInitialMove, resultFor } = await import("../../app/result/result-return.ts");
const { readSlotState, recordsOwner } = await import("../../app/platform/slot-state.ts");

const SHOWN = saveKey("paper-fu-result-shown-v1");
const PRACTICE = saveKey("paper-fu-replay-practice-return-v1");
const KEPT = saveKey("paper-fu-result-return-v1");
const LEDGER = saveKey("filed-matches-v1");
const SLOTS = saveKey("paper-fu-slots-v1");
const NOW = Date.UTC(2026, 11, 14, 15);
/** The smallest finished save a mat can open from. */
const save = (extra = {}) => ({ setup: { mode: "quick-duel", seed: 7, fighters: ["fighter-a", "fighter-b"] }, decisions: [], ...extra });

function fresh() {
  memory.data.clear(); visit.data.clear(); clearLaunch();
  memory.setItem(SLOTS, JSON.stringify({ version: 1, owner: null, guestOffered: true, pending: null }));
  memory.setItem(LEDGER, JSON.stringify([{ resultId: "result-1", payroll: null }]));
}
/** Keep a shown-result record as storage holds it, then boot on a play address. */
function reopenWith(record) {
  visit.setItem(SHOWN, JSON.stringify(record));
  return reopenShownResult("#play/quick-duel", NOW);
}
const shown = (extra = {}) => ({ saved: save(), resultId: "result-1", owner: null, at: NOW - 1000, ...extra });

test("control: a whole shown-result record for the guest, filed and an hour old, is queued to open again", () => {
  fresh();
  assert.equal(reopenWith(shown()), true);
});

test("a shown result whose save has no decisions list is dropped, not opened", () => {
  fresh();
  const { decisions: _dropped, ...noDecisions } = save();
  assert.equal(reopenWith(shown({ saved: noDecisions })), false);
  assert.equal(reopenWith(shown({ saved: save({ decisions: "all of them" }) })), false);
});

test("a shown result with no time kept, or no filing id, is dropped (its age cannot be told)", () => {
  fresh();
  const { at: _at, ...noTime } = shown();
  assert.equal(reopenWith(noTime), false, "no `at`: the 12 hour limit cannot be checked");
  assert.equal(reopenWith(shown({ at: "an hour ago" })), false);
  const { resultId: _id, ...noId } = shown();
  memory.setItem(LEDGER, JSON.stringify([{ payroll: null }]));
  assert.equal(reopenWith(noId), false, "no filing id: a ledger entry without one is not a match");
});

test("a kept way back needs a replay code: an empty code finds nothing", () => {
  fresh();
  keepResultFor("", save());
  assert.equal(resultFor(""), null);
  assert.equal(resultFor(undefined), null);
  visit.setItem(KEPT, JSON.stringify({ saved: save(), move: 3 }));
  assert.equal(resultFor(undefined), null, "a record with no code never matches a missing one");
  assert.equal(replayInitialMove(""), 0);
});

test("a replay's practice cursor is used only for that replay, and only when the whole record is sound", () => {
  fresh();
  keepReplayPractice("replay-a", 5, "redo-1");
  assert.equal(replayInitialMove("replay-a"), 5);
  assert.equal(replayInitialMove("replay-b"), 0, "another replay starts at its own beginning");

  keepResultFor("replay-c", save(), 2);
  for (const broken of [
    { code: "replay-c", move: -1, redoId: "redo-1" },
    { code: "replay-c", move: 1.5, redoId: "redo-1" },
    { move: 4, redoId: "redo-1" },
  ]) {
    visit.setItem(PRACTICE, JSON.stringify(broken));
    assert.equal(replayInitialMove("replay-c"), 2, `${JSON.stringify(broken)}: ignored, the kept result's move is used`);
  }
  visit.setItem(PRACTICE, JSON.stringify({ code: "replay-c", move: 4 }));
  assert.equal(replayInitialMove("replay-c"), 2, "no redo id: ignored");
});

test("a slot record this code did not write names nobody", () => {
  for (const record of [{ version: 2, owner: "account-a" }, { owner: "account-a" }, 5, "account-a", [], true]) {
    memory.setItem(SLOTS, JSON.stringify(record));
    assert.equal(readSlotState(), null, JSON.stringify(record));
    assert.equal(recordsOwner(), null);
  }
  memory.setItem(SLOTS, JSON.stringify({ version: 1, owner: "account-a", guestOffered: true, pending: null }));
  assert.deepEqual(readSlotState(), { owner: "account-a", guestOffered: true, pending: null }, "control");
});
