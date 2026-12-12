// Account slots on a shared browser (app/platform/account-slots.ts): one account's career, name and progress never merge into
// another account's save. Each test drives the slot module and the real cloud sync (app/platform/cloud-sync.ts) against a
// memory store, with a fake cloud row per account, the way the sign-in and sign-out paths of app/platform/cloud-runtime.ts do.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { answerGuestOffer, dropAccount, enterAccount, GUEST, keptAccountId, leaveAccount, readSlotState, slotKey } from "../../app/platform/account-slots.ts";
import { crc32, economy } from "../../app/career/career.ts";
import { syncOnce, travelsToCloud } from "../../app/platform/cloud-sync.ts";
import { isExported, movesWithPlayer } from "../../app/platform/save-manifest.ts";
import { applyRecords, listRecords, readStamps, resetSaveBackends, runSaveMigrations, saveKey, saveStorage, setSaveBackend, setSaveClock } from "../../app/platform/save-store.ts";
import { memoryStorage, veteranStorageEntries } from "../fixtures/veteran-device.mjs";

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const CAREER = "paper-fu-career-v1", PROFILE = "paper-fu-user-profile-v1", KATA = "paper-fu-kata-v1", THEME = "paper-fu-theme";

let minute = 0;
function freshDevice(entries = {}) {
  const store = memoryStorage(entries);
  setSaveBackend("local", () => store);
  minute = 0;
  setSaveClock(() => new Date(Date.UTC(2026, 11, 12, 10, minute++)));
  return store;
}
test.afterEach(() => { resetSaveBackends(); setSaveClock(() => new Date()); });

const career = (profileId, merit) => {
  const state = { ...economy.newCareer({ profileId, createdAt: "2026-12-01T00:00:00Z", rngSeed: 7 }), merit };
  return JSON.stringify({ checksum: crc32(JSON.stringify(state)), data: state });
};
const careerOf = (text) => JSON.parse(text).data;
const profile = (name) => JSON.stringify({ name, avatar: "ink-fist" });
/** A player's own choice: written through the adapter, so it is stamped now, like any page's write. */
const play = (records) => { for (const [name, value] of Object.entries(records)) saveStorage.setItem(saveKey(name), value); };
const inUse = (name) => saveStorage.getItem(saveKey(name));

/** One account's row in the cloud (the database's revision check included). */
function cloudRow(keys = null, stamps = {}) {
  let row = keys ? { save: { format: "paper-fu-profile", version: 1, savedAt: "2026-12-01T00:00:00Z", keys, stamps }, revision: 1, updatedAt: "" } : null;
  return {
    get save() { return row?.save ?? null; },
    async load() { return row; },
    async store(save, expected) {
      if ((row?.revision ?? 0) !== expected) return { ok: false, reason: "conflict" };
      row = { save, revision: expected + 1, updatedAt: "" };
      return { ok: true, row };
    },
  };
}
const device = { read: () => ({ records: listRecords(saveStorage), stamps: readStamps() }), apply: (records, stamps) => { applyRecords(records, stamps); } };

/** What app/platform/cloud-runtime.ts does: keep the session, switch slots (answering the guest offer if asked), then sync. */
async function signIn(account, cloud, { answer } = {}) {
  saveStorage.setItem(saveKey("cloud-session-v1"), JSON.stringify({ userId: account }));
  const entry = enterAccount(account, { signingIn: true });
  if (entry === "offer") {
    if (answer === undefined) return entry;
    answerGuestOffer(account, answer);
  }
  await syncOnce(cloud, device);
  return entry;
}
function signOut() {
  const account = keptAccountId();
  saveStorage.removeItem(saveKey("cloud-session-v1"));
  return leaveAccount(account);
}

test("A signs out and B signs in on the same browser: B sees only B's records, and B's cloud save gets none of A's", async () => {
  freshDevice({ [saveKey(THEME)]: "dark" });
  const cloudA = cloudRow(), cloudB = cloudRow({ [CAREER]: career("b-profile", 40), [PROFILE]: profile("Bravo") }, { [PROFILE]: "2026-12-01T00:00:00.000Z" });

  assert.equal(await signIn(A, cloudA), "switched", "a new visitor's empty guest is not worth an offer");
  play({ [CAREER]: career("a-profile", 900), [PROFILE]: profile("Alpha"), [KATA]: "A's kata" });
  await syncOnce(cloudA, device);
  assert.ok(signOut(), "A's records were put away");
  assert.equal(inUse(CAREER), null, "guest state: A's career is no longer in use");
  assert.equal(inUse(PROFILE), null);

  assert.equal(await signIn(B, cloudB), "switched");
  assert.equal(careerOf(inUse(CAREER)).profileId, "b-profile");
  assert.equal(careerOf(inUse(CAREER)).merit, 40, "no A Merit merged in");
  assert.equal(JSON.parse(inUse(PROFILE)).name, "Bravo", "B keeps B's name");
  assert.equal(inUse(KATA), null, "no A progress in use");
  assert.equal(inUse(THEME), "dark", "the device's own settings stay");
  const uploaded = cloudB.save.keys;
  assert.equal(careerOf(uploaded[CAREER]).merit, 40);
  assert.equal(careerOf(uploaded[CAREER]).profileId, "b-profile");
  assert.equal(JSON.parse(uploaded[PROFILE]).name, "Bravo");
  assert.equal(uploaded[KATA], undefined, "A's progress never reaches B's cloud save");
  assert.ok(saveStorage.getItem(slotKey(A)), "A's slot waits on the device");
});

test("A signs back in afterwards: A's progress that never synced is there, and reaches A's cloud save", async () => {
  freshDevice();
  const cloudA = cloudRow(), cloudB = cloudRow({ [CAREER]: career("b-profile", 40) });
  await signIn(A, cloudA);
  play({ [CAREER]: career("a-profile", 900), [PROFILE]: profile("Alpha"), [KATA]: "A's kata" });
  await syncOnce(cloudA, device);
  play({ [KATA]: "A's kata, unsynced" });
  const stampedAt = readStamps()[KATA];
  signOut();
  await signIn(B, cloudB);
  signOut();

  assert.equal(await signIn(A, cloudA), "switched");
  assert.equal(inUse(KATA), "A's kata, unsynced");
  assert.equal(readStamps()[KATA], stampedAt, "the change time came back with it, so it still wins over the older cloud copy");
  assert.equal(JSON.parse(inUse(PROFILE)).name, "Alpha");
  assert.equal(careerOf(inUse(CAREER)).merit, 900);
  assert.equal(cloudA.save.keys[KATA], "A's kata, unsynced");
  assert.equal(saveStorage.getItem(slotKey(A)), null, "the stash is dropped once its records are back in use");
});

test("deleting A takes A's records and A's slot off the device, and brings the guest's back", async () => {
  freshDevice({ [saveKey(CAREER)]: career("guest-profile", 0), [saveKey(KATA)]: "guest kata" });
  const cloudA = cloudRow({ [CAREER]: career("a-profile", 900) });
  await signIn(A, cloudA);
  play({ [KATA]: "A's kata" });
  assert.equal(dropAccount(keptAccountId()), true);
  assert.equal(saveStorage.getItem(slotKey(A)), null);
  assert.equal(inUse(KATA), "guest kata", "the guest's records are back in use");
  assert.equal(careerOf(inUse(CAREER)).profileId, "guest-profile");
  assert.equal(Object.values(listRecords(saveStorage)).some((text) => text.includes("a-profile") || text.includes("A's kata")), false, "nothing of A's is left");
  assert.equal(readSlotState().owner, null);

  // A slot kept while signed out goes too.
  freshDevice();
  await signIn(A, cloudRow());
  play({ [KATA]: "A's kata" });
  signOut();
  assert.ok(saveStorage.getItem(slotKey(A)));
  dropAccount(A);
  assert.equal(saveStorage.getItem(slotKey(A)), null);
});

test("a guest's progress is offered once to the first account: Yes merges it into the account", async () => {
  freshDevice({ [saveKey(CAREER)]: career("guest-profile", 300), [saveKey(KATA)]: "guest kata" });
  const cloudA = cloudRow({ [CAREER]: career("a-profile", 1000), [PROFILE]: profile("Alpha") });
  assert.equal(await signIn(A, cloudA), "offer");
  assert.equal(cloudA.save.keys[KATA], undefined, "nothing syncs while the offer waits");
  assert.equal(enterAccount(A), "offer", "a reload while it waits asks again");

  assert.equal(answerGuestOffer(A, true), true);
  await syncOnce(cloudA, device);
  assert.equal(cloudA.save.keys[KATA], "guest kata", "the guest's progress joined the account");
  assert.equal(careerOf(cloudA.save.keys[CAREER]).merit, 1000, "the career merge keeps the higher counts");
  assert.equal(careerOf(inUse(CAREER)).profileId, "a-profile", "the account's career id wins, as in every merge");
  assert.equal(answerGuestOffer(A, false), false, "answered once");

  signOut();
  assert.equal(await signIn(B, cloudRow()), "switched", "the next account is not asked again");
});

test("a guest's progress is offered once: No keeps it as the guest's, the account starts from its cloud save, and the guest's comes back on sign-out", async () => {
  freshDevice({ [saveKey(CAREER)]: career("guest-profile", 300), [saveKey(KATA)]: "guest kata", [saveKey(PROFILE)]: profile("Guesty") });
  const cloudA = cloudRow({ [CAREER]: career("a-profile", 1000), [PROFILE]: profile("Alpha") });
  assert.equal(await signIn(A, cloudA, { answer: false }), "offer");
  assert.equal(careerOf(inUse(CAREER)).merit, 1000);
  assert.equal(careerOf(inUse(CAREER)).profileId, "a-profile");
  assert.equal(JSON.parse(inUse(PROFILE)).name, "Alpha");
  assert.equal(inUse(KATA), null);
  assert.equal(cloudA.save.keys[KATA], undefined, "the guest's progress stayed out of the account");
  assert.equal(careerOf(cloudA.save.keys[CAREER]).merit, 1000);

  signOut();
  assert.equal(inUse(KATA), "guest kata");
  assert.equal(careerOf(inUse(CAREER)).merit, 300);
  assert.equal(JSON.parse(inUse(PROFILE)).name, "Guesty");
  assert.equal(saveStorage.getItem(slotKey(GUEST)), null);
  assert.equal(await signIn(B, cloudRow()), "switched", "offered once only");
  assert.ok(saveStorage.getItem(slotKey(GUEST)), "the guest's progress waits again while B is in");
});

test("a veteran's signed-in device from before slots keeps every record as its account's, through sign-out and back", async () => {
  const VETERAN = "c985fe8b-bc61-4c35-b7c7-8a92e3be4d32";
  const store = freshDevice(veteranStorageEntries());
  store.setItem(saveKey("cloud-session-v1"), JSON.stringify({ userId: VETERAN }));
  runSaveMigrations(store);
  const before = listRecords(saveStorage), stampsBefore = readStamps();

  assert.equal(enterAccount(VETERAN), "ready", "a kept session adopts the records in use");
  assert.deepEqual(readSlotState(), { owner: VETERAN, guestOffered: true, pending: null });
  const after = listRecords(saveStorage);
  delete after["paper-fu-slots-v1"];
  assert.deepEqual(after, before, "nothing moved");

  signOut();
  const players = Object.keys(before).filter(movesWithPlayer);
  assert.ok(players.includes(CAREER) && players.includes(PROFILE) && players.includes("paper-fu-picture-v1"));
  for (const name of players) assert.equal(inUse(name), null, `${name} is put away`);
  assert.equal(inUse(THEME), "dark", "device settings stay");

  await signIn(B, cloudRow({ [CAREER]: career("b-profile", 5) }));
  assert.equal(careerOf(inUse(CAREER)).profileId, "b-profile");
  signOut();

  const veteranCloud = cloudRow();
  assert.equal(enterAccount(VETERAN, { signingIn: true }), "switched");
  for (const name of players) {
    assert.equal(inUse(name), before[name], `${name} came back as it was`);
    if (stampsBefore[name]) assert.equal(readStamps()[name], stampsBefore[name], `${name} kept its change time`);
  }
  await syncOnce(veteranCloud, device);
  assert.equal(careerOf(veteranCloud.save.keys[CAREER]).merit, 48_000);
});

test("a switch that cannot be stashed (storage full) changes nothing in use", () => {
  const store = freshDevice({ [saveKey(CAREER)]: career("a-profile", 900), [saveKey(KATA)]: "A's kata" });
  store.setItem(saveKey("paper-fu-slots-v1"), JSON.stringify({ version: 1, owner: A, guestOffered: true, pending: null }));
  const setItem = store.setItem;
  store.setItem = (key, value) => { if (key.includes("paper-fu-slot-v1.")) throw new Error("QuotaExceededError"); setItem(key, value); };
  assert.throws(() => enterAccount(B, { signingIn: true }));
  assert.equal(inUse(KATA), "A's kata");
  assert.equal(readSlotState().owner, A, "still marked as A's, so they never merge into B's save");
});

test("slot records stay on the device, and the slot code loads with the sign-in paths only", () => {
  for (const name of ["paper-fu-slots-v1", "paper-fu-slot-v1.guest", `paper-fu-slot-v1.${A}`]) {
    assert.equal(movesWithPlayer(name), false, name);
    assert.equal(isExported(name), false, `${name} never travels in a save file`);
    assert.equal(travelsToCloud(name), false, `${name} never reaches the cloud`);
  }
  const runtime = readFileSync(new URL("../../app/platform/cloud-runtime.ts", import.meta.url), "utf8");
  assert.doesNotMatch(runtime, /^import [^\n]*account-slots/m, "no static import in the shell");
  assert.match(runtime, /import\("\.\/account-slots\.ts"\)/);
});
