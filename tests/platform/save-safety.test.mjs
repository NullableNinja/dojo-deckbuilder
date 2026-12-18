// Save safety across loads, syncs and the in-memory copies pages keep: a newer build's career is never overwritten, a
// load that cannot finish changes nothing, a cloud merge reaches every cached store, and an older build's sync keeps
// what it does not understand.
import test from "node:test";
import assert from "node:assert/strict";

const data = new Map();
const memory = { get length() { return data.size; }, key: (index) => [...data.keys()][index] ?? null, getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) };
// Story Mode and the Forge read browser storage directly, so the page's window is stood in for too.
globalThis.window = { localStorage: memory, sessionStorage: memory, addEventListener() {}, removeEventListener() {} };

const { applyRecords, setSaveBackend, SAVE_PREFIX } = await import("../../app/platform/save-store.ts");
setSaveBackend("local", () => memory);
const { careerStore, crc32, economy, CAREER_KEY, parseStoredRecord } = await import("../../app/career/career.ts");
const { loadBundle } = await import("../../app/platform/profile-bundle.ts");
const { mergeSaves, syncOnce } = await import("../../app/platform/cloud-sync.ts");
const { fileDailyResult, readDailyRecord } = await import("../../app/today/daily-store.ts");
const { duelEntries } = await import("../../app/play/friend-store.ts");
const { workshopNow } = await import("../../app/forge/workshop-store.ts");
const { emptyWorkshop } = await import("../../app/forge/workshop.ts");
const { binderNow } = await import("../../app/forge/forge-binder-store.ts");
const { emptyBinder } = await import("../../app/forge/forge-binder.ts");
const { ledgerNow } = await import("../../app/forge/forge-ledger-store.ts");

const record = (state) => JSON.stringify({ checksum: crc32(JSON.stringify(state)), data: state });
const baseCareer = () => economy.newCareer({ profileId: "p1", createdAt: "2026-12-01T00:00:00Z", rngSeed: 5 });
const newerCareer = (merit) => { const base = baseCareer(); return { ...base, schema: base.schema + 1, merit }; };
const bundle = (keys) => ({ format: "paper-fu-profile", version: 1, savedAt: "2026-12-12T00:00:00Z", keys });
const fresh = (entries = {}) => { data.clear(); for (const [key, value] of Object.entries(entries)) data.set(key, value); careerStore.reload(); };
const KATA = `${SAVE_PREFIX}paper-fu-kata-v1`;

// ---------- Loading a save (finding 3, finding 4) ----------

test("loading a save never overwrites a career written by a newer build", async () => {
  const stored = record(newerCareer(5000));
  fresh({ [CAREER_KEY]: stored, [KATA]: "old kata" });
  assert.equal(careerStore.get().status, "read-only");
  await assert.rejects(loadBundle(bundle({ "paper-fu-career-v1": record({ ...baseCareer(), merit: 3 }), "paper-fu-kata-v1": "new kata" })), /newer version/);
  assert.equal(memory.getItem(CAREER_KEY), stored, "the newer career is untouched");
  assert.equal(memory.getItem(KATA), "old kata", "nothing else was changed either");
});

test("a browser holding a newer build's career refuses a save with no career in it too: nothing is replaced", async () => {
  const stored = record(newerCareer(5000));
  fresh({ [CAREER_KEY]: stored, [KATA]: "old kata" });
  await assert.rejects(loadBundle(bundle({ "paper-fu-kata-v1": "new kata" })), /newer version/);
  assert.equal(memory.getItem(KATA), "old kata");
  assert.equal(memory.getItem(CAREER_KEY), stored);
});

test("a save made by a newer build is refused by an older page, like a newer transfer code: nothing is replaced", async () => {
  fresh({ [KATA]: "old kata" });
  careerStore.get();
  const storedBefore = memory.getItem(CAREER_KEY);
  await assert.rejects(loadBundle(bundle({ "paper-fu-career-v1": record(newerCareer(900)), "paper-fu-kata-v1": "new kata" })), /save comes from a newer version/);
  assert.equal(memory.getItem(KATA), "old kata");
  assert.equal(memory.getItem(CAREER_KEY), storedBefore);
});

test("a page that keeps no career (storage blocked, or every card unlocked) says so instead of silently dropping the save's career", async () => {
  const save = bundle({ "paper-fu-career-v1": record({ ...baseCareer(), merit: 50 }), "paper-fu-kata-v1": "new kata" });
  const get = careerStore.get;
  try {
    fresh({ [KATA]: "old kata" });
    careerStore.get = () => ({ status: "everything", state: null, restoredFromBackup: false });
    await assert.rejects(loadBundle(save), /keeps no career/);
    assert.equal(memory.getItem(KATA), "old kata", "every card unlocked: nothing was changed");
    careerStore.get = () => ({ status: "unavailable", state: null, restoredFromBackup: false });
    const blocked = { getItem: () => null, setItem: () => { throw new Error("SecurityError"); }, removeItem: () => { throw new Error("SecurityError"); } };
    await assert.rejects(loadBundle(save, blocked), /not letting Dojo Deckbuilder store anything/);
  } finally { careerStore.get = get; }
});

test("loading a save whose career cannot be stored puts every record back and keeps the career as it was", async () => {
  fresh({ [KATA]: "old kata" });
  const before = careerStore.get().state;
  const storedBefore = memory.getItem(CAREER_KEY);
  const setItem = memory.setItem;
  memory.setItem = (key, value) => { if (key.startsWith(CAREER_KEY)) throw new Error("QuotaExceededError"); return setItem(key, value); };
  try {
    await assert.rejects(loadBundle(bundle({ "paper-fu-career-v1": record({ ...baseCareer(), profileId: "p2", merit: 999 }), "paper-fu-kata-v1": "new kata" })), /ran out of room/);
  } finally { memory.setItem = setItem; }
  assert.equal(memory.getItem(KATA), "old kata", "the other records are put back");
  assert.equal(memory.getItem(CAREER_KEY), storedBefore, "the stored career is unchanged");
  assert.equal(careerStore.get().state.merit, before.merit, "the career in memory matches what is stored");
});

test("loading a save merges the career into a working one and stores the merge", async () => {
  fresh();
  const mine = careerStore.get().state;
  await loadBundle(bundle({ "paper-fu-career-v1": record({ ...baseCareer(), merit: mine.merit + 700 }), "paper-fu-kata-v1": "new kata" }));
  assert.equal(parseStoredRecord(memory.getItem(CAREER_KEY)).merit, mine.merit + 700);
  assert.equal(careerStore.get().state.merit, mine.merit + 700);
  assert.equal(memory.getItem(KATA), "new kata");
});

// ---------- Cached stores hear a cloud merge (finding 5) ----------

const daily = (day, won) => ({ day, won, rounds: 3, hpLeft: 1, opponentHpLeft: 0, strip: [], biggestHit: 2, fighterId: "a", opponentId: "b" });

test("a Daily result that arrived from another device is not filed over by a stale copy", () => {
  fresh();
  fileDailyResult(daily(9, true));
  readDailyRecord();
  applyRecords({ "paper-fu-daily-v1": JSON.stringify({ version: 1, results: { 9: daily(9, true), 10: daily(10, true) } }) }, { "paper-fu-daily-v1": "2026-12-10T00:00:00.000Z" });
  assert.equal(fileDailyResult(daily(10, false)), false, "the day already has its official result");
  assert.equal(JSON.parse(memory.getItem(`${SAVE_PREFIX}paper-fu-daily-v1`)).results[10].won, true);
});

test("every cached store reads the record a cloud merge just wrote", () => {
  fresh();
  // The retired Classic boards' record (paper-fu-story-mode-v1) has no cached store any more: Story Mode reads it fresh
  // each time it carries it in (app/story/story-store.ts absorbV1).
  const stores = [
    { name: "paper-fu-postcards-v1", read: duelEntries, value: [{ id: "d1", names: ["A", "B"], fighters: ["a", "b"], mySeat: 0, code: "x", status: "your-move", winner: null, updatedAt: "2026-12-10T00:00:00Z" }] },
    { name: "paper-fu-forge-workshop-v1", read: workshopNow, value: { ...emptyWorkshop(), upgradesOn: false } },
    { name: "paper-fu-forge-v3", read: binderNow, value: { ...emptyBinder(), fiveOn: false } },
    { name: "paper-fu-forge-field-v1", read: ledgerNow, value: { v: 1, cards: {}, recorded: ["match-1"] } },
  ];
  for (const store of stores) {
    const primed = store.read();
    const text = JSON.stringify(store.value);
    const expected = store.parse ? store.parse(text) : store.value;
    assert.notDeepEqual(primed, expected, `${store.name}: the test record differs from the empty one`);
    applyRecords({ [store.name]: text });
    assert.deepEqual(store.read(), expected, `${store.name}: the merged record is read, not the cached copy`);
  }
});

// ---------- An older build's sync (finding 6) ----------

const cloudSave = (keys, stamps = {}) => ({ format: "paper-fu-profile", version: 1, savedAt: "x", keys, stamps });

test("a sync keeps cloud records this build does not know", () => {
  const merged = mergeSaves(cloudSave({ "paper-fu-kata-v1": "mine" }), cloudSave({ "paper-fu-kata-v1": "theirs", "paper-fu-new-mode-v1": "{\"big\":1}" }, { "paper-fu-new-mode-v1": "2026-12-10T00:00:00.000Z" }));
  assert.equal(merged.keys["paper-fu-new-mode-v1"], "{\"big\":1}");
  assert.equal(merged.stamps["paper-fu-new-mode-v1"], "2026-12-10T00:00:00.000Z");
});

test("a merge never replaces a newer build's career with an older one", () => {
  const newer = record(newerCareer(900)), older = record({ ...baseCareer(), merit: 10 });
  assert.equal(mergeSaves(cloudSave({ "paper-fu-career-v1": older }), cloudSave({ "paper-fu-career-v1": newer })).keys["paper-fu-career-v1"], newer);
  assert.equal(mergeSaves(cloudSave({ "paper-fu-career-v1": newer }), cloudSave({ "paper-fu-career-v1": older })).keys["paper-fu-career-v1"], newer);
});

test("an older build never replaces a newer build's career in the cloud or on the device", async () => {
  for (const [localCareer, remoteCareer] of [[record({ ...baseCareer(), merit: 10 }), record(newerCareer(900))], [record(newerCareer(900)), record({ ...baseCareer(), merit: 10 })]]) {
    let row = { save: cloudSave({ "paper-fu-career-v1": remoteCareer, "paper-fu-kata-v1": "k" }), revision: 4, updatedAt: "x" };
    const stored = row.save;
    const applied = [];
    const backend = { async load() { return structuredClone(row); }, async store(save, expected) { row = { save, revision: expected + 1, updatedAt: "y" }; return { ok: true, row }; } };
    const result = await syncOnce(backend, { read: () => ({ records: { "paper-fu-career-v1": localCareer, "paper-fu-kata-v1": "k2" }, stamps: {} }), apply: (records) => applied.push(records) });
    assert.equal(result.status, "outdated");
    assert.deepEqual(row.save, stored, "nothing is uploaded");
    assert.deepEqual(applied, [], "nothing is written on the device");
  }
});
