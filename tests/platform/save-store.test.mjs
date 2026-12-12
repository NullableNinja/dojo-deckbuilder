// The storage adapter (app/platform/save-store.ts), the record list (app/platform/save-manifest.ts) and the rules that stop a repeat of
// the Dec 3 rename: every name the code uses is listed, no shipped name disappears without a migration, and no module
// reads or writes browser storage around the adapter.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import { applyRecords, exportableRecords, listRecords, migrateRenamedRecords, noticeOutsideWrites, onSaveChange, readStamps, resetSaveBackends, runSaveMigrations, saveKey, saveStorage, setSaveBackend, setSaveClock, visitStorage } from "../../app/platform/save-store.ts";
import { isExported, isSynced, recordSpec, SAVE_RECORDS } from "../../app/platform/save-manifest.ts";

export function fakeStorage(entries = {}) {
  const data = new Map(Object.entries(entries));
  return { get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => { data.set(key, String(value)); }, removeItem: (key) => { data.delete(key); }, data };
}
function withDevice(entries = {}) {
  const device = fakeStorage(entries);
  setSaveBackend("local", () => device);
  return device;
}
test.afterEach(() => { resetSaveBackends(); setSaveClock(() => new Date()); });

test("the adapter behaves like localStorage and stamps each synced record with its change time", () => {
  const device = withDevice();
  setSaveClock(() => new Date("2026-12-11T10:00:00Z"));
  saveStorage.setItem(saveKey("paper-fu-kata-v1"), "{\"solved\":[1]}");
  saveStorage.setItem(saveKey("ddb-field-match"), "{}");
  assert.equal(saveStorage.getItem(saveKey("paper-fu-kata-v1")), "{\"solved\":[1]}");
  assert.equal(device.getItem(saveKey("paper-fu-kata-v1")), "{\"solved\":[1]}", "written to the real store");
  assert.deepEqual(readStamps(device), { "paper-fu-kata-v1": "2026-12-11T10:00:00.000Z" }, "a match in progress is device-only and carries no stamp");
  saveStorage.removeItem(saveKey("paper-fu-kata-v1"));
  assert.equal(saveStorage.getItem(saveKey("paper-fu-kata-v1")), null);
  assert.equal(saveStorage.length, device.length);
});

test("every write to a device record is announced; visit records and failed writes are not", () => {
  withDevice();
  setSaveBackend("visit", () => fakeStorage());
  const heard = [];
  const stop = onSaveChange((change) => heard.push(change));
  saveStorage.setItem(saveKey("paper-fu-theme"), "dark");
  visitStorage.setItem(saveKey("paper-fu-settings-tab"), "save");
  saveStorage.removeItem(saveKey("paper-fu-theme"));
  saveStorage.removeItem(saveKey("paper-fu-theme"));
  stop();
  saveStorage.setItem(saveKey("paper-fu-theme"), "light");
  assert.deepEqual(heard, [{ name: "paper-fu-theme", removed: false }, { name: "paper-fu-theme", removed: true }]);
});

test("blocked storage reads as empty and refuses writes, like the browser", () => {
  setSaveBackend("local", () => null);
  assert.equal(saveStorage.available, false);
  assert.equal(saveStorage.getItem(saveKey("paper-fu-career-v1")), null);
  assert.equal(saveStorage.length, 0);
  assert.throws(() => saveStorage.setItem(saveKey("paper-fu-theme"), "dark"), /not available/);
  const throwing = { get length() { throw new Error("SecurityError"); }, key() { throw new Error("SecurityError"); }, getItem() { throw new Error("SecurityError"); }, setItem() { throw new Error("SecurityError"); }, removeItem() { throw new Error("SecurityError"); } };
  setSaveBackend("local", () => throwing);
  assert.equal(saveStorage.getItem("x"), null, "a store that throws on read reads as empty");
  assert.equal(saveStorage.length, 0);
});

test("a full store throws to the caller and records no change", () => {
  const device = withDevice();
  device.setItem = () => { throw new Error("QuotaExceededError"); };
  const heard = [];
  const stop = onSaveChange((change) => heard.push(change));
  assert.throws(() => saveStorage.setItem(saveKey("paper-fu-kata-v1"), "x"), /Quota/);
  stop();
  assert.deepEqual(heard, []);
});

test("sign-in tokens and bookkeeping never travel; unknown records do, so nothing new is ever left behind", () => {
  const device = withDevice({
    [saveKey("paper-fu-career-v1")]: "c", [saveKey("cloud-session-v1")]: "secret", [saveKey("cloud-pkce-v1")]: "verifier",
    [saveKey("save-stamps")]: "{}", [saveKey("paper-fu-career-v1-backup")]: "b", [saveKey("ddb-engine-duel")]: "m",
    [saveKey("some-future-record")]: "f", [saveKey("paper-fu-launch-v1")]: "old visit record", "another-site:key": "z",
  });
  assert.deepEqual(Object.keys(exportableRecords(device)).sort(), ["ddb-engine-duel", "paper-fu-career-v1", "some-future-record"]);
  assert.deepEqual(Object.keys(exportableRecords(device, { light: true })).sort(), ["paper-fu-career-v1", "some-future-record"], "the transfer code leaves matches in progress out");
  assert.ok(!isExported("cloud-session-v1") && !isSynced("cloud-session-v1"));
  assert.ok(isSynced("paper-fu-career-v1") && isSynced("paper-fu-theme") && !isSynced("ddb-field-match"));
});

test("applying merged records keeps the change times they carry and announces them", () => {
  const device = withDevice({ [saveKey("paper-fu-theme")]: "light" });
  const heard = [];
  const stop = onSaveChange(({ name }) => heard.push(name));
  applyRecords({ "paper-fu-theme": "dark", "paper-fu-kata-v1": "{}" }, { "paper-fu-theme": "2026-12-01T00:00:00.000Z", "paper-fu-kata-v1": "2026-12-02T00:00:00.000Z" });
  stop();
  assert.equal(device.getItem(saveKey("paper-fu-theme")), "dark");
  assert.deepEqual(readStamps(device), { "paper-fu-theme": "2026-12-01T00:00:00.000Z", "paper-fu-kata-v1": "2026-12-02T00:00:00.000Z" });
  assert.deepEqual(heard.sort(), ["paper-fu-kata-v1", "paper-fu-theme"]);
  assert.deepEqual(Object.keys(listRecords(device)).sort(), ["paper-fu-kata-v1", "paper-fu-theme", "save-prints", "save-stamps"]);
  setSaveClock(() => new Date("2026-12-11T10:00:00Z"));
  assert.deepEqual(noticeOutsideWrites(device), [], "applied records are never mistaken later for new changes made here");
  assert.equal(readStamps(device)["paper-fu-theme"], "2026-12-01T00:00:00.000Z");
});

// ---------- Writes made around the adapter (Story Mode and the Forge write directly) ----------

test("a write made around the adapter gets a change time of now and a notice the next time the adapter looks", () => {
  const device = withDevice({ [saveKey("paper-fu-story-mode-v1")]: "chapter 1", [saveKey("ddb-field-match")]: "{}" });
  assert.deepEqual(noticeOutsideWrites(device), [], "the first look only learns what is there");
  assert.deepEqual(readStamps(device), {}, "records from before keep the time they had (the oldest)");
  saveStorage.setItem(saveKey("paper-fu-kata-v1"), "{}");
  assert.deepEqual(noticeOutsideWrites(device), [], "a write through the adapter is not reported twice");

  const heard = [];
  const stop = onSaveChange((change) => heard.push(change));
  setSaveClock(() => new Date("2026-12-11T12:00:00Z"));
  device.setItem(saveKey("paper-fu-story-mode-v1"), "chapter 2"); // directly, like Story Mode
  device.setItem(saveKey("paper-fu-forge-v3"), "binder"); // a new record, directly
  device.removeItem(saveKey("paper-fu-kata-v1"));
  device.setItem(saveKey("ddb-field-match"), "{\"turn\":2}"); // device-only: never synced, never stamped
  assert.deepEqual(noticeOutsideWrites(device).sort(), ["paper-fu-forge-v3", "paper-fu-kata-v1", "paper-fu-story-mode-v1"]);
  stop();
  const stamps = readStamps(device);
  assert.equal(stamps["paper-fu-story-mode-v1"], "2026-12-11T12:00:00.000Z");
  assert.equal(stamps["paper-fu-forge-v3"], "2026-12-11T12:00:00.000Z");
  assert.equal(stamps["ddb-field-match"], undefined);
  assert.deepEqual(heard.map(({ name, removed }) => `${name}:${removed}`).sort(), ["paper-fu-forge-v3:false", "paper-fu-kata-v1:true", "paper-fu-story-mode-v1:false"]);
  assert.deepEqual(noticeOutsideWrites(device), [], "each change is reported once");
});

test("looking for outside writes never throws, even with storage blocked", () => {
  assert.deepEqual(noticeOutsideWrites(null), []);
  const throwing = { get length() { throw new Error("SecurityError"); }, key() { throw new Error("SecurityError"); }, getItem() { throw new Error("SecurityError"); }, setItem() { throw new Error("SecurityError"); }, removeItem() { throw new Error("SecurityError"); } };
  assert.deepEqual(noticeOutsideWrites(throwing), []);
});

// ---------- Migrations ----------

test("migrations run once, in order, and record the format reached", () => {
  const device = fakeStorage();
  const ran = [];
  const migrations = [{ to: 1, run: () => ran.push(1) }, { to: 2, run: () => ran.push(2) }];
  assert.equal(runSaveMigrations(device, migrations), 2);
  assert.equal(runSaveMigrations(device, migrations), 2);
  assert.deepEqual(ran, [1, 2]);
  assert.equal(device.getItem(saveKey("save-format")), "2");
});

test("a migration that fails stops there, keeps the earlier format and is tried again on the next start", () => {
  const device = fakeStorage();
  let fail = true;
  const migrations = [{ to: 1, run: () => undefined }, { to: 2, run: () => { if (fail) throw new Error("full"); } }];
  assert.equal(runSaveMigrations(device, migrations), 1);
  fail = false;
  assert.equal(runSaveMigrations(device, migrations), 2);
});

test("the real migrations leave every existing record exactly as it was", () => {
  const entries = Object.fromEntries(SAVE_RECORDS.filter((spec) => spec.area === "local" && !spec.family && spec.name !== "save-format").map((spec) => [saveKey(spec.name), `value of ${spec.name}`]));
  const device = fakeStorage(entries);
  runSaveMigrations(device);
  for (const [key, value] of Object.entries(entries)) assert.equal(device.getItem(key), value, key);
});

test("a renamed record is copied to its new name and the old one removed only after the copy reads back", () => {
  // migrateRenamedRecords reads `renamedFrom` from the manifest; exercise it with a temporary entry.
  const spec = { name: "paper-fu-kata-v2", area: "local", policy: "progress", renamedFrom: ["paper-fu-kata-v1"] };
  SAVE_RECORDS.push(spec);
  try {
    const device = fakeStorage({ [saveKey("paper-fu-kata-v1")]: "old" });
    migrateRenamedRecords(device);
    assert.equal(device.getItem(saveKey("paper-fu-kata-v2")), "old");
    assert.equal(device.getItem(saveKey("paper-fu-kata-v1")), null);

    const both = fakeStorage({ [saveKey("paper-fu-kata-v1")]: "old", [saveKey("paper-fu-kata-v2")]: "new" });
    migrateRenamedRecords(both);
    assert.equal(both.getItem(saveKey("paper-fu-kata-v2")), "new", "a record already under the new name is never overwritten");
    assert.equal(both.getItem(saveKey("paper-fu-kata-v1")), "old", "and the old record, which differs, is kept rather than dropped");

    const full = fakeStorage({ [saveKey("paper-fu-kata-v1")]: "old" });
    full.setItem = () => { throw new Error("QuotaExceededError"); };
    assert.throws(() => migrateRenamedRecords(full));
    assert.equal(full.getItem(saveKey("paper-fu-kata-v1")), "old", "nothing is removed when the copy fails");
  } finally {
    SAVE_RECORDS.pop();
  }
});

// ---------- The record list stays complete ----------

const walk = (dir) => readdirSync(dir).flatMap((name) => { const path = join(dir, name); return statSync(path).isDirectory() ? walk(path) : /\.(ts|tsx)$/.test(name) ? [path] : []; });
const root = new URL("../..", import.meta.url).pathname;
const sources = [...walk(join(root, "app")), ...walk(join(root, "src"))].map((path) => ({ path: path.slice(root.length), text: readFileSync(path, "utf8") }));

test("every record name the code uses is in the record list", () => {
  const NOT_RECORDS = new Set(["", "intro"]);
  const missing = [];
  for (const { path, text } of sources) {
    const names = [
      ...[...text.matchAll(/\bsaveKey\(["`]([a-z0-9._-]*)/g)].map((match) => match[1]),
      ...[...text.matchAll(/usePageTab\([^,]+,\s*"([^"]+)"/g)].map((match) => match[1].replace(/^paper-fu:/, "")),
      ...[...text.matchAll(/_KEY\s*=\s*"([a-z0-9][a-z0-9._:-]+)"/g)].map((match) => match[1].replace(/^paper-fu:/, "")),
    ];
    for (const name of names) if (!NOT_RECORDS.has(name) && !recordSpec(name, "local") && !recordSpec(name, "visit")) missing.push(`${name} (${path})`);
  }
  assert.deepEqual(missing, [], "add these to app/platform/save-manifest.ts");
});

test("no record that has shipped disappears without a renamedFrom migration", () => {
  const shipped = JSON.parse(readFileSync(new URL("../fixtures/shipped-save-records.json", import.meta.url), "utf8")).local;
  const carried = new Set(SAVE_RECORDS.flatMap((spec) => [spec.name, ...(spec.renamedFrom ?? [])]));
  assert.deepEqual(shipped.filter((name) => !carried.has(name)), []);
  const current = SAVE_RECORDS.filter((spec) => spec.area === "local").map((spec) => spec.name);
  assert.deepEqual(current.filter((name) => !shipped.includes(name)), [], "add new record names to tests/fixtures/shipped-save-records.json");
});

test("no module reads or writes browser storage around the adapter", () => {
  // The adapter itself; the live mat's effects bridge, which watches Storage.prototype.setItem by design; and modules
  // owned by the Story Mode and Forge teams (their records are listed and travel in saves and the cloud,
  // because those work on the whole prefix).
  const ALLOWED = /^(app\/platform\/save-store\.ts|src\/mat-vfx-runtime\.ts|app\/story\/[^/]+|app\/forge\/[^/]+)$/;
  const direct = sources.filter(({ path, text }) => !ALLOWED.test(path) && /window\.(localStorage|sessionStorage)|\b(localStorage|sessionStorage)\.(getItem|setItem|removeItem|clear)\(/.test(text)).map(({ path }) => path);
  assert.deepEqual(direct, []);
});
