// The win streak across a sync (engine/economy/career-schema.mjs mergeStreaks): a merge kept the larger streak, so every
// sync forgave the losses the copy that was behind had not seen, and one device plus the cloud paid the every-third-win
// bonus more than the same games played on one copy. The streak now carries `lastResult`, the stamp of the paid result
// that last set it, and a merge keeps the later copy's streak. A copy without the stamp merges as before, and the streak
// never ends longer than the old merge's. The stamp travels through every place a career is kept.
import assert from "node:assert/strict";
import test from "node:test";
import { CAREER_KEY, canonicalCareer, careerRecordText, economy, exportCode, normalizeState, parseCode, parseStoredRecord } from "../../app/career/career.ts";
import { mergeStreaks } from "../../engine/economy/career-schema.mjs";
import { Rng } from "../../engine/rng.mjs";

const STREAK_BONUS = economy.packs.earnRules.bonuses.find((bonus) => bonus.when === "every-third-consecutive-win").id;
const fresh = () => economy.newCareer({ profileId: "streak", createdAt: "2026-12-01T00:00:00Z", rngSeed: 9 });
/** Each match on its own day, so the first-win bonus never hides what the streak pays. */
const DAY = (index) => `2026-12-${String(1 + (index % 28)).padStart(2, "0")}`;
const receipt = (index, won) => ({ matchId: `m${index}`, mode: "quick-duel", table: "vs-bots", result: won ? "win" : "loss", rounds: 7, difficulty: "certified", promotions: 0, opponents: 1, day: DAY(index), at: `2026-12-18T10:${String(index).padStart(2, "0")}:00.000Z` });
const withoutStamp = (state) => { const { lastResult: _stamp, ...streak } = state.streak; return { ...state, streak }; };

/**
 * One copy plays `results` (true: a win). `sync`: after every match the cloud copy is merged in, as cloud-sync does,
 * and becomes the result. `oldMerge`: both copies lose their stamp first, which is the merge as it was.
 * Returns the streak at the end and how many times the every-third-win bonus paid.
 */
function play(results, { sync = false, oldMerge = false } = {}) {
  let device = fresh(), cloud = fresh(), bonuses = 0;
  results.forEach((won, index) => {
    const filed = economy.applyMatchResult(device, receipt(index, won));
    bonuses += filed.payroll.lines.filter((line) => line.id === STREAK_BONUS).length;
    device = filed.state;
    if (!sync) return;
    const [local, remote] = oldMerge ? [withoutStamp(device), withoutStamp(cloud)] : [device, cloud];
    device = economy.mergeCareers(local, remote);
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

/** A pair of copies of one career that each played on from a shared start. */
function divergedPair(rng) {
  let left = fresh(), right = fresh();
  for (let index = 0; index < 12; index += 1) {
    const won = rng.next() < 0.6, side = rng.next() < 0.5;
    if (side) left = economy.applyMatchResult(left, receipt(index, won)).state;
    else right = economy.applyMatchResult(right, receipt(index, won)).state;
  }
  return [left, right];
}

test("the streak merge is commutative and idempotent, and never ends longer than the old merge's", () => {
  const rng = new Rng(7);
  for (let pair = 0; pair < 40; pair += 1) {
    const [left, right] = divergedPair(rng);
    const merged = mergeStreaks(left.streak, right.streak);
    assert.deepEqual(mergeStreaks(right.streak, left.streak), merged, "either order");
    assert.deepEqual(mergeStreaks(merged, merged), merged, "merging again changes nothing");
    assert.deepEqual(mergeStreaks(merged, left.streak), merged, "a copy already merged in changes nothing");
    assert.ok(merged.current <= Math.max(left.streak.current, right.streak.current), "never longer than the old merge's");
    assert.equal(merged.best, Math.max(left.streak.best, right.streak.best));
  }
});

test("on the same last result, the smaller streak; a copy without the stamp merges as before, by the larger", () => {
  const stamp = "2026-12-18T10:00:00.000Z|m1";
  assert.equal(mergeStreaks({ current: 2, best: 4, lastWinDay: "2026-12-01", lastResult: stamp }, { current: 5, best: 5, lastWinDay: "2026-12-01", lastResult: stamp }).current, 2);
  const old = { current: 5, best: 5, lastWinDay: "2026-12-02" };
  const stamped = { current: 1, best: 3, lastWinDay: "2026-12-03", lastResult: stamp };
  const merged = mergeStreaks(old, stamped);
  assert.equal(merged.current, 5, "the old rule: the larger streak");
  assert.equal(merged.lastWinDay, "2026-12-03", "and the later win day");
  assert.equal(merged.lastResult, stamp, "the stamp it knows is kept");
  assert.deepEqual(mergeStreaks(old, { ...old }), old, "two old copies merge exactly as before");
});

test("the stamp travels: stored record (and its backup and stash), save code, canonical cloud form and bundle", async () => {
  const played = economy.applyMatchResult(fresh(), receipt(3, true)).state;
  const stamp = played.streak.lastResult;
  assert.equal(stamp, "2026-12-18T10:03:00.000Z|m3", "written by the reward door's payroll");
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
