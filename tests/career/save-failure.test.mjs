// A refused save (storage full or blocked) is never hidden: the career store marks what it holds in memory only,
// tells the save-health list (the shell's "not saved" notice) and saves it again on Retry. A Quarterly Review attempt
// that cannot be recorded never starts, so a refused write cannot make attempts unlimited.
import assert from "node:assert/strict";
import test from "node:test";
import { CAREER_KEY, createCareerStore, economy } from "../../app/career/career.ts";
import { saveTroubles, retryAllSaves } from "../../app/platform/save-health.ts";
import { resetSaveBackends, setSaveBackend } from "../../app/platform/save-store.ts";
import { attemptsLeft, readReview, spendAttempt, unsavedSpend } from "../../app/today/quarterly-review.ts";

/** A storage whose writes can be refused, like a full quota. */
function flakyStorage() {
  const map = new Map();
  const storage = {
    map, refuse: false, length: 0,
    key: (index) => [...map.keys()][index] ?? null,
    getItem: (key) => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { if (storage.refuse) throw new DOMException("full", "QuotaExceededError"); map.set(key, String(value)); storage.length = map.size; },
    removeItem: (key) => { map.delete(key); storage.length = map.size; },
  };
  return storage;
}
const storeOn = (storage) => createCareerStore({ storage: () => storage, now: () => new Date("2026-12-12T12:00:00Z"), random: () => 0.42 });
const receipt = (matchId) => ({ matchId, mode: "quick-duel", table: "vs-bots", result: "win", rounds: 8, promotions: 0, opponents: 1 });
const storedMerit = (storage) => JSON.parse(storage.getItem(CAREER_KEY)).data.merit;

test("a payroll whose save was refused is marked unsaved, listed for the shell's notice, and saved by Retry", () => {
  const storage = flakyStorage();
  const store = storeOn(storage);
  store.get();
  const before = storedMerit(storage);
  storage.refuse = true;
  const payroll = store.fileResult(receipt("refused-1"));
  assert.equal(payroll.eligible, true);
  assert.ok(payroll.merit > 0);
  assert.equal(payroll.unsaved, true, "the slip must not present it as saved");
  assert.equal(store.get().unsaved, true);
  assert.equal(storedMerit(storage), before, "nothing reached storage");
  assert.deepEqual(saveTroubles().map((trouble) => trouble.area), ["career"]);

  assert.equal(store.retrySave(), false, "still refused");
  assert.equal(store.get().unsaved, true);
  storage.refuse = false;
  assert.equal(retryAllSaves(), true, "the notice's Retry saves it");
  assert.equal(store.get().unsaved, undefined);
  assert.equal(storedMerit(storage), before + payroll.merit, "a reload now keeps the Merit");
  assert.deepEqual(saveTroubles(), [], "the notice goes away");
});

test("a working save pays as before: no unsaved mark and no notice", () => {
  const storage = flakyStorage();
  const store = storeOn(storage);
  const payroll = store.fileResult(receipt("fine-1"));
  assert.equal(payroll.unsaved, undefined);
  assert.equal(storedMerit(storage), store.get().state.merit);
  assert.deepEqual(saveTroubles(), []);
});

test("every paying door reports a refused save the same way", () => {
  const storage = flakyStorage();
  const store = storeOn(storage);
  store.get();
  storage.refuse = true;
  const tier = Object.keys(economy.packs.earnRules.jobBoard.fees)[0];
  assert.equal(store.grantRewards({ receiptId: "grant-1", mode: "orientation", rewards: [{ kind: "merit", count: 10 }] }).unsaved, true);
  assert.equal(store.recordContract({ day: "2026-12-12", contractId: "c1", tier }).unsaved, true);
  assert.equal(store.recordWeeklyBoss({ week: "2026-W50", damage: 500 }).unsaved, true);
  storage.refuse = false;
  assert.equal(store.retrySave(), true);
  assert.deepEqual(saveTroubles(), []);
});

test("a Quarterly Review attempt that cannot be recorded never starts, so attempts stay limited", () => {
  const storage = flakyStorage();
  setSaveBackend("local", () => storage);
  try {
    const [week, today] = ["2026-W50", "2026-12-12"];
    const left = attemptsLeft(readReview(week), today);
    assert.ok(left > 0);
    storage.refuse = true;
    for (let tries = 0; tries < left + 3; tries += 1) assert.equal(spendAttempt(week, today), null, "a refused spend starts nothing");
    assert.equal(unsavedSpend(week, today), true, "the page can say why");
    storage.refuse = false;
    for (let tries = 0; tries < left; tries += 1) assert.ok(spendAttempt(week, today));
    assert.equal(spendAttempt(week, today), null, "the day's attempts are used up");
    assert.equal(unsavedSpend(week, today), false);
  } finally { resetSaveBackends(); }
});

test("retrying a refused score merges it into the record as stored then, never over newer attempts or a later week", async () => {
  const { fileDamage } = await import("../../app/today/quarterly-review.ts");
  const storage = flakyStorage();
  setSaveBackend("local", () => storage);
  try {
    const [week, today] = ["2026-W50", "2026-12-12"];
    assert.ok(spendAttempt(week, today));
    storage.refuse = true;
    fileDamage(week, 120, "F1");
    assert.deepEqual(saveTroubles().map((trouble) => trouble.area), ["quarterly-review"]);
    storage.refuse = false;
    assert.ok(spendAttempt(week, today), "a second attempt is recorded meanwhile");
    assert.equal(retryAllSaves(), true);
    const stored = readReview(week);
    assert.equal(stored.best, 120, "the score is filed");
    assert.equal(stored.attempts[today], 2, "the newer attempt count is kept");

    storage.refuse = true;
    fileDamage(week, 300, "F2");
    storage.refuse = false;
    assert.ok(spendAttempt("2026-W51", "2026-12-14"), "the record moves on to next week");
    assert.equal(retryAllSaves(), true);
    assert.equal(readReview("2026-W51").attempts["2026-12-14"], 1, "next week's record is left alone");
    assert.deepEqual(saveTroubles(), []);
  } finally { resetSaveBackends(); }
});
