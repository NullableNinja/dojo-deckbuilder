// Pay never rests on records the player can edit: the Hiring Round's daily full-pay cap counts the career's filed
// hires, a hire needs the career's own winning receipt, and an away clock edited back is raised to the latest day filed.
// First, before any module reads the date: "today" is one fixed day, so two reads never straddle a midnight
// (tests/helpers/fixed-today.mjs).
import "../helpers/fixed-today.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { fullPaidContractsToday, HIRING_ROUND_RULE } from "../../engine/ladder/temp-contract.mjs";
import { filedWin } from "../../app/career/filed-match.ts";
import { matchIdFor } from "../../app/career/career.ts";
import { accrueNow } from "../../app/career/away.ts";

const hire = (contract, at) => ({ matchId: `temp-contract:${contract}:0`, mode: `idea:${HIRING_ROUND_RULE}`, at });
const dayOf = (at) => (at ? at.slice(0, 10) : null);

test("the full-pay cap counts today's filed hires by contract, in filing order", () => {
  const receipts = [hire("tc-a", "2026-12-12T09:00:00Z"), hire("tc-b", "2026-12-12T10:00:00Z"), hire("tc-a", "2026-12-12T11:00:00Z"), hire("tc-old", "2026-12-11T09:00:00Z"), { matchId: "x", mode: "quick-duel", at: "2026-12-12T09:00:00Z" }];
  assert.equal(fullPaidContractsToday(receipts, "tc-a", "2026-12-12", dayOf), 0, "the first contract keeps its place");
  assert.equal(fullPaidContractsToday(receipts, "tc-b", "2026-12-12", dayOf), 1);
  assert.equal(fullPaidContractsToday(receipts, "tc-new", "2026-12-12", dayOf), 2, "yesterday's hires and other receipts do not count");
  assert.equal(fullPaidContractsToday(null, "tc-new", "2026-12-12", dayOf), 0);
});

test("a hire's receipt id never reads the contract record's day, so editing the record cannot pay a hire twice (lead's review of #166)", async () => {
  const { hireReceiptId } = await import("../../engine/ladder/temp-contract.mjs");
  const contract = { id: "tc-1", day: 20805 };
  assert.equal(hireReceiptId(contract, 0), hireReceiptId({ ...contract, day: contract.day + 500 }, 0));
  assert.equal(hireReceiptId(contract, 0), hireReceiptId({ ...contract, day: undefined }, 0));
});

// Honest edge, not fixed: a contract signed before midnight whose hires are filed after it counts toward the next
// day's full-pay places. Fixing it needs a signing record the career owns (the contract record is player-editable), so
// until then the hiring-tally rule grants no title (docs/decisions/bug-hunt-audit-cosmetics.md BH-AUD-10).
test("a contract counts toward the day it was signed, even when its hires are filed after midnight", { todo: "BH-AUD-10: needs a career-owned signing record" }, async () => {
  const { hireReceiptId } = await import("../../engine/ladder/temp-contract.mjs");
  const dayNumberOf = (at) => (at ? Math.floor(Date.parse(at) / 86_400_000) : null);
  const nextDay = Math.floor(Date.parse("2026-12-13T00:00:00Z") / 86_400_000);
  const filed = (id, at, time) => ({ matchId: hireReceiptId({ id }, at), mode: `idea:${HIRING_ROUND_RULE}`, at: time });
  // tc-1 was signed at 23:50 the day before; its hires are filed after midnight. tc-2 and tc-3 are signed and hired today.
  const receipts = [filed("tc-1", 0, "2026-12-13T00:05:00Z"), filed("tc-1", 1, "2026-12-13T00:20:00Z"), filed("tc-2", 0, "2026-12-13T09:00:00Z"), filed("tc-3", 0, "2026-12-13T10:00:00Z")];
  assert.equal(fullPaidContractsToday(receipts, "tc-4", nextDay, dayNumberOf), 2, "tc-4 is third among today's signings");
});

test("a hire needs the career's own winning receipt for that bout", () => {
  const setup = { mode: "quick-duel", seed: 99, fighters: ["F1", "F2"] };
  const career = (receipts) => ({ status: "career", state: { receipts }, restoredFromBackup: false });
  assert.equal(filedWin(setup, career([{ matchId: matchIdFor(setup), result: "win" }])), true);
  assert.equal(filedWin(setup, career([{ matchId: matchIdFor(setup), result: "loss" }])), false);
  assert.equal(filedWin(setup, career([])), false, "a finished-bouts note alone pays nothing");
  assert.equal(filedWin(setup, { status: "unavailable", state: null, restoredFromBackup: false }), false);
});

test("an away clock edited back is raised to the floor: no refill", () => {
  const HOUR = 3_600_000;
  const floor = Date.UTC(2026, 11, 12);
  const map = new Map([["paper-fu-away-v1", JSON.stringify({ version: 1, clock: floor - 200 * HOUR, spare: 0, drill: null, pending: 0, seq: 0, sheet: null, slip: null })]]);
  const storage = { getItem: (key) => [...map].find(([k]) => k.endsWith(key) || key.endsWith(k))?.[1] ?? null, setItem: (key, value) => map.set(key, value), removeItem: (key) => map.delete(key) };
  let credited = 0;
  const deps = {
    storage, now: () => floor + 2 * HOUR, floor: () => floor, roster: () => [], owned: () => [], lastFighter: () => null, style: () => "steady", edition: () => "second-printing",
    career: { profileId: () => "p", creditPaidTimeOff: (hours) => { credited += hours; return hours; }, paidTimeOff: () => ({ bank: 0, cap: 300, perHour: 10, bonus: 0.2 }), recordSparringSheet: () => ({ payroll: null, perReport: [] }), timesheet: () => null },
  };
  const result = accrueNow(deps);
  assert.ok(result.hours <= 2, `at most the hours since the floor, got ${result.hours}`);
  assert.ok(credited <= 2);
});

const HOUR = 3_600_000;
function awayDeps(clock, now, floor) {
  const map = new Map([["paper-fu-away-v1", JSON.stringify({ version: 1, clock, spare: 0, drill: null, pending: 0, seq: 0, sheet: null, slip: null })]]);
  const storage = { getItem: (key) => [...map].find(([k]) => k.endsWith(key) || key.endsWith(k))?.[1] ?? null, setItem: (key, value) => map.set(key, value), removeItem: (key) => map.delete(key) };
  return {
    storage, now: () => now, floor: () => floor, roster: () => [], owned: () => [], lastFighter: () => null, style: () => "steady", edition: () => "second-printing",
    career: { profileId: () => "p", creditPaidTimeOff: (hours) => hours, paidTimeOff: () => ({ bank: 0, cap: 300, perHour: 10, bonus: 0.2 }), recordSparringSheet: () => ({ payroll: null, perReport: [] }), timesheet: () => null },
  };
}

test("a night away from before midnight counts in full: 20:00 to 08:00 is 12 hours", () => {
  const yesterday = new Date(2026, 11, 11).getTime();
  const result = accrueNow(awayDeps(yesterday + 20 * HOUR, yesterday + 32 * HOUR, yesterday));
  assert.equal(result.hours, 12);
});

test("a long absence is capped by the away rules, not cut by the floor", () => {
  const left = new Date(2026, 11, 8).getTime();
  const result = accrueNow(awayDeps(left + 20 * HOUR, left + 4 * 24 * HOUR, left));
  assert.ok(result.hours > 24, `more than a day counts (${result.hours})`);
  assert.ok(result.hours <= 4 * 24, "never more than the time away");
});

test("the away floor is the latest day filed as the visit found it, whatever this visit reads later", async () => {
  const { setDayFloor, visitStartFloor, localDay } = await import("../../app/today/local-day.ts");
  setDayFloor(() => "2026-12-11");
  localDay();
  assert.equal(visitStartFloor(), "2026-12-11", "today's reads move the gates' floor, never the away floor");
  setDayFloor(() => null);
});

test("a hire's win is checked under the match the note names: a bout started over still pays, a borrowed win does not", async () => {
  const { boutWinFiled } = await import("../../app/career/filed-match.ts");
  const { restartSeed } = await import("../../app/mat/engine-session.ts");
  const setup = { mode: "quick-duel", seed: 41, fighters: ["F1", "F2"] };
  const restarted = matchIdFor({ ...setup, seed: restartSeed(41, 1) });
  const career = (receipts) => ({ status: "career", state: { receipts }, restoredFromBackup: false });
  const won = career([{ matchId: restarted, result: "win" }, { matchId: "quick-duel:7:F1+F9", result: "win" }]);
  assert.equal(boutWinFiled({ matchId: restarted }, setup, won), true, "the restarted bout's own win");
  assert.equal(boutWinFiled({}, setup, won), false, "not the dealt seed's");
  assert.equal(boutWinFiled({ matchId: "quick-duel:7:F1+F9" }, setup, won), false, "another pairing's win is not this bout's");
  assert.equal(boutWinFiled({ matchId: restarted }, setup, career([{ matchId: restarted, result: "loss" }])), false);
});
