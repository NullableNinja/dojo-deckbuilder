// Account slots, follow-ups (bug hunt 18): records whose owner was never written down, a second tab still holding the
// previous account's records, and the "You were signed out" note across the reload a sign-out makes.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { enterAccount, keptAccountId, leaveAccount, readSlotState, slotKey } from "../../app/platform/account-slots.ts";
import { crc32, economy } from "../../app/career/career.ts";
import { forgetAccountHere, rememberSignedOutNote, takeSignedOutNote } from "../../app/platform/cloud-runtime.ts";
import { SYNC_MESSAGES } from "../../app/platform/cloud-sync.ts";
import { movesWithPlayer } from "../../app/platform/save-manifest.ts";
import { applyRecords, listRecords, resetSaveBackends, runSaveMigrations, saveKey, saveStorage, setSaveBackend } from "../../app/platform/save-store.ts";
import { memoryStorage, veteranStorageEntries } from "../fixtures/veteran-device.mjs";

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const VETERAN = "c985fe8b-bc61-4c35-b7c7-8a92e3be4d32";
const CAREER = "paper-fu-career-v1", KATA = "paper-fu-kata-v1";
const inUse = (name) => saveStorage.getItem(saveKey(name));
const career = (profileId, merit) => {
  const state = { ...economy.newCareer({ profileId, createdAt: "2026-12-01T00:00:00Z", rngSeed: 7 }), merit };
  return JSON.stringify({ checksum: crc32(JSON.stringify(state)), data: state });
};
function device(entries) {
  const store = memoryStorage(entries);
  setSaveBackend("local", () => store);
  return store;
}
test.afterEach(() => resetSaveBackends());

/** Storage that refuses to grow: writes to the named records throw, the way a full browser store does. */
function fill(store, refuse) {
  const setItem = store.setItem;
  store.setItem = (key, value) => { if (refuse(key)) throw new Error("QuotaExceededError"); setItem(key, value); };
  return () => { store.setItem = setItem; };
}

/** A veteran's device from before slots, signed in (a kept session, a last-synced record in the old shape). */
function preSlotsDevice() {
  const store = device(veteranStorageEntries());
  store.setItem(saveKey("cloud-session-v1"), JSON.stringify({ userId: VETERAN }));
  store.setItem(saveKey("cloud-sync-v1"), JSON.stringify({ at: "2026-12-11T00:00:00.000Z", revision: 4 }));
  runSaveMigrations(store);
  return store;
}
/** Sign out as app/platform/cloud-runtime.ts does: the tokens go, the device forgets the account, then the slot switch. */
function signOutWith(store) {
  const account = keptAccountId();
  store.removeItem(saveKey("cloud-session-v1"));
  forgetAccountHere(null, account);
  return account;
}

// ---------- (a) Records whose owner was never written down ----------

test("a pre-slots device whose sign-out could not stash its records never offers them to the next account as the guest's", () => {
  const store = preSlotsDevice();
  const before = Object.fromEntries(Object.entries(listRecords(saveStorage)).filter(([name]) => movesWithPlayer(name) && name !== "paper-fu-picture-v1"));
  const account = signOutWith(store);
  const roomy = fill(store, (key) => key.includes("paper-fu-slot-v1."));
  assert.throws(() => leaveAccount(account), "the stash does not fit");

  store.setItem(saveKey("cloud-session-v1"), JSON.stringify({ userId: B }));
  assert.throws(() => enterAccount(B, { signingIn: true }), "still full: B's sign-in syncs nothing rather than mixing saves");
  assert.equal(readSlotState()?.owner, VETERAN, "the records are written down as the veteran's");
  for (const [name, value] of Object.entries(before)) assert.equal(inUse(name), value, `${name} untouched`);

  roomy();
  assert.equal(enterAccount(B, { signingIn: true }), "switched", "never 'offer': these were never a guest's");
  assert.equal(inUse(CAREER), null, "nothing of the veteran's is left in use for B");
  const kept = JSON.parse(store.getItem(slotKey(VETERAN))).records;
  for (const [name, value] of Object.entries(before)) assert.equal(kept[name], value, `${name} waits in the veteran's slot`);
});

test("when even the owner record cannot be written, the last account noted on the device still owns the records", () => {
  const store = preSlotsDevice();
  const account = signOutWith(store);
  const roomy = fill(store, (key) => key.includes("paper-fu-slot"));
  assert.throws(() => leaveAccount(account));
  assert.equal(readSlotState(), null, "no owner record could be written");
  roomy();

  store.setItem(saveKey("cloud-session-v1"), JSON.stringify({ userId: B }));
  assert.equal(enterAccount(B, { signingIn: true }), "switched", "the account noted at sign-out owns them: no guest offer");
  assert.ok(store.getItem(slotKey(VETERAN)), "kept in the veteran's slot");
  assert.equal(inUse(CAREER), null);

  // And the same account signing back in on a pre-slots device gets its records as they are, without being asked.
  const again = preSlotsDevice();
  const same = signOutWith(again);
  const full = fill(again, (key) => key.includes("paper-fu-slot"));
  assert.throws(() => leaveAccount(same));
  full();
  const veteranCareer = inUse(CAREER);
  again.setItem(saveKey("cloud-session-v1"), JSON.stringify({ userId: VETERAN }));
  assert.equal(enterAccount(VETERAN, { signingIn: true }), "ready");
  assert.equal(inUse(CAREER), veteranCareer);
});

test("progress from a device that was never signed in is still offered once", () => {
  device({ [saveKey(CAREER)]: career("guest-profile", 300) });
  assert.equal(enterAccount(A, { signingIn: true }), "offer");
});

// ---------- (b) A second tab still holding the previous account's records ----------

test("after B signs in on one tab, a second tab still holding A's records cannot write them back, and reloads", async () => {
  const store = device({ [saveKey(CAREER)]: career("a-profile", 900), [saveKey(KATA)]: "A's kata" });
  store.setItem(saveKey("cloud-session-v1"), JSON.stringify({ userId: A }));
  enterAccount(A);
  // Each tab runs its own copy of the storage adapter over the same device store.
  const tab2 = await import("../../app/platform/save-store.ts?second-tab");
  tab2.setSaveBackend("local", () => store);
  let reloads = 0;
  const stop = tab2.watchAccountSwitches(() => { reloads += 1; });
  const { watchAccountSwitches } = await import("../../app/platform/save-store.ts");
  const stopTab1 = watchAccountSwitches(() => assert.fail("the tab that switched never reloads itself for it"));
  try {
    tab2.saveStorage.setItem(saveKey(KATA), "A's kata, still A's");
    assert.equal(reloads, 0, "while A is in, the second tab writes as usual");

    leaveAccount(A);
    store.setItem(saveKey("cloud-session-v1"), JSON.stringify({ userId: B }));
    enterAccount(B, { signingIn: true });
    applyRecords({ [CAREER]: career("b-profile", 40) });
    saveStorage.setItem(saveKey(KATA), "B's kata");

    assert.throws(() => tab2.saveStorage.setItem(saveKey(KATA), "A's kata, from memory"));
    assert.deepEqual(tab2.applyRecords({ [CAREER]: career("a-profile", 950) }), []);
    assert.throws(() => tab2.saveStorage.removeItem(saveKey(KATA)));
    assert.equal(inUse(KATA), "B's kata", "B's records stand");
    assert.equal(JSON.parse(inUse(CAREER)).data.profileId, "b-profile");
    assert.ok(reloads >= 1, "the second tab is told to reload");
    tab2.saveStorage.setItem(saveKey("paper-fu-theme"), "dark");
    assert.equal(inUse("paper-fu-theme"), "dark", "device settings are nobody's: still written");
  } finally {
    stop();
    stopTab1();
    tab2.resetSaveBackends();
  }
});

test("every tab watches for account switches from the start of the visit, and reloads on one", () => {
  const runtime = readFileSync(new URL("../../app/platform/cloud-runtime.ts", import.meta.url), "utf8");
  assert.match(runtime, /watchAccountSwitches\(\(\) => window\.location\.reload\(\)\)/);
  const store = readFileSync(new URL("../../app/platform/save-store.ts", import.meta.url), "utf8");
  assert.match(store, /window\.addEventListener\("storage", onStorage\)/, "another tab's switch arrives as a storage event");
  assert.match(store, /event\.key === SLOTS_KEY/);
});

// ---------- (d) "You were signed out" across the reload ----------

test("the 'You were signed out' note survives the reload a sign-out makes, and shows once", () => {
  const visit = memoryStorage();
  setSaveBackend("visit", () => visit);
  assert.equal(takeSignedOutNote(), null);
  rememberSignedOutNote("signed-out");
  assert.equal(takeSignedOutNote(), SYNC_MESSAGES["signed-out"]);
  assert.equal(takeSignedOutNote(), null, "once");
  visit.setItem(saveKey("cloud-signed-out"), "<b>anything else</b>");
  assert.equal(takeSignedOutNote(), null, "only the site's own words are shown");

  const runtime = readFileSync(new URL("../../app/platform/cloud-runtime.ts", import.meta.url), "utf8");
  const letGo = runtime.slice(runtime.indexOf("async function letGo"), runtime.indexOf("export async function signOut"));
  assert.ok(letGo.indexOf("rememberSignedOutNote(") > 0 && letGo.indexOf("rememberSignedOutNote(") < letGo.indexOf("window.location.reload()"), "noted before the reload");
  assert.match(runtime, /const note = takeSignedOutNote\(\);/);
  assert.match(runtime, /if \(!session\) \{ await letGo\("signed-out", null\); return null; \}/, "a session the service ended says so too");
});
