// Hit Your Numbers on Today (app/today/quota-contract.ts): Quota as a Job Board contract kind and a weekly-rotating
// Contract of the Day format. The format is seeded by the week, so it is identical for everyone on a date; a quota
// contract and a Quota day only choose the Quota table, which the engine plays and files quarter by quarter.
import test from "node:test";
import assert from "node:assert/strict";
import board from "../../content/job-board.json" with { type: "json" };
import { contractById, dayBoard, shiftDay, TIERS } from "../../app/today/job-board.ts";
import { contractSetup } from "../../app/today/job-bout.ts";
import { DAILY_TABLE } from "../../app/today/daily-bout.ts";
import { contractHouseRules, dailyFormat, dailyTableFor, isQuotaContract, quotaWeekday, weekdayOf, weekOf } from "../../app/today/quota-contract.ts";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { SecondPrintingGame } from "../../engine/game.mjs";
import { quotaReceipt } from "../../engine/table-rules/quota.mjs";

const DAY_MS = 86_400_000;
// 2026-12-14 is a Monday.
const MONDAY = Math.round(Date.UTC(2026, 11, 14) / DAY_MS);
const WEEKS = 52;
const daysOf = (week) => Array.from({ length: 7 }, (_, offset) => MONDAY + week * 7 + offset);

test("the Contract of the Day format is seeded by the date: the same day always deals the same format", () => {
  for (let day = MONDAY - 400; day < MONDAY + 400; day += 1) {
    assert.deepEqual(dailyFormat(day), dailyFormat(day), `day ${day}`);
    assert.equal(weekdayOf(day), new Date(day * DAY_MS).getUTCDay());
    assert.equal(weekdayOf(weekOf(day)), 1, "a week starts on Monday");
  }
  // A player's local date is the key (app/today/local-day.ts): two players on the same date, in any time zone, share it.
  const morning = new Date(2026, 11, 16, 1, 0).getTime();
  const evening = new Date(2026, 11, 16, 23, 0).getTime();
  const dayNumber = (now) => { const date = new Date(now); return Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / DAY_MS); };
  assert.deepEqual(dailyFormat(dayNumber(morning)), dailyFormat(dayNumber(evening)));
});

test("each week has exactly one Hit Your Numbers day, on a weekday, and the day rotates from week to week", () => {
  const picked = new Set();
  for (let week = 0; week < WEEKS; week += 1) {
    const quotaDays = daysOf(week).filter((day) => dailyFormat(day).id === "quota");
    assert.equal(quotaDays.length, 1, `week ${week} has one Quota day`);
    const weekday = weekdayOf(quotaDays[0]);
    assert.ok(board.quota.contractOfTheDay.weekdays.includes(weekday), `week ${week}: day ${weekday} is a listed weekday`);
    assert.equal(quotaWeekday(quotaDays[0]), weekday);
    picked.add(weekday);
  }
  assert.equal(picked.size, board.quota.contractOfTheDay.weekdays.length, "over a year every listed weekday takes a turn");
});

test("a Quota day's Daily Bout is the shared table plus the house rule quota; every other day's is the shared table", () => {
  for (const day of daysOf(0).concat(daysOf(1))) {
    const table = dailyTableFor(day);
    if (dailyFormat(day).id === "quota") assert.deepEqual(table, { ...DAILY_TABLE, houseRules: ["quota"] });
    else assert.deepEqual(table, DAILY_TABLE);
  }
  assert.deepEqual(DAILY_TABLE.houseRules, [], "the shared table itself is unchanged");
});

test("quota contracts: one per tier in content/job-board.json, posted by the rotation, set up at a Quota table", () => {
  const quota = board.contracts.filter(isQuotaContract);
  assert.deepEqual(quota.map((contract) => contract.tier).sort(), [...TIERS].sort());
  for (const contract of quota) {
    assert.equal(contract.bonus, null, `${contract.id}: the quota is the objective, so it carries no second bonus clause`);
    assert.deepEqual(contractSetup("2026-12-14", contract, "DDB-CHR-CORE-001").houseRules, ["quota"]);
  }
  const ordinary = contractById("job-01");
  assert.equal(isQuotaContract(ordinary), false);
  assert.deepEqual(contractHouseRules(ordinary), []);
  assert.deepEqual(contractSetup("2026-12-14", ordinary, "DDB-CHR-CORE-002").houseRules, []);
  const posted = new Set();
  for (let offset = 0; offset < 120; offset += 1) for (const contract of dayBoard(shiftDay("2027-01-04", offset))) if (isQuotaContract(contract)) posted.add(contract.id);
  assert.deepEqual([...posted].sort(), quota.map((contract) => contract.id).sort(), "every quota contract comes up in its tier's rotation");
});

test("a quota contract's bout runs at a Quota table: its quarters are filed on the receipt, and it plays to the K.O.", async () => {
  const data = await loadSecondPrintingGameData({ starters: "canonical" });
  const contract = board.contracts.find((entry) => isQuotaContract(entry) && entry.tier === "routine");
  const setup = contractSetup("2026-12-14", contract, "DDB-CHR-CORE-001");
  const result = new SecondPrintingGame(data, { seed: setup.seed, table: { houseRules: setup.houseRules } }).run();
  assert.notEqual(result.winner, null);
  assert.ok(quotaReceipt(result.events, 0).quarters > 0, "the player's quarters are filed");
  const plain = new SecondPrintingGame(data, { seed: setup.seed, table: { houseRules: contractHouseRules(contractById("job-01")) } }).run();
  assert.equal(quotaReceipt(plain.events, 0).quarters, 0, "an ordinary contract files no quarters");
});
