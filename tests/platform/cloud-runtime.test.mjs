// Cloud sync on this device (app/platform/cloud-runtime.ts): what signing out leaves behind, a sign-out that lands while a sync
// is running, and what the ID card says after the first sync of a sign-in. The service is never reached under Node
// (no cloud settings), so the parts that need it are checked in the source.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { arrivalAfterSignIn, forgetAccountHere, useCloudStatus } from "../../app/platform/cloud-runtime.ts";
import { entitlements } from "../../app/platform/account-identity.ts";
import { PICTURE_RECORD } from "../../app/platform/picture-store.ts";
import { resetSaveBackends, saveKey, setSaveBackend } from "../../app/platform/save-store.ts";
import { ACCOUNT_ONLY_RECORDS } from "../../app/platform/save-manifest.ts";

const runtime = readFileSync(new URL("../../app/platform/cloud-runtime.ts", import.meta.url), "utf8");
function device(entries = {}) {
  const data = new Map(Object.entries(entries));
  const store = { get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => { data.set(key, String(value)); }, removeItem: (key) => { data.delete(key); }, data };
  setSaveBackend("local", () => store);
  return store;
}
test.afterEach(() => resetSaveBackends());

test("signing out takes the account-only picture off the device, so the next account never inherits it", () => {
  assert.deepEqual(ACCOUNT_ONLY_RECORDS, [PICTURE_RECORD]);
  const store = device({ [saveKey(PICTURE_RECORD)]: "{\"source\":\"upload\"}", [saveKey("cloud-sync-v1")]: "{}", [saveKey("paper-fu-theme")]: "dark" });
  entitlements.set(["founder"]);
  forgetAccountHere();
  assert.equal(store.data.has(saveKey(PICTURE_RECORD)), false, "the picture belongs to the account");
  assert.equal(store.data.has(saveKey("cloud-sync-v1")), false);
  assert.equal(store.data.get(saveKey("paper-fu-theme")), "dark", "the device's own progress stays");
  assert.deepEqual(entitlements.get(), []);
  const signOut = runtime.slice(runtime.indexOf("export async function signOut"), runtime.indexOf("export async function downloadCloudData"));
  assert.match(signOut, /await \(await cloud\(\)\)\.signOut\(\);\n\s+await letGo\(null, account\);/, "Sign out forgets the account, then puts its records away");
  assert.match(runtime, /async function letGo[^]*?forgetAccountHere\(reason \? SYNC_MESSAGES\[reason\] : null, owner\);[^]*?leaveAccount\(owner\)[^]*?window\.location\.reload\(\)/);
  const remove = runtime.slice(runtime.indexOf("export async function deleteCloudAccount"), runtime.indexOf("export async function answerGuestOffer"));
  assert.match(remove, /deleteAccount\(\);\n\s+forgetAccountHere\(\);\n\s+try \{ if \(slots\.dropAccount\(account\)\)/, "Delete forgets the account, then drops its records and slot");
});

test("only the signed-in account's own records meet its cloud save: the slot switch comes before any sync", () => {
  const sync = runtime.slice(runtime.indexOf("export function syncNow"), runtime.indexOf("const syncSchedule"));
  const entered = sync.indexOf("await enterSlot(session.userId)"), synced = sync.indexOf("await syncOnce(");
  assert.ok(entered > 0 && entered < synced, "the switch runs before the sync");
  assert.match(sync, /if \(entry === "offer"\) \{[^\n]*offerWaiting: true[^\n]*return null; \}/, "nothing syncs while the guest offer waits");
  assert.match(sync, /catch \{ setStatus\(\{ state: "attention"[^\n]*SLOTS_FULL \}\); return null; \}/, "a switch that cannot finish syncs nothing");
  const finish = runtime.slice(runtime.indexOf("async function finishSignIn"), runtime.indexOf("// ---------- Account actions"));
  assert.match(finish, /if \(result\?\.applied\.length \|\| reloadOwed\) \{/, "a switch always reloads the page");
});

test("a sync the service refuses as signed out forgets the kept session instead of showing the account", () => {
  assert.match(runtime, /if \(result\.status === "signed-out"\) \{ await api\.signOut\(\); await letGo\("signed-out", session\.userId\); return result; \}/);
});

test("a sign-out during a running sync wins: the sync puts back no status, entitlement or last-synced record", () => {
  assert.match(runtime, /const epoch = sessionEpoch;/);
  const sync = runtime.slice(runtime.indexOf("export function syncNow"), runtime.indexOf("const syncSchedule"));
  const session = sync.indexOf("await api.identity()"), guard1 = sync.indexOf("if (epoch !== sessionEpoch) return null;", session);
  const entitled = sync.indexOf("entitlements.set(session.verified");
  assert.ok(session > 0 && guard1 > session && guard1 < entitled, "checked after the account read, before entitlements");
  const synced = sync.indexOf("await syncOnce("), guard2 = sync.indexOf("if (epoch !== sessionEpoch) return null;", synced);
  assert.ok(synced > 0 && guard2 > synced && guard2 < sync.indexOf("SYNC_RECORD"), "checked after the sync, before the last-synced record");
  assert.match(sync, /catch \(error\) \{\n\s+if \(epoch === sessionEpoch\) setStatus/, "a failure after sign-out says nothing");
  assert.match(runtime, /function forgetAccountHere[^]*?sessionEpoch \+= 1;/);
});

test("the ID card says 'You're on file' only when the first sync really filed the save", () => {
  assert.equal(arrivalAfterSignIn({ status: "synced", revision: 1, applied: [] }), "welcome");
  assert.equal(arrivalAfterSignIn({ status: "up-to-date", revision: 3, applied: ["paper-fu-career-v1"] }), "merged");
  for (const status of ["offline", "too-large", "refused", "signed-out", "conflict"]) assert.equal(arrivalAfterSignIn({ status, applied: [] }), null, status);
  assert.equal(arrivalAfterSignIn({ status: "too-large", applied: ["paper-fu-career-v1"] }), null, "merged here but not filed");
  assert.equal(arrivalAfterSignIn(null), null);
});

test("a sign-in that cannot finish never leaves the card on 'working' (which reads as signed in)", () => {
  const finish = runtime.slice(runtime.indexOf("async function finishSignIn"), runtime.indexOf("// ---------- Account actions"));
  assert.match(finish, /try \{[^]*await cloud\(\)[^]*\} catch \{\n\s+setStatus\(\{ state: "signed-out", message: SIGN_IN_UNFINISHED \}\);\n\s+arrive\("failed"\);/);
  assert.match(finish, /if \(!outcome\) \{ startVisit\(\); return; \}/, "nothing to finish: start like any other visit");
  assert.match(runtime, /function startVisit\(\) \{ if \(hasSession\(\)\) void syncNow\(\)\.then\(announce\); else setStatus\(\{ state: "signed-out" \}\); \}/);
  assert.equal(typeof useCloudStatus, "function");
});
