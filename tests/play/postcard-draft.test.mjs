// A written invite stays a draft ("Invite ready") until its link really leaves the device. The record only gains an
// optional `draft` flag: a record filed by an older build has none and still reads as a sent invite (UX-18).
import test from "node:test";
import assert from "node:assert/strict";

const data = new Map();
const memory = { get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) };
globalThis.window = { localStorage: memory, sessionStorage: memory, addEventListener() {}, removeEventListener() {} };

const { applyRecords, setSaveBackend } = await import("../../app/platform/save-store.ts");
setSaveBackend("local", () => memory);
const { duelEntries, duelLabel, fileDuel, markInviteSent } = await import("../../app/play/friend-store.ts");

const invite = (extra = {}) => ({ id: "d1", names: ["A", "?"], fighters: ["a", ""], mySeat: 0, code: "PFI1.x", status: "invited", winner: null, updatedAt: "2026-12-10T00:00:00Z", ...extra });

test("an invite filed by an older build (no draft flag) still reads as sent", () => {
  applyRecords({ "paper-fu-postcards-v1": JSON.stringify([invite()]) });
  assert.equal(duelLabel(duelEntries()[0]), "Invite sent");
});

test("a draft reads as ready until it is shared or copied, then stores the older shape again", () => {
  fileDuel(invite({ draft: true }));
  assert.equal(duelLabel(duelEntries()[0]), "Invite ready");
  markInviteSent("d1");
  assert.equal(duelLabel(duelEntries()[0]), "Invite sent");
  const stored = JSON.parse([...data.entries()].find(([key]) => key.endsWith("paper-fu-postcards-v1"))[1]);
  assert.deepEqual(stored, [invite()]);
});
