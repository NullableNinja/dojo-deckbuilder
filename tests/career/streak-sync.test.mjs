// The win streak across a sync (engine/economy/career-schema.mjs mergeStreaks): a merge kept the larger streak, so every
// sync forgave the losses the copy that was behind had not seen, and one device plus the cloud paid the every-third-win
// bonus more than the same games played on one copy. The streak now carries `lastResult`, a stamp of how many paid results
// set it, and a merge keeps the copy with the higher count. A copy saved before stamps reads as the baseline (count 0).
// The merged streak is always one whole copy's, never longer than the old merge's. The stamp travels everywhere a career is kept.
import assert from "node:assert/strict";
import test from "node:test";
import { CAREER_KEY, canonicalCareer, careerRecordText, economy, exportCode, normalizeState, parseCode, parseStoredRecord } from "../../app/career/career.ts";
import { mergeStreaks, STREAK_BASELINE } from "../../engine/economy/career-schema.mjs";
import { Rng } from "../../engine/rng.mjs";
import { assertMergeProperties, divergedPair, fresh, oldStreakMerge, receipt, STREAK_BONUS, wholeCopy, withoutStamp } from "../fixtures/streak-careers.mjs";

/**
 * One copy plays `results` (true: a win). `sync`: after every match the cloud copy is merged in, as cloud-sync does,
 * and becomes the result. `oldMerge`: the streak is then merged as it was, by the larger.
 * Returns the streak at the end and how many times the every-third-win bonus paid.
 */
function play(results, { sync = false, oldMerge = false } = {}) {
  let device = fresh(), cloud = fresh(), bonuses = 0;
  results.forEach((won, index) => {
    const filed = economy.applyMatchResult(device, receipt(index, won));
    bonuses += filed.payroll.lines.filter((line) => line.id === STREAK_BONUS).length;
    device = filed.state;
    if (!sync) return;
    const merged = economy.mergeCareers(device, cloud);
    device = oldMerge ? { ...merged, streak: oldStreakMerge(device.streak, cloud.streak) } : merged;
    cloud = device;
  });
  return { streak: device.streak.current, bonuses };
}

const LEAD_SEQUENCE = "W W L W L W L W W L W".split(" ").map((result) => result === "W");

test("one device plus the cloud, synced after every match, pays the streak bonus exactly as one copy does", () => {
  const solo = play(LEAD_SEQUENCE);
  const synced = play(LEAD_SEQUENCE, { sync: true });
  const before = play(LEAD_SEQUENCE, { sync: true, oldMerge: true });
  assert.deepEqual(synced, solo, "synced = played on one copy");
  assert.deepEqual(solo, { streak: 1, bonuses: 0 });
  assert.deepEqual(before, { streak: 7, bonuses: 2 }, "the old merge forgave every loss: a streak of 7, and the bonus at 3 and 6");
});

test("over random win and loss runs, a synced career never pays the streak bonus more than one copy", () => {
  const rng = new Rng(2026);
  for (let run = 0; run < 25; run += 1) {
    const results = Array.from({ length: 30 }, () => rng.next() < 0.6);
    assert.deepEqual(play(results, { sync: true }), play(results), `run ${run}`);
  }
});

test("over 200 diverged pairs the merge is commutative, idempotent and absorbing, one whole copy's, never above both", () => {
  assertMergeProperties(200, 7); // 5,000 in the slow tier: tests/career/streak-sync-property.test.mjs
});

test("two copies saved before stamps (both the baseline) merge to one whole copy's streak, never above the old merge's", () => {
  const rng = new Rng(11);
  for (let pair = 0; pair < 200; pair += 1) {
    const [left, right] = divergedPair(rng).map(withoutStamp);
    assert.equal(left.streak.lastResult, STREAK_BASELINE, "normalizeState fills the baseline; no migration");
    const merged = mergeStreaks(left.streak, right.streak);
    assert.ok(wholeCopy(merged, left.streak) || wholeCopy(merged, right.streak), `pair ${pair}`);
    assert.ok(merged.current <= Math.max(left.streak.current, right.streak.current), `pair ${pair}`);
  }
  // A tie at the baseline falls to the rest of the order, the smaller streak: it may pay less than the old merge, never more.
  const two = { current: 2, best: 4, lastWinDay: "2026-12-02", lastResult: STREAK_BASELINE };
  const five = { current: 5, best: 5, lastWinDay: "2026-12-01", lastResult: STREAK_BASELINE };
  assert.deepEqual(mergeStreaks(two, five), { ...two, best: 5 });
});

test("a stamped copy outranks the baseline: in a mixed fleet an old build's streak is ignored once a stamped copy has played", () => {
  const old = { current: 5, best: 5, lastWinDay: "2026-12-02", lastResult: STREAK_BASELINE };
  const played = economy.applyMatchResult(fresh(), receipt(3, false)).state.streak;
  const merged = mergeStreaks(old, played);
  assert.equal(merged.current, 0, "the stamped copy's streak, though it is shorter");
  assert.equal(merged.best, 5, "the best streak is never lost");
  assert.equal(merged.lastResult, played.lastResult);
});

test("on diverged copies the merged streak is never above the old merge's, but the bonus can land on another win", () => {
  // A wins 4 (the bonus at 3). B, from the same start, loses 3 and then wins 2: more results, so B's streak is kept.
  let a = fresh(), b = fresh();
  for (let index = 0; index < 4; index += 1) a = economy.applyMatchResult(a, receipt(index, true)).state;
  [false, false, false, true, true].forEach((won, index) => { b = economy.applyMatchResult(b, receipt(10 + index, won)).state; });
  const merged = economy.mergeCareers(a, b), old = oldStreakMerge(a.streak, b.streak);
  assert.equal(merged.streak.current, 2, "B's streak");
  assert.equal(old.current, 4, "the old merge's: A's");
  // The next win is the third of B's streak and pays the bonus, where the old merge's fifth would not. One device plus the
  // cloud never diverges like this, and stays exactly solo (above).
  const next = economy.applyMatchResult(merged, receipt(20, true));
  assert.equal(next.payroll.lines.filter((line) => line.id === STREAK_BONUS).length, 1);
});

test("the stamp travels: stored record (and its backup and stash), save code, canonical cloud form and bundle", async () => {
  const played = economy.applyMatchResult(fresh(), receipt(3, true)).state;
  const stamp = played.streak.lastResult;
  assert.equal(stamp, "000000001|2026-12-18T10:03:00.000Z|m3", "written by the reward door's payroll: the first paid result");
  assert.equal(normalizeState(JSON.parse(JSON.stringify(played))).streak.lastResult, stamp, "normalizeState keeps it");
  assert.equal(parseStoredRecord(careerRecordText(played)).streak.lastResult, stamp, "the stored record, its backup and a stash keep its text");
  assert.equal((await parseCode(await exportCode(played))).streak.lastResult, stamp, "the Dojo Record code (st)");
  assert.equal(canonicalCareer(played).streak.lastResult, stamp, "the cloud's canonical form");
  const { collectBundle, bundleFromFile, bundleToFile } = await import("../../app/platform/profile-bundle.ts");
  const store = new Map([[CAREER_KEY, careerRecordText(played)]]);
  const storage = { get length() { return store.size; }, key: (index) => [...store.keys()][index] ?? null, getItem: (key) => store.get(key) ?? null, setItem: (key, value) => store.set(key, String(value)), removeItem: (key) => store.delete(key) };
  const bundle = bundleFromFile(bundleToFile(collectBundle(storage)));
  const name = Object.keys(bundle.keys).find((key) => CAREER_KEY.endsWith(key));
  assert.equal(parseStoredRecord(bundle.keys[name]).streak.lastResult, stamp, "the profile bundle (save file)");
});

test("the stamp survives an account switch's stash (app/platform/account-slots.ts)", async () => {
  const { answerGuestOffer, enterAccount, GUEST, slotKey } = await import("../../app/platform/account-slots.ts");
  const { resetSaveBackends, saveStorage, setSaveBackend, setSaveClock } = await import("../../app/platform/save-store.ts");
  const { memoryStorage } = await import("../fixtures/veteran-device.mjs");
  const played = economy.applyMatchResult(fresh(), receipt(5, true)).state;
  const device = memoryStorage({ [CAREER_KEY]: careerRecordText(played) });
  setSaveBackend("local", () => device);
  let minute = 0;
  setSaveClock(() => new Date(Date.UTC(2026, 11, 18, 10, minute++)));
  try {
    const account = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
    // A guest who has played is offered to bring it; keeping it apart puts it in the guest's stash.
    if (enterAccount(account, { signingIn: true }) === "offer") answerGuestOffer(account, false);
    const stash = JSON.parse(saveStorage.getItem(slotKey(GUEST)) ?? "null");
    const kept = stash && Object.entries(stash.records).find(([name]) => CAREER_KEY.endsWith(name))?.[1];
    assert.ok(kept, "the guest's career went into its stash");
    assert.equal(parseStoredRecord(kept).streak.lastResult, played.streak.lastResult);
  } finally { resetSaveBackends(); setSaveClock(() => new Date()); }
});

test("the stamp survives a restore from the backup record and a cloud sync (mergeSaves, syncOnce)", async () => {
  const { CAREER_BACKUP_KEY, createCareerStore } = await import("../../app/career/career.ts");
  const { memoryStorage } = await import("../fixtures/veteran-device.mjs");
  const played = economy.applyMatchResult(fresh(), receipt(4, true)).state;
  const storage = memoryStorage({ [CAREER_KEY]: "not a record", [CAREER_BACKUP_KEY]: careerRecordText(played) });
  const restored = createCareerStore({ storage: () => storage }).get();
  assert.equal(restored.restoredFromBackup, true);
  assert.equal(restored.state.streak.lastResult, played.streak.lastResult, "the backup record keeps it");

  // The cloud holds A (four wins); this device holds B (three losses, then two wins: more results). The sync keeps B's streak.
  const { cloudSaveOf, mergeSaves, syncOnce } = await import("../../app/platform/cloud-sync.ts");
  let a = fresh(), b = fresh();
  for (let index = 0; index < 4; index += 1) a = economy.applyMatchResult(a, receipt(index, true)).state;
  [false, false, false, true, true].forEach((won, index) => { b = economy.applyMatchResult(b, receipt(10 + index, won)).state; });
  const { recordName } = await import("../../app/platform/save-manifest.ts");
  const name = recordName(CAREER_KEY);
  const now = new Date("2026-12-18T12:00:00Z");
  const cloudSave = cloudSaveOf({ [name]: careerRecordText(a) }, {}, now);
  const merged = mergeSaves(cloudSaveOf({ [name]: careerRecordText(b) }, {}, now), cloudSave, now);
  assert.deepEqual(parseStoredRecord(merged.keys[name]).streak, mergeStreaks(b.streak, a.streak), "mergeSaves");
  assert.equal(parseStoredRecord(merged.keys[name]).streak.current, 2);
  let row = { save: cloudSave, revision: 1 };
  const backend = { load: async () => structuredClone(row), store: async (save, expected) => { row = { save: structuredClone(save), revision: expected + 1 }; return { ok: true, row }; } };
  const records = { [name]: careerRecordText(b) };
  const result = await syncOnce(backend, { read: () => ({ records: { ...records }, stamps: {} }), apply: (changes) => Object.assign(records, changes) }, { now: () => now });
  assert.equal(result.status, "synced");
  assert.equal(parseStoredRecord(row.save.keys[name]).streak.lastResult, b.streak.lastResult, "syncOnce uploads B's stamp");
  assert.equal(parseStoredRecord(records[name]).streak.current, 2, "and this device keeps B's streak");
});
