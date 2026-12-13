// Pay never rests on records the player can edit: the Hiring Round's daily full-pay cap counts the career's filed
// hires, a hire needs the career's own winning receipt, and an away clock edited back is raised to the latest day filed.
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
