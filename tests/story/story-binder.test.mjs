// The Highlight Binder (SM2-159): up to ten Story bouts kept as replay codes within 64 KB, chosen from the device's
// archive, each replayable in Instant Replay; one settings-free progress record in the save manifest.
import assert from "node:assert/strict";
import test from "node:test";
import { BINDER_BYTES, BINDER_KEY, BINDER_LIMIT, keepBlocker, keepHighlight, readBinder, removeHighlight, storyBouts } from "../../app/story/story-binder.ts";
import { resetSaveBackends, setSaveBackend } from "../../app/platform/save-store.ts";
import { recordSpec } from "../../app/platform/save-manifest.ts";
import { decodeReplay, encodeReplay } from "../../app/replay/replay-code.ts";
import { playToEnd, sagaBoutSession } from "../../app/story/story-bout-play.ts";
import { withEdition } from "../../app/play/editions.ts";
import { CLOUD_RECORD_NAME, CLOUD_SAVE_MAX_BYTES, CLOUD_SAVE_MAX_RECORDS, cloudSaveBytes, cloudSaveProblem } from "../../app/platform/cloud-save-rules.ts";
import { cloudSaveOf, travelsToCloud } from "../../app/platform/cloud-sync.ts";
import { listRecords, readStamps, saveKey } from "../../app/platform/save-store.ts";
import { memoryStorage, veteranStorageEntries } from "../fixtures/veteran-device.mjs";

function memory() {
  const data = new Map();
  setSaveBackend("local", () => ({ get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) }));
  return data;
}
const match = (id, extra = {}) => ({ id, at: "2027-03-02T10:00:00Z", mode: "quick-duel", fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-006"], human: 0, winner: 0, rounds: 7, code: `PFR1${"x".repeat(40)}${id}`, event: "saga", ...extra });

test("keeps up to ten Story bouts, newest first, never twice; takes one out", () => {
  memory();
  try {
    assert.deepEqual(readBinder(), []);
    for (let index = 0; index < BINDER_LIMIT; index += 1) keepHighlight(match(`m${index}`), index ? "" : "The first");
    const binder = readBinder();
    assert.equal(binder.length, BINDER_LIMIT);
    assert.equal(binder.at(-1).label, "The first");
    assert.match(keepBlocker(binder, match("m11")), /holds 10/);
    assert.equal(keepHighlight(match("m11"), "").length, BINDER_LIMIT, "refused, unchanged");
    assert.equal(keepBlocker(binder, match("m3")), "Already in the binder");
    assert.equal(removeHighlight("m3").length, BINDER_LIMIT - 1);
    assert.equal(keepBlocker(readBinder(), match("m11")), null);
  } finally { resetSaveBackends(); }
});

test("never grows past 64 KB, and an unreadable record is an empty binder", () => {
  const data = memory();
  try {
    const big = match("big", { code: `PFR1${"y".repeat(BINDER_BYTES)}` });
    assert.equal(keepBlocker([], big), "No room left in the binder");
    data.set(BINDER_KEY, "{not json");
    assert.deepEqual(readBinder(), []);
    assert.equal(recordSpec(BINDER_KEY.split(":")[1])?.policy, "progress");
  } finally { resetSaveBackends(); }
});

test("only Story bouts are offered, and a watched Story bout's code replays", async () => {
  assert.deepEqual(storyBouts([match("a"), match("b", { event: "daily" }), match("c", { event: "story" }), match("d", { event: undefined })]).map((entry) => entry.id), ["a", "c"]);
  const TABLE = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
  const { session, game } = sagaBoutSession({ protagonistId: "DDB-CHR-CORE-001", opponentId: "DDB-CHR-CORE-006", difficulty: "student", seed: 9, seats: [{ hp: 25, maxHp: 25 }, { hp: 14, maxHp: 14 }] }, TABLE, { kind: "saga", id: "watch" });
  playToEnd(session, game);
  const code = await encodeReplay(session.save());
  assert.ok(code && code.length < 8 * 1024, "a bout's code is small: ten fit well inside 64 KB");
  const back = await decodeReplay(code);
  assert.equal(back.decisions.length, session.decisions.length);
});

test("a full binder on a veteran's phone stays home, and the cloud save stays inside 1 MB and 200 records (decision 309)", () => {
  const name = BINDER_KEY.split(":")[1];
  assert.equal(saveKey(name), BINDER_KEY);
  assert.match(name, CLOUD_RECORD_NAME, "the record name is one the database accepts");
  const storage = memoryStorage(veteranStorageEntries());
  setSaveBackend("local", () => storage);
  try {
    storage.removeItem(BINDER_KEY);
    // Ten real-sized replay codes (about 6 KB each), filling the binder close to its 64 KB cap.
    for (let index = 0; index < BINDER_LIMIT; index += 1) keepHighlight(match(`v${index}`, { code: `PFR1.z.${"q".repeat(6_000)}${index}` }), `Bout ${index}`);
    const binder = storage.getItem(BINDER_KEY);
    assert.equal(readBinder().length, BINDER_LIMIT);
    assert.ok(binder.length > BINDER_BYTES * 0.9 && new TextEncoder().encode(binder).length <= BINDER_BYTES, `${binder.length} bytes`);
    const records = listRecords(storage), stamps = readStamps(storage);
    assert.equal(travelsToCloud(name), false, "a heavy record never travels");
    const save = cloudSaveOf(records, stamps);
    assert.equal(name in save.keys, false);
    assert.equal(cloudSaveProblem(save), null);
    assert.ok(cloudSaveBytes(save) < CLOUD_SAVE_MAX_BYTES / 2, `${cloudSaveBytes(save)} bytes`);
    assert.ok(Object.keys(save.keys).length <= CLOUD_SAVE_MAX_RECORDS / 2);
    // Even if the binder did travel, the full veteran save would still be accepted.
    const worst = { ...save, keys: { ...save.keys, [name]: binder }, stamps: { ...save.stamps, [name]: "2026-12-12T06:04:00.000Z" } };
    assert.equal(cloudSaveProblem(worst), null);
    assert.ok(cloudSaveBytes(worst) < CLOUD_SAVE_MAX_BYTES && Object.keys(worst.keys).length <= CLOUD_SAVE_MAX_RECORDS);
  } finally { resetSaveBackends(); }
});
