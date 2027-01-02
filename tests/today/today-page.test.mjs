// Today (lane 26): the Daily streak survives the move onto Today, the Night Shift deals the same seeded board on
// weekends as it did on Story's home, its history stays where it was, and the Today rows registry lists only rows that
// are shown and open. No stored shape changes, so there is nothing to migrate: these fixtures prove nothing is lost.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "../helpers/tsx-hooks.mjs";

const memory = new Map();
const localStorage = { get length() { return memory.size; }, key: (index) => [...memory.keys()][index] ?? null, getItem: (key) => memory.get(key) ?? null, setItem: (key, value) => memory.set(key, String(value)), removeItem: (key) => memory.delete(key), clear: () => memory.clear() };
const { setSaveBackend } = await import("../../app/platform/save-store.ts");
setSaveBackend("local", () => localStorage);

const { saveKey } = await import("../../app/platform/save-manifest.ts");
const { readDailyRecord } = await import("../../app/today/daily-store.ts");
const { streaks, utcDay } = await import("../../app/today/daily-bout.ts");
const { contractOfTheDay, isNightShiftDay, nextNightShiftDate, recentNightShiftDays } = await import("../../app/today/today-day.ts");
const { activitySchedule } = await import("../../app/today/activity-schedule.ts");
const { weeklyActivity } = await import("../../app/home/weekly-activity.ts");
const { noteFinishedBout } = await import("../../app/result/finished-bouts.ts");
const { todayRows, TODAY_ROWS } = await import("../../app/today/today-rows.ts");
const { nightShiftFor, nightsOf, fileNight } = await import("../../engine/story/night-shift.mjs");
const { emptySaga } = await import("../../engine/story/saga.mjs");
const { demoEnv } = await import("../helpers/story-fixtures.mjs");

const won = (day, rounds = 4) => ({ day, won: true, rounds, strip: ["hit", "ko"], hpLeft: 9, opponentHpLeft: 0, biggestHit: 5, fighterId: "a", opponentId: "b" });

test("the Daily streak survives the move: Today reads paper-fu-daily-v1 as it is stored, under the same key", () => {
  const today = 20_800;
  const stored = { version: 1, results: { [today - 2]: won(today - 2), [today - 1]: won(today - 1), [today]: { ...won(today), won: false } } };
  localStorage.setItem(saveKey("paper-fu-daily-v1"), JSON.stringify(stored));
  const record = readDailyRecord();
  assert.deepEqual(record, stored, "the record is read untouched");
  assert.equal(localStorage.getItem(saveKey("paper-fu-daily-v1")), JSON.stringify(stored), "nothing is rewritten");
  assert.deepEqual([streaks(record, today).played, streaks(record, today).total, streaks(record, today).totalWins], [3, 3, 2]);
});

test("the Daily Bout stays on offer every day, so a weekend never breaks the streak", () => {
  for (let day = 1; day <= 14; day += 1) {
    const date = new Date(2026, 11, day);
    assert.equal(contractOfTheDay(date), isNightShiftDay(date) ? "night-shift" : "daily-bout");
    assert.equal(contractOfTheDay(date, false), "daily-bout", "with Story still closed, the Daily Bout leads");
  }
  const page = readFileSync(new URL("../../app/today/today-page.tsx", import.meta.url), "utf8");
  assert.match(page, /<DailyContract now=\{now\} streakOnly \/>/, "the weekend Contract of the Day still offers the Daily Bout");
});

test("the Night Shift deals the same seeded board on weekends as it did on Story's home", () => {
  const { pkg } = demoEnv();
  // Pinned before the move (lane 26): the boards Story's home dealt for the weekend of 12-13 December 2026. Re-recorded
  // when Act I became cases (the rota is the package's playable chapters, so it shortened; the seeds are the day's own),
  // again when everything after Act I became coming soon (the rota holds live cases only: story-availability.test.mjs),
  // once more as each Act II case goes live, as Act III's key line moved ahead of Act II's side cases (S4-1),
  // as each Act III side case goes live (S4-6 on), as Act IV's side cases go live (S5-5), as each half of Act V's key line goes live (S6), and as its side cases do (S6-6).
  const before = {
    "2026-12-12": { day: "2026-12-12", arcId: "arc-bento", chapterId: "bento-1", seed: 1656960034 },
    "2026-12-13": { day: "2026-12-13", arcId: "arc-021", chapterId: "ch-021-1", seed: 2060944677 },
  };
  const days = recentNightShiftDays(new Date(2026, 11, 13));
  assert.deepEqual(days, ["2026-12-13", "2026-12-12", "2026-12-06", "2026-12-05"], "the record offers only weekend nights, newest first");
  for (const day of ["2026-12-12", "2026-12-13"]) assert.deepEqual(nightShiftFor(pkg, day), before[day]);
  assert.ok(days.every((day) => isNightShiftDay(new Date(`${day}T12:00:00`))));
});

test("the Night Shift desk gives the next local midnight across the weekend boundary", () => {
  assert.deepEqual(nextNightShiftDate(new Date(2026, 11, 11, 18)), new Date(2026, 11, 12));
  assert.deepEqual(nextNightShiftDate(new Date(2026, 11, 12, 18)), new Date(2026, 11, 13));
  assert.deepEqual(nextNightShiftDate(new Date(2026, 11, 13, 18)), new Date(2026, 11, 19));
  assert.deepEqual(nextNightShiftDate(new Date(2026, 11, 14, 18)), new Date(2026, 11, 19));
});

test("the schedule distinguishes upcoming, playable, parked and filed Night Shifts without changing the save", (t) => {
  const key = saveKey("paper-fu-story-saga-v1");
  const weekday = new Date(2026, 11, 11, 23, 59);
  const weekend = new Date(2026, 11, 12, 0, 0);
  // The test loader omits portrait images, so give the unrelated weekly row a result independent of its fighter art.
  for (const date of [weekday, weekend]) {
    noteFinishedBout({ kind: "incident", id: weeklyActivity(utcDay(+date)).id, winner: 0, human: 0, seats: [] });
  }
  t.after(() => {
    localStorage.removeItem(key);
    localStorage.removeItem(saveKey("finished-bouts-v1"));
  });
  const posted = (date, canOpen = () => true) => activitySchedule(+date, readDailyRecord(), canOpen).find((row) => row.label === "Night Shift");
  assert.equal(posted(weekday).state, "upcoming");
  assert.match(posted(weekday).detail, /^Next shift /);
  assert.equal(posted(weekend).state, "open");
  assert.equal(posted(weekend, (page) => page !== "campaigns").state, "gated");

  const day = "2026-12-12";
  const older = "2026-12-06";
  const parked = { arcId: "arc-001", chapterId: "parry-1", seed: 19, actions: [], night: older };
  const ready = { ...emptySaga(), parkedNights: { [older]: parked } };
  localStorage.setItem(key, JSON.stringify(ready));
  assert.equal(posted(weekday).state, "started");
  assert.equal(posted(weekday).detail, "1 saved shift to resume");

  const filed = fileNight(ready, { day, chapterId: "parry-1", won: true, rolls: 5, level: 2 });
  const saved = JSON.stringify(filed);
  localStorage.setItem(key, saved);
  assert.equal(posted(weekend).state, "filed");
  assert.equal(posted(weekend).detail, "Today's shift filed · 1 saved shift to resume");
  assert.deepEqual(posted(weekend).route, { page: "campaigns", story: { view: "night-shift" } });
  assert.equal(localStorage.getItem(key), saved);
});

test("Night Shift history is kept where it was: the Saga record's nights, read the same on Today", () => {
  const { pkg } = demoEnv();
  let saga = emptySaga(pkg);
  saga = fileNight(saga, { day: "2026-12-09", chapterId: "parry-1", won: true, rolls: 15, level: 6 });
  saga = fileNight(saga, { day: "2026-12-12", chapterId: "parry-2", won: false, rolls: 21, level: 3 });
  const round = JSON.parse(JSON.stringify(saga));
  assert.deepEqual(nightsOf(round), { worked: 2, archive: saga.nights.archive }, "a weekday night filed before the move stays in the record");
});

test("the Today rows registry lists only rows that are shown and whose page is open", () => {
  assert.ok(Array.isArray(TODAY_ROWS));
  const rows = [
    { id: "a", route: { page: "collection" }, status: () => ({ shown: true, done: false, label: "A", note: "" }) },
    { id: "b", route: { page: "cases" }, status: () => ({ shown: true, done: true, label: "B", note: "" }) },
    { id: "c", route: { page: "collection" }, status: () => ({ shown: false, done: false, label: "C", note: "" }) },
  ];
  const listed = todayRows(new Date(), (page) => page !== "cases", rows);
  assert.deepEqual(listed.map(({ row }) => row.id), ["a"]);
  const source = readFileSync(new URL("../../app/today/today-rows.ts", import.meta.url), "utf8");
  const body = source.slice(source.indexOf("TODAY_ROWS: readonly TodayRow[] = ["), source.indexOf("];"));
  for (const line of body.split("\n").slice(1).filter((entry) => entry.trim())) assert.match(line, /^\s+\w+.*\),?$|^\s+\/\//, `one row per line: ${line}`);
});
