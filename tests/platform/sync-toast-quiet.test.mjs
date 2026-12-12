// Owner bug: on one phone, "Progress arrived from your other device. Refresh to see it everywhere." came back every couple
// of minutes with no second device. The career store wrote its career in another form than the cloud merge
// (economy.mergeCareers) makes (defaults missing, keys in another order), and the sync compared text: after every career
// write the next sync re-applied the same career, counted it as arrived, uploaded it again and toasted.
//
// Pinned here: a career is compared by what it holds; the store writes the merge's own form; only progress the cloud
// really changed counts as arrived; a merge that updates in place says nothing; the refresh note shows once a visit and
// never over a bout, Autopilot or a pack; and real progress from another device still arrives, with nothing lost.
import test from "node:test";
import assert from "node:assert/strict";
import { CAREER_KEY, canonicalCareer, careerRecordText, createCareerStore, crc32, economy, parseStoredRecord } from "../../app/career/career.ts";
import { sameRecord, syncOnce } from "../../app/platform/cloud-sync.ts";
import { noticeArrival, resetSyncNotice } from "../../app/platform/sync-notice.ts";
import { resetSaveBackends, setSaveBackend, showLive } from "../../app/platform/save-store.ts";
import { holdShell, resetShellBusyForTests } from "../../app/shell/shell-busy.ts";
import { databaseRefusal } from "../fixtures/cloud-database.mjs";
import { memoryStorage } from "../fixtures/veteran-device.mjs";

const CAREER = "paper-fu-career-v1";
const SOURCE = "device:phone";
const at = new Date("2026-12-12T12:00:00Z");

/** A career as an older career store wrote it: defaults left out, keys in its own order (the bug's shape). */
function looseCareerText({ merit = 0, wins = 0, opened = [], profileId = "p1" } = {}) {
  const base = economy.settle({ ...economy.migrateToOneCollection(economy.newCareer({ profileId, createdAt: "2026-12-01T00:00:00Z", rngSeed: 5 })).state, ledgerSource: SOURCE }).state;
  const { ledgerSource: _device, foils: _foils, usage: _usage, timesheet: _timesheet, claimedGrants: _grants, storyFinishes: _finishes, ...rest } = base;
  const state = { ...Object.fromEntries(Object.entries(rest).reverse()), merit, opened: [...new Set([...base.opened, ...opened])], stats: { wins, losses: 0, byMode: {} } };
  return JSON.stringify({ checksum: crc32(JSON.stringify(state)), data: state });
}

function fakeBackend() {
  const db = { row: null, writes: 0 };
  return {
    db,
    async load() { return db.row && structuredClone(db.row); },
    async store(save, expected) {
      if (databaseRefusal(save)) return { ok: false, reason: "refused" };
      if ((db.row?.revision ?? 0) !== expected) return { ok: false, reason: "conflict" };
      db.writes += 1;
      db.row = { save: structuredClone(save), revision: expected + 1, updatedAt: at.toISOString() };
      return { ok: true, row: structuredClone(db.row) };
    },
  };
}

/** A device whose career lives in a real career store, applied the way app/platform/cloud-runtime.ts applies it. */
function storeDevice(entries = {}, source = SOURCE) {
  const storage = memoryStorage(entries);
  storage.setItem("paper-fu:paper-fu-career-v1-source", source);
  const store = createCareerStore({ storage: () => storage, now: () => at, random: () => 0.5 });
  let reloads = 0;
  const read = () => {
    const records = {};
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (key.startsWith("paper-fu:")) records[key.slice("paper-fu:".length)] = storage.getItem(key);
    }
    return { records, stamps: {} };
  };
  return {
    store, storage,
    get reloads() { return reloads; },
    device: {
      read,
      apply(records) { for (const [name, value] of Object.entries(records)) storage.setItem(`paper-fu:${name}`, value); if (CAREER in records) { reloads += 1; store.reload(); } },
      ledgerSource: () => store.ledgerSource(),
    },
  };
}

/** A device holding plain records (no store), for the older career form. */
function plainDevice(records) {
  const state = { records: { ...records }, applied: [] };
  return { state, read: () => ({ records: { ...state.records }, stamps: {} }), apply(changes) { state.applied.push(...Object.keys(changes)); Object.assign(state.records, changes); }, ledgerSource: () => SOURCE };
}

test("a career is compared by what it holds: the older form and the merge's form of one career are the same record", () => {
  const loose = looseCareerText({ merit: 300 });
  const canonical = careerRecordText(canonicalCareer(parseStoredRecord(loose), SOURCE));
  assert.notEqual(loose, canonical, "the bug's precondition: the texts differ");
  assert.ok(sameRecord(CAREER, loose, canonical, SOURCE));
  assert.ok(!sameRecord(CAREER, loose, looseCareerText({ merit: 301 }), SOURCE), "a Merit point is a real change");
  assert.ok(!sameRecord("paper-fu-theme", "dark", "light"), "every other record still compares by its text");
});

test("the career store writes the merge's own form, and writing it again changes nothing", () => {
  const phone = storeDevice({ [CAREER_KEY]: looseCareerText({ merit: 120 }) });
  phone.store.setOpenDojo(true);
  const written = phone.storage.getItem(CAREER_KEY);
  const state = parseStoredRecord(written);
  assert.equal(written, careerRecordText(canonicalCareer(state, SOURCE)), "stored text is canonical");
  for (const field of ["foils", "usage", "timesheet", "claimedGrants", "storyFinishes"]) assert.ok(field in JSON.parse(written).data, `${field} is filled in`);
  assert.equal(state.merit, 120, "nothing is lost on the way");
  assert.equal(state.openDojo, true);
});

test("a write this device pushed does not come back as 'arrived' (no toast on the same device)", async () => {
  const backend = fakeBackend();
  const phone = storeDevice();
  phone.store.get();
  assert.equal((await syncOnce(backend, phone.device)).status, "synced");
  for (let round = 0; round < 4; round += 1) {
    phone.store.noteModesUsed([`mode-${round}`]); // a career write on this device, as after a bout
    const writes = backend.db.writes;
    const result = await syncOnce(backend, phone.device);
    assert.deepEqual(result.applied, [], `round ${round}: nothing arrived from the cloud`);
    assert.equal(backend.db.writes, writes + 1, "the new progress is uploaded once");
    const again = await syncOnce(backend, phone.device);
    assert.deepEqual(again.applied, []);
    assert.equal(again.status, "up-to-date", "and never a second, redundant revision");
  }
  assert.equal(phone.reloads, 0, "the career store was never re-applied");
});

test("a career written in the older form (before this fix) never re-applies or re-uploads after its first sync", async () => {
  const backend = fakeBackend();
  const phone = plainDevice({ [CAREER]: looseCareerText({ merit: 50 }) });
  await syncOnce(backend, phone);
  phone.state.records[CAREER] = looseCareerText({ merit: 50 }); // the old store writes its own form again
  const writes = backend.db.writes;
  const result = await syncOnce(backend, phone);
  assert.deepEqual(result.applied, []);
  assert.equal(result.status, "up-to-date");
  assert.equal(backend.db.writes, writes, "no redundant revision");
  assert.deepEqual(phone.state.applied, []);
});

test("real progress from another device still arrives, and is the only thing reported as arrived", async () => {
  const backend = fakeBackend();
  const phone = storeDevice({}, "device:phone");
  const laptop = storeDevice({}, "device:laptop");
  phone.store.get();
  await syncOnce(backend, phone.device);
  await syncOnce(backend, laptop.device);
  laptop.store.noteModesUsed(["ladder"]);
  await syncOnce(backend, laptop.device);
  const result = await syncOnce(backend, phone.device);
  assert.deepEqual(result.applied, [CAREER]);
  assert.ok(phone.store.get().state.modesUsed.includes("ladder"), "the phone's store reads the laptop's change in place");
  assert.equal(phone.reloads, 1);
  assert.deepEqual((await syncOnce(backend, phone.device)).applied, [], "and only once");
});

test("no data-loss path: both devices' unsynced progress survives, on both devices and in the cloud", async () => {
  const backend = fakeBackend();
  const phone = plainDevice({ [CAREER]: looseCareerText({ merit: 900, opened: ["DDB-ATK-CORE-001"] }), "paper-fu-kata-v1": "phone kata" });
  await syncOnce(backend, phone);
  const laptop = plainDevice({ [CAREER]: looseCareerText({ wins: 7, opened: ["DDB-ATK-CORE-002"] }) });
  await syncOnce(backend, laptop);
  phone.state.records[CAREER] = looseCareerText({ merit: 950, opened: ["DDB-ATK-CORE-001", "DDB-ATK-CORE-003"] });
  const result = await syncOnce(backend, phone);
  assert.deepEqual(result.applied, [CAREER], "the laptop's wins arrive on the phone");
  for (const records of [phone.state.records, backend.db.row.save.keys]) {
    const career = parseStoredRecord(records[CAREER]);
    assert.equal(career.merit, 950);
    assert.equal(career.stats.wins, 7);
    for (const card of ["DDB-ATK-CORE-001", "DDB-ATK-CORE-002", "DDB-ATK-CORE-003"]) assert.ok(career.opened.includes(card), card);
  }
  assert.equal(backend.db.row.save.keys["paper-fu-kata-v1"], "phone kata");
  await syncOnce(backend, laptop);
  assert.equal(parseStoredRecord(laptop.state.records[CAREER]).merit, 950, "and reaches the laptop");
});

// ---------- The note (app/platform/sync-notice.ts; more in tests/platform/sync-notice.test.mjs) ----------

function freshVisit() {
  resetSyncNotice();
  resetShellBusyForTests();
  setSaveBackend("visit", () => memoryStorage());
}
test.afterEach(() => { resetSyncNotice(); resetShellBusyForTests(); resetSaveBackends(); });

test("a remote write that merges into the career or a record shown live updates silently", () => {
  freshVisit();
  let shown = 0;
  const release = showLive("paper-fu-theme"); // a watched record (app/result/watched-record.ts) registers itself
  assert.equal(noticeArrival([CAREER], () => { shown += 1; }), "silent");
  assert.equal(noticeArrival([CAREER, "paper-fu-theme"], () => { shown += 1; }), "silent");
  release();
  assert.equal(noticeArrival(["paper-fu-theme"], () => { shown += 1; }), "shown", "once nothing shows it live, a refresh is needed");
  assert.equal(shown, 1);
});

test("a dismissed note stays dismissed for the visit, however many syncs bring progress", () => {
  freshVisit();
  let shown = 0;
  assert.equal(noticeArrival([], () => { shown += 1; }), "silent", "nothing arrived, nothing said");
  noticeArrival([CAREER, "paper-fu-kata-v1"], () => { shown += 1; });
  for (let sync = 0; sync < 10; sync += 1) noticeArrival(["paper-fu-kata-v1", "paper-fu-daily-v1"], () => { shown += 1; });
  assert.equal(shown, 1);
});

test("held behind a bout, then a modal: shown once the shell is quiet, and only once", () => {
  freshVisit();
  let shown = 0;
  const bout = holdShell("match");
  noticeArrival(["paper-fu-kata-v1"], () => { shown += 1; });
  const modal = holdShell("modal");
  bout();
  assert.equal(shown, 0, "still busy");
  modal();
  assert.equal(shown, 1);
  holdShell("match")();
  assert.equal(shown, 1, "and not again");
});
