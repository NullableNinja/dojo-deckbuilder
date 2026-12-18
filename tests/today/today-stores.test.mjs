// Today's stores on the one storage door (defineRecord): same keys, same bytes, and an unreadable or missing record
// reads as a fresh one instead of throwing.
import test from "node:test";
import assert from "node:assert/strict";
import { setSaveBackend } from "../../app/platform/save-store.ts";
import { saveKey } from "../../app/platform/save-manifest.ts";

function memoryStorage() {
  const map = new Map();
  return { map, get length() { return map.size; }, key: (index) => [...map.keys()][index] ?? null, getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key), clear: () => map.clear() };
}
const storage = memoryStorage();
setSaveBackend("local", () => storage);

const { readReview, spendAttempt, fileDamage } = await import("../../app/today/quarterly-review.ts");
const { readDailyRecord, fileDailyResult } = await import("../../app/today/daily-store.ts");
const { readRawJobProgress, writeJobProgress, backUpJobProgress, JOB_BOARD_BACKUP_KEY } = await import("../../app/today/job-progress.ts");

const REVIEW_KEY = saveKey("paper-fu-quarterly-review-v1");
const DAILY_KEY = saveKey("paper-fu-daily-v1");
const JOBS_KEY = saveKey("paper-fu-job-board-v1");

test("the Quarterly Review: a missing or unreadable record starts the week fresh; a new week keeps last week's best", () => {
  storage.clear();
  assert.deepEqual(readReview("2026-W50"), { week: "2026-W50", best: 0, bestFighter: null, attempts: {}, lastWeek: null });
  storage.setItem(REVIEW_KEY, "{not json");
  assert.equal(readReview("2026-W50").best, 0);
  storage.setItem(REVIEW_KEY, "[]");
  assert.equal(readReview("2026-W50").lastWeek, null);

  storage.clear();
  spendAttempt("2026-W50", "2026-12-10");
  fileDamage("2026-W50", 42, "fighter-a");
  assert.equal(storage.getItem(REVIEW_KEY), JSON.stringify({ week: "2026-W50", best: 42, bestFighter: "fighter-a", attempts: { "2026-12-10": 1 }, lastWeek: null }), "same bytes as before");
  assert.deepEqual(readReview("2026-W51"), { week: "2026-W51", best: 0, bestFighter: null, attempts: {}, lastWeek: { week: "2026-W50", best: 42 } });
});

test("the Daily Bout record: one official result a day, stored as before", () => {
  storage.clear();
  storage.setItem(DAILY_KEY, "{broken");
  assert.deepEqual(readDailyRecord(), { version: 1, results: {} }, "unreadable: an empty record");
  const result = { day: 9000, won: true, rounds: 7 };
  assert.equal(fileDailyResult(result), true);
  assert.equal(fileDailyResult({ ...result, won: false }), false, "a replay the same day is practice");
  assert.deepEqual(JSON.parse(storage.getItem(DAILY_KEY)).results[9000], result);
});

test("Job Board progress: the raw record round-trips and the backup is written once", () => {
  storage.clear();
  assert.equal(readRawJobProgress(), null, "no record");
  storage.setItem(JOBS_KEY, "{oops");
  assert.equal(readRawJobProgress(), null, "unreadable: no record");
  const progress = { version: 3, completions: [] };
  writeJobProgress(progress);
  assert.equal(storage.getItem(JOBS_KEY), JSON.stringify(progress));
  backUpJobProgress();
  writeJobProgress({ version: 3, completions: [], rerolls: { "2026-12-05": "job-07" } });
  backUpJobProgress();
  assert.equal(storage.getItem(JOB_BOARD_BACKUP_KEY), JSON.stringify(progress), "an existing backup is never replaced");
});

test("a coached review spends and checkpoints together, and a resumed attempt is not spent twice", async () => {
  storage.clear();
  const { startCoachedAttempt, saveCoachedAttempt, closeCoachedAttempt, attemptsLeft } = await import("../../app/today/quarterly-review.ts");
  const week = "2026-W51";
  const day = "2026-12-14";
  const fighter = "DDB-CHR-CORE-004";
  const edition = "second-printing";
  setSaveBackend("local", () => ({ ...storage, setItem: () => { throw new Error("disk full"); } }));
  try {
    assert.equal(startCoachedAttempt(week, fighter, edition, day), null);
    assert.equal(attemptsLeft(readReview(week), day), 3);
    assert.equal(readReview(week).active, undefined);
  } finally { setSaveBackend("local", () => storage); }
  const started = startCoachedAttempt(week, fighter, edition, day);
  assert.equal(attemptsLeft(readReview(week), day), 2);
  const midpoint = { ...started, beat: 4 };
  assert.equal(saveCoachedAttempt(week, started, midpoint), true);
  const resumed = readReview(week).active;
  assert.deepEqual(resumed, midpoint);
  assert.equal(startCoachedAttempt(week, fighter, edition, day), null);
  const onBreak = { ...resumed, plans: ["all-out"], beat: 9 };
  assert.equal(saveCoachedAttempt(week, resumed, onBreak), true);
  assert.equal(saveCoachedAttempt(week, resumed, { ...resumed, plans: ["cover-up"] }), false, "another tab's stale plan cannot overwrite the newer call");
  assert.deepEqual(readReview(week).active, onBreak);
  assert.equal(closeCoachedAttempt(week, started.id), true);
  assert.equal(readReview(week).active, undefined);
  assert.equal(attemptsLeft(readReview(week), day), 2, "closing a spent attempt does not reset the allowance");
});
