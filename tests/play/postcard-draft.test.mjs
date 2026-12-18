// A written invite stays a draft ("Invite ready") until its link really leaves the device. The handoff history is optional;
// older invites have no draft flag and still read as sent (UX-18).
import test from "node:test";
import assert from "node:assert/strict";

const data = new Map();
const memory = { get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) };
globalThis.window = { localStorage: memory, sessionStorage: memory, addEventListener() {}, removeEventListener() {} };

const { applyRecords, setSaveBackend } = await import("../../app/platform/save-store.ts");
setSaveBackend("local", () => memory);
const { duelEntries, duelHandoffs, duelLabel, fileDuel, markInviteSent, markPostcardShared } = await import("../../app/play/friend-store.ts");

const invite = (extra = {}) => ({ id: "d1", names: ["A", "?"], fighters: ["a", ""], mySeat: 0, code: "PFI1.x", status: "invited", winner: null, updatedAt: "2026-12-10T00:00:00Z", ...extra });

test("an invite filed by an older build (no draft flag) still reads as sent", () => {
  applyRecords({ "paper-fu-postcards-v1": JSON.stringify([invite()]) });
  assert.equal(duelLabel(duelEntries()[0]), "Invite sent");
});

test("a draft reads as ready until shared or copied, then saves its handoff", () => {
  applyRecords({ "paper-fu-postcards-v1": "[]" });
  fileDuel(invite({ draft: true }));
  assert.equal(duelLabel(duelEntries()[0]), "Invite ready");
  markInviteSent("d1");
  assert.equal(duelLabel(duelEntries()[0]), "Invite sent");
  const stored = JSON.parse([...data.entries()].find(([key]) => key.endsWith("paper-fu-postcards-v1"))[1]);
  assert.equal(stored[0].draft, undefined);
  assert.equal(stored[0].shared, true);
  assert.deepEqual(duelHandoffs(stored[0]), [{ at: invite().updatedAt, status: "invited", shared: true }]);
});


test("a saved handoff records the latest moves without duplicating a reopened postcard", () => {
  applyRecords({ "paper-fu-postcards-v1": JSON.stringify([invite()]) });
  const first = invite({ code: "PFP1.first", status: "your-move", moves: 3 });
  const next = invite({ code: "PFP1.next", status: "their-move", moves: 5 });
  fileDuel(first);
  fileDuel(next);
  fileDuel(next);
  markPostcardShared("d1", next.code);
  assert.deepEqual(duelHandoffs(duelEntries()[0]).map(({ status, moves, shared }) => [status, moves, shared]), [
    ["invited", undefined, true], ["your-move", 3, undefined], ["their-move", 5, true],
  ]);
});
