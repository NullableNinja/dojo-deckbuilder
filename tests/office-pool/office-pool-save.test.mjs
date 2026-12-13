// The Office Pool's saved week travels on purpose (lead, Dec 13): weekly picks are player progress with no ids in them,
// so `paper-fu-office-pool-v1` rides save files, transfer codes and the cloud like any mode's progress.
import test from "node:test";
import assert from "node:assert/strict";
import { exportableRecords, resetSaveBackends, saveKey, setSaveBackend } from "../../app/platform/save-store.ts";
import { isExported, isSynced, recordSpec } from "../../app/platform/save-manifest.ts";
import { collectBundle } from "../../app/platform/profile-bundle.ts";
import { POOL_RECORD } from "../../app/home/office-pool-store.ts";
import { emptyBracket, freshEntry, parseEntry, pickWinner } from "../../app/home/office-pool.ts";

const NAME = "paper-fu-office-pool-v1";
function device(entries = {}) {
  const data = new Map(Object.entries(entries));
  const store = { get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => { data.set(key, String(value)); }, removeItem: (key) => { data.delete(key); }, data };
  setSaveBackend("local", () => store);
  return store;
}
test.afterEach(() => resetSaveBackends());

test("the pool's week is player progress: exported, synced, and carried by the save file and the transfer code", () => {
  assert.equal(POOL_RECORD.key, saveKey(NAME));
  assert.equal(recordSpec(NAME)?.policy, "progress");
  assert.equal(isExported(NAME), true);
  assert.equal(isSynced(NAME), true);
  const entry = { ...freshEntry(5), picks: pickWinner(emptyBracket(), 0, 0, "DDB-CHR-CORE-012") };
  const store = device({ [saveKey(NAME)]: JSON.stringify(entry) });
  assert.ok(NAME in exportableRecords(store));
  for (const light of [false, true]) {
    const carried = collectBundle(store, { light }).keys[NAME];
    assert.deepEqual(parseEntry(JSON.parse(carried)), entry, light ? "transfer code" : "save file");
  }
});

test("what travels holds only the week and Catalog IDs: no profile, account or device ids", () => {
  const entry = { ...freshEntry(5), picks: pickWinner(emptyBracket(), 0, 0, "DDB-CHR-CORE-012") };
  assert.deepEqual(Object.keys(entry).sort(), ["picks", "results", "week"]);
  const ids = JSON.stringify(entry).match(/"[^"]+"/g).filter((text) => !["\"week\"", "\"picks\"", "\"results\""].includes(text));
  assert.ok(ids.every((text) => /^"DDB-[A-Z]+-[A-Z]+-\d+"$/.test(text)), "only fighters' Catalog IDs");
});
