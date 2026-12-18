// Pass-and-play saves (app/play/hotseat-save.ts): resumable only in the visit playing them, without touching the
// ordinary duel slot.
import assert from "node:assert/strict";
import test from "node:test";
import { saveKey } from "../../app/platform/save-manifest.ts";
import { resetSaveBackends, setSaveBackend } from "../../app/platform/save-store.ts";
import { hotseatRecord, leaveHotseatMat, markHotseatOnMat, matchesHotseatOpening, resumeHotseatOnMat } from "../../app/play/hotseat-save.ts";

const match = (id, decisions = []) => ({
  meta: { id, kind: "hotseat", names: ["Morgan", "Jules"], orders: ["ask", "ask"] }, viewSeat: 1,
  saved: { format: 2, decisions, setup: {
    mode: "quick-duel", seed: 3, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-012"],
    humanSeats: [0, 1], rulesVersion: "v2.3-r5", event: { kind: "hotseat", id },
  } },
});

test("pass-and-play is resumable only in its playing visit and leaves the ordinary slot intact", (t) => {
  const memory = (entries = []) => {
    const map = new Map(entries);
    return { getItem: (key) => map.get(key) ?? null, setItem: (key, value) => map.set(key, value), removeItem: (key) => map.delete(key), key: (index) => [...map.keys()][index] ?? null, get length() { return map.size; } };
  };
  const ordinaryKey = saveKey("ddb-engine-duel");
  const local = memory([[ordinaryKey, "ordinary match"]]);
  const visit = memory();
  t.after(resetSaveBackends);
  setSaveBackend("local", () => local);
  setSaveBackend("visit", () => visit);
  const friendly = match("duel1", [{ type: "pass" }]);
  assert.equal(hotseatRecord.write(friendly), true);
  assert.equal(resumeHotseatOnMat(), null);
  markHotseatOnMat("another-match");
  assert.equal(resumeHotseatOnMat(), null);
  markHotseatOnMat(friendly.meta.id);
  const resume = resumeHotseatOnMat();
  assert.deepEqual(resume.restore, friendly.saved);
  assert.equal(resume.viewSeat, 1);
  assert.equal(resume.hotseatExpectedId, friendly.meta.id);
  leaveHotseatMat("another-match");
  assert.ok(resumeHotseatOnMat());
  leaveHotseatMat(friendly.meta.id);
  assert.equal(resumeHotseatOnMat(), null);
  assert.deepEqual(hotseatRecord.read(), friendly);
  assert.equal(hotseatRecord.clear(), true);
  assert.equal(local.getItem(ordinaryKey), "ordinary match");
});

test("starting or resuming pass-and-play rechecks the slot observed at launch", () => {
  const older = match("duel1");
  const newer = match("duel1", [{ type: "pass" }]);
  const fresh = match("duel2");
  assert.equal(matchesHotseatOpening(null, fresh.saved, null), true);
  assert.equal(matchesHotseatOpening(older, fresh.saved, null), false);
  assert.equal(matchesHotseatOpening(older, fresh.saved, older.meta.id), true);
  assert.equal(matchesHotseatOpening(null, older.saved, older.meta.id), false);
  assert.equal(matchesHotseatOpening(older, older.saved, older.meta.id), true);
  assert.equal(matchesHotseatOpening(newer, older.saved, older.meta.id), false);
  assert.equal(hotseatRecord.fromText(JSON.stringify({ ...older, meta: { ...older.meta, kind: "postcard" } })), null);
});

test("a saved friendly on standing orders resumes; one with an unknown order does not", () => {
  const raw = (orders) => JSON.stringify({ ...match("duel9"), meta: { ...match("duel9").meta, orders } });
  assert.deepEqual(hotseatRecord.fromText(raw(["auto", "auto"]))?.meta.orders, ["auto", "auto"]);
  assert.equal(hotseatRecord.fromText(raw(["steal", "ask"])), null);
  assert.equal(hotseatRecord.fromText(raw(["ask"])), null);
});
