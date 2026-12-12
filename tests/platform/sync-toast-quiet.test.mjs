// "Progress arrived from your other device" (owner, Dec 12: "I get this toast every couple minutes... Can we suppress
// that?"). The cause: the career this device stores is spelled differently from the merge's (defaults filled in, keys in
// another order), so every sync after a career change counted this device's own career as arrived, wrote it back and
// uploaded it twice. Careers now compare by content; the career updates in place; any other arrival offers one note a
// visit, and never over a bout, Autopilot or a pack opening.
import test from "node:test";
import assert from "node:assert/strict";
import { careerRecordText, careerStore, parseStoredRecord } from "../../app/career/career.ts";
import { sameCareer, syncOnce } from "../../app/platform/cloud-sync.ts";
import { applyRecords, listRecords, readStamps, resetSaveBackends, saveKey, saveStorage, setSaveBackend } from "../../app/platform/save-store.ts";
import { noticeArrival, resetSyncNotice } from "../../app/platform/sync-notice.ts";
import { holdShell, resetShellBusyForTests } from "../../app/shell/shell-busy.ts";
import { memoryStorage } from "../fixtures/veteran-device.mjs";

const CAREER = "paper-fu-career-v1";
const receipt = () => ({ matchId: `m-${Math.random()}`, mode: "quick-duel", table: "vs-bots", result: "win", rounds: 6, difficulty: "certified", promotions: 0, opponents: 1 });

/** A cloud with one row, as the service keeps it: a revision that must match on every write. */
function memoryCloud() {
  const cloud = { row: null, writes: 0 };
  cloud.load = async () => cloud.row;
  cloud.store = async (save, expected) => {
    if ((cloud.row?.revision ?? 0) !== expected) return { ok: false, reason: "conflict" };
    cloud.writes += 1;
    cloud.row = { save, revision: expected + 1, updatedAt: "2026-12-12T00:00:00.000Z" };
    return { ok: true, row: cloud.row };
  };
  return cloud;
}
/** This device as app/platform/cloud-runtime.ts wires it: the real save store and career store. */
function thisDevice() {
  const local = memoryStorage(), visit = memoryStorage();
  setSaveBackend("local", () => local);
  setSaveBackend("visit", () => visit);
  careerStore.reload();
  careerStore.get();
  return {
    local,
    read: () => ({ records: listRecords(saveStorage), stamps: readStamps() }),
    apply(records, stamps) { applyRecords(records, stamps); if (CAREER in records) careerStore.reload(); },
    ledgerSource: () => careerStore.ledgerSource(),
  };
}
test.afterEach(() => { resetSaveBackends(); resetSyncNotice(); resetShellBusyForTests(); careerStore.reload(); });

test("a career spelled differently is the same career", () => {
  const device = thisDevice();
  const stored = device.local.getItem(saveKey(CAREER));
  const state = parseStoredRecord(stored);
  const respelled = careerRecordText(Object.fromEntries(Object.entries(state).reverse()));
  assert.notEqual(respelled, stored);
  assert.ok(sameCareer(stored, respelled), "keys in another order");
  assert.ok(!sameCareer(stored, careerRecordText({ ...state, merit: state.merit + 1 })), "a real change is a change");
});

test("this device's own writes never come back as arrived: no toast, and one upload per change", async () => {
  const device = thisDevice(), cloud = memoryCloud();
  const shown = [];
  const sync = async () => { const result = await syncOnce(cloud, device); noticeArrival(result.applied, () => shown.push(result.applied)); return result; };
  assert.deepEqual((await sync()).applied, []);
  assert.equal((await sync()).status, "up-to-date", "nothing changed: nothing is uploaded again");
  for (let match = 0; match < 3; match += 1) {
    careerStore.recordMatch(receipt());
    const writes = cloud.writes;
    const after = await sync();
    assert.deepEqual(after.applied, [], "the device's own match is not 'progress from another device'");
    assert.equal(cloud.writes, writes + 1, "uploaded once");
    assert.equal((await sync()).status, "up-to-date");
  }
  assert.deepEqual(shown, [], "no toast at all");
});

test("a remote career change that merges cleanly updates in place, silently", async () => {
  const device = thisDevice(), cloud = memoryCloud();
  await syncOnce(cloud, device);
  // Another device wins a bout and uploads: the cloud's career gains Merit and a receipt.
  const theirs = parseStoredRecord(cloud.row.save.keys[CAREER]);
  const elsewhere = careerRecordText({ ...theirs, merit: theirs.merit + 150, receipts: [...theirs.receipts, { ...receipt(), day: "2026-12-12", at: "2026-12-12T00:00:00.000Z" }] });
  cloud.row = { ...cloud.row, save: { ...cloud.row.save, keys: { ...cloud.row.save.keys, [CAREER]: elsewhere } } };
  const before = careerStore.get().state.merit;
  const result = await syncOnce(cloud, device);
  assert.deepEqual(result.applied, [CAREER]);
  assert.equal(careerStore.get().state.merit, before + 150, "the career store already shows it: no reload needed");
  let shown = 0;
  assert.equal(noticeArrival(result.applied, () => { shown += 1; }), "silent");
  assert.equal(shown, 0);
});

test("anything a page reads once offers one note a visit: dismissed or used, it stays away", () => {
  thisDevice();
  let shown = 0;
  const show = () => { shown += 1; };
  assert.equal(noticeArrival(["paper-fu-kata-v1"], show), "shown");
  assert.equal(noticeArrival(["paper-fu-kata-v1", CAREER], show), "already", "dismissed: quiet for the rest of the visit");
  resetSyncNotice(); // the Refresh it offers: a new page, the same tab
  assert.equal(noticeArrival(["paper-fu-field-test-v1"], show), "already", "still this visit");
  assert.equal(shown, 1);
});

test("the note never interrupts a bout, Autopilot or a pack opening: it waits, then shows once", () => {
  thisDevice();
  let shown = 0;
  const show = () => { shown += 1; };
  for (const reason of ["match", "autopilot", "pack"]) {
    resetSyncNotice();
    setSaveBackend("visit", () => memoryStorage()); // a new visit for each case
    const release = holdShell(reason);
    assert.equal(noticeArrival(["paper-fu-kata-v1"], show), "held", reason);
    assert.equal(noticeArrival(["paper-fu-kata-v1"], show), "held", `${reason}: a second arrival waits too`);
    const before = shown;
    release();
    assert.equal(shown, before + 1, `${reason}: shown once, after it ended`);
  }
});
