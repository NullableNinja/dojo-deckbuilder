// A device clock set back never reopens a day already filed: every daily gate reads today as max(the calendar day,
// the career's latest day filed). An honest player (a clock that only moves forward, a time-zone hop) loses nothing
// but, at worst, a day's extra.
// First, before any module reads the date: "today" is one fixed day, so two reads never straddle a midnight
// (tests/helpers/fixed-today.mjs).
import "../helpers/fixed-today.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { createCareerStore, economy, exportCode, parseCode } from "../../app/career/career.ts";
import { dayStart, filedDate, laterDay, localDay } from "../../app/today/local-day.ts";
import { hoursAway } from "../../engine/economy/away.mjs";

function memoryStorage() {
  const map = new Map();
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}
let clock = new Date(2026, 11, 12, 15);
const store = () => createCareerStore({ storage: () => memoryStorage(), now: () => clock, random: () => 0.42 });
const win = (matchId) => ({ matchId, mode: "quick-duel", table: "vs-bots", result: "win", rounds: 8, promotions: 0, opponents: 1 });
const firstWinMerit = (payroll) => payroll.lines.filter((line) => line.id === economy.packs.earnRules.bonuses.find((bonus) => bonus.when === "first-win-local-day")?.id).reduce((sum, line) => sum + line.merit, 0);

test("the filed date is the clock, unless the latest day filed is later", () => {
  const now = new Date(2026, 11, 12, 9);
  assert.equal(filedDate(now, null), now);
  assert.equal(filedDate(now, "2026-12-11"), now, "an earlier floor changes nothing");
  assert.equal(filedDate(now, "2026-12-12"), now);
  assert.equal(localDay(filedDate(now, "2026-12-15")), "2026-12-15", "a clock set back reads the floor day");
  assert.equal(laterDay("2026-12-15", "2026-12-09"), "2026-12-15");
  assert.equal(laterDay(null, "garbage"), null);
});

test("the first win of the day pays once, however far the clock is set back", () => {
  const career = store();
  clock = new Date(2026, 11, 12, 15);
  const first = career.fileResult(win("w-1"));
  assert.ok(firstWinMerit(first) > 0, "today's first win pays its bonus");
  assert.equal(career.get().state.latestDay, "2026-12-12");
  clock = new Date(2026, 11, 10, 15); // set back two days
  const rolledBack = career.fileResult(win("w-2"));
  assert.equal(firstWinMerit(rolledBack), 0, "a rolled-back day is not a new day");
  assert.equal(career.get().state.latestDay, "2026-12-12", "the latest day never moves back");
  clock = new Date(2026, 11, 13, 9); // the honest next day
  assert.ok(firstWinMerit(career.fileResult(win("w-3"))) > 0, "the next real day pays again");
});

test("the latest day filed survives a Dojo Record code and takes the later day in a merge", async () => {
  const career = store();
  clock = new Date(2026, 11, 14, 10);
  career.fileResult(win("m-1"));
  const state = career.get().state;
  assert.equal((await parseCode(await exportCode(state))).latestDay, "2026-12-14");
  const older = { ...state, latestDay: "2026-12-01" };
  assert.equal(economy.mergeCareers(older, state).latestDay, "2026-12-14");
  assert.equal(economy.mergeCareers(state, older).latestDay, "2026-12-14");
});

test("the away clock floored at the latest day earns no hours while the clock is set back", () => {
  const latest = "2026-12-20";
  const lastSeen = dayStart(latest) + 2 * 3_600_000;
  const rolledBack = new Date(2026, 11, 15, 12).getTime();
  const floored = Math.max(rolledBack, dayStart(latest));
  assert.equal(hoursAway(lastSeen, floored, 24).hours, 0, "nothing accrues before the latest day filed");
  const honest = dayStart(latest) + 7 * 3_600_000;
  assert.equal(hoursAway(lastSeen, Math.max(honest, dayStart(latest)), 24).hours, 5, "honest time away still counts");
});

// Last in the file: it moves this process's remembered day forward for good.
test("every default daily gate (local day, day number, ISO week) reads the floor day", async () => {
  const { localDayNumber, setDayFloor } = await import("../../app/today/local-day.ts");
  const { weekKey } = await import("../../app/today/quarterly-review.ts");
  setDayFloor(() => "2099-06-17");
  assert.equal(localDay(), "2099-06-17");
  assert.equal(localDayNumber(), Math.round(Date.UTC(2099, 5, 17) / 86_400_000));
  assert.equal(weekKey(), "2099-W25");
  setDayFloor(() => null);
  assert.equal(localDay(), "2099-06-17", "this visit remembers the latest day it has seen");
});

test("a zero-pay Ladder Auto win leaves the next eligible win's bonus intact", async () => {
  const day = "2026-12-14";
  const initial = {
    ...economy.newCareer({ profileId: "unpaid-win", createdAt: day + "T12:00:00Z", rngSeed: 91 }),
    // The Ladder's room is full (packs.json earnRules.timesheet.sources "ladder-auto" dayMerit).
    timesheet: { day, used: 1350, carried: 0, bySource: { "ladder-auto": 1350 } },
  };
  const unpaid = economy.applyMatchResult(initial, { ...win("auto-win"), mode: "field-test", table: "auto-battle", day });
  assert.equal(unpaid.payroll.merit, 0);
  assert.equal(unpaid.state.stats.wins, 1, "the win remains in the record");
  assert.equal(unpaid.state.streak.lastWinDay, day);
  assert.equal(unpaid.state.streak.lastFirstWinBonusDay, null);
  const restored = await parseCode(await exportCode(unpaid.state));
  const merged = economy.mergeCareers(unpaid.state, restored);
  const first = economy.applyMatchResult(merged, { ...win("hand-win"), day });
  assert.ok(firstWinMerit(first.payroll) > 0);
  assert.ok(first.payroll.stubs > 0);
  assert.equal(firstWinMerit(economy.applyMatchResult(first.state, { ...win("second-hand-win"), day }).payroll), 0);
});
