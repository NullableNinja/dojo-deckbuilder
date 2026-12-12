// Save files and transfer codes never carry the account id, and a loaded save is offered to the first account that
// signs in on its new browser, whichever account that is (bug hunt 20). `cloud-sync-v1` (the last sync and whose
// account it was) is this device's bookkeeping: never exported, and ignored in a save file made by an older build.
import assert from "node:assert/strict";
import test from "node:test";
import { enterAccount, readSlotState } from "../../app/platform/account-slots.ts";
import { crc32, economy } from "../../app/career/career.ts";
import { forgetAccountHere } from "../../app/platform/cloud-runtime.ts";
import { bundleToFile, collectBundle, decodeTransfer, encodeTransfer, loadBundle } from "../../app/platform/profile-bundle.ts";
import { isExported } from "../../app/platform/save-manifest.ts";
import { resetSaveBackends, saveKey, setSaveBackend } from "../../app/platform/save-store.ts";
import { memoryStorage } from "../fixtures/veteran-device.mjs";

const A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa", B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
const CAREER = "paper-fu-career-v1";
const career = (merit) => {
  const state = { ...economy.newCareer({ profileId: "p1", createdAt: "2026-12-01T00:00:00Z", rngSeed: 7 }), merit };
  return JSON.stringify({ checksum: crc32(JSON.stringify(state)), data: state });
};
function device(entries = {}) {
  const store = memoryStorage(entries);
  setSaveBackend("local", () => store);
  return store;
}
test.afterEach(() => resetSaveBackends());

/** Account A's browser: progress, a kept session, the last sync and the slot record all naming A. */
function signedInAsA() {
  return device({
    [saveKey(CAREER)]: career(1200),
    [saveKey("paper-fu-theme")]: "dark",
    [saveKey("cloud-session-v1")]: JSON.stringify({ userId: A }),
    [saveKey("cloud-sync-v1")]: JSON.stringify({ at: "2026-12-12T00:00:00.000Z", revision: 9, account: A }),
    [saveKey("paper-fu-slots-v1")]: JSON.stringify({ version: 1, owner: A, guestOffered: true, pending: null }),
  });
}

test("the last-sync record is device bookkeeping: never exported", () => {
  assert.equal(isExported("cloud-sync-v1"), false);
});

test("a save file and a transfer code never carry the account id, signed in or signed out", async () => {
  const store = signedInAsA();
  const check = async (when) => {
    for (const bundle of [collectBundle(store), collectBundle(store, { light: true })]) {
      assert.ok(bundle.keys[CAREER], `${when}: the progress travels`);
      assert.equal(bundle.keys["cloud-sync-v1"], undefined, `${when}: the last-sync record stays behind`);
      assert.ok(!bundleToFile(bundle).includes(A), `${when}: no account id in the save file`);
      assert.ok(!JSON.stringify(await decodeTransfer(await encodeTransfer(bundle))).includes(A), `${when}: no account id in the transfer code`);
    }
  };
  await check("signed in");
  store.removeItem(saveKey("cloud-session-v1"));
  forgetAccountHere(null, A); // signing out keeps only the note of whose records these were
  assert.match(store.getItem(saveKey("cloud-sync-v1")), new RegExp(A), "the note stays on this device");
  await check("signed out");
});

test("a save loaded on a fresh browser is offered to the account that signs in there", async () => {
  const bundle = collectBundle(signedInAsA());
  const fresh = device();
  await loadBundle(bundle, fresh);
  assert.equal(fresh.getItem(saveKey("cloud-sync-v1")), null);
  assert.equal(enterAccount(A, { signingIn: true }), "offer");
  assert.equal(readSlotState()?.pending, A);
  assert.ok(fresh.getItem(saveKey(CAREER)), "the progress stays in use while the offer waits");
});

test("a save loaded on a fresh browser is offered to a different account too, never put away as another's", async () => {
  const bundle = collectBundle(signedInAsA());
  const fresh = device();
  await loadBundle(bundle, fresh);
  assert.equal(enterAccount(B, { signingIn: true }), "offer");
  assert.equal(readSlotState()?.pending, B);
  assert.equal(JSON.parse(fresh.getItem(saveKey(CAREER))).data.merit, 1200, "the loaded progress is still the one in use");
  assert.ok(![...fresh.map.keys()].some((key) => key.includes(`paper-fu-slot-v1.${A}`) || key.endsWith("paper-fu-slot-v1.guest")), "nothing was stashed");
});

test("a save file from an older build that carried the last-sync record loads without it", async () => {
  const old = { ...collectBundle(signedInAsA()) };
  old.keys = { ...old.keys, "cloud-sync-v1": JSON.stringify({ at: "2026-12-12T00:00:00.000Z", revision: 9, account: A }) };
  const fresh = device();
  await loadBundle(old, fresh);
  assert.equal(fresh.getItem(saveKey("cloud-sync-v1")), null, "ignored on the way in");
  assert.ok(![...fresh.map.values()].some((value) => value.includes(A)), "no account id reaches the new browser");
  assert.equal(enterAccount(B, { signingIn: true }), "offer");
});

test("no export carries this device's ledger source or an account id, even after a save was loaded here", async () => {
  // A loaded save lands through careerStore.mergedWith, which books the wallet to this device's ledger source.
  const fresh = device({ [saveKey("cloud-session-v1")]: JSON.stringify({ userId: B }), [saveKey("cloud-sync-v1")]: JSON.stringify({ account: B }) });
  await loadBundle(collectBundle(signedInAsA()), fresh);
  const own = fresh.getItem(saveKey("paper-fu-career-v1-source"));
  assert.equal(JSON.parse(fresh.getItem(saveKey(CAREER))).data.ledgerSource, undefined, "the stored career never holds the device's source");
  for (const bundle of [collectBundle(fresh), collectBundle(fresh, { light: true })]) {
    for (const text of [bundleToFile(bundle), JSON.stringify(await decodeTransfer(await encodeTransfer(bundle)))]) {
      assert.ok(!text.includes("ledgerSource"), "no ledger-source field travels");
      assert.ok(!text.includes(A) && !text.includes(B), "no account id travels");
    }
    assert.equal(bundle.keys["paper-fu-career-v1-source"], undefined, own ? `the device's source (${own}) stays behind` : "no source record travels");
  }
});
