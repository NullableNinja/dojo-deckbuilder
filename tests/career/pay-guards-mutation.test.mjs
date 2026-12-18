// Edges of the pay engine a mutation sweep found untested (engine/economy/*): the paid-ids hash and dedupe that stop a
// match paying twice, the self-play share that earns Booster Tickets at exactly its threshold, fractional watch counts,
// the Timesheet's "full" meter and its validator, Paid Time Off's validator and the effort bonus's unwatched share.
import test from "node:test";
import assert from "node:assert/strict";
import { idWasPaid, mergePaidIds, paidIdHash, writePaidIds } from "../../engine/economy/paid-ids.mjs";
import { autoPlayShare, readWatchedSpeeds } from "../../engine/economy/payroll.mjs";
import { timesheetStatus, validateTimesheetRules } from "../../engine/economy/timesheet.mjs";
import { validatePaidTimeOffRules } from "../../engine/economy/paid-time-off.mjs";
import { effortParts } from "../../engine/economy/effort.mjs";

test("a paid id's hash is 32-bit FNV-1a, unchanged, so records saved by older builds still match", () => {
  // Published FNV-1a 32-bit values: a changed hash would make every stored record miss and let old matches pay again.
  assert.equal(paidIdHash(""), 0x811c9dc5);
  assert.equal(paidIdHash("a"), 0xe40c292c);
  assert.equal(paidIdHash("foobar"), 0xbf9cf968);
});

test("a match counts as paid only when its own id is listed or recorded", () => {
  const state = { receipts: [{ matchId: "quick-duel:1:a+b" }], paidIds: writePaidIds([paidIdHash("ladder:7")]) };
  assert.equal(idWasPaid(state, "quick-duel:1:a+b"), true, "a listed receipt");
  assert.equal(idWasPaid(state, "ladder:7"), true, "a recorded hash");
  assert.equal(idWasPaid(state, "quick-duel:2:a+b"), false, "another match is not paid because some receipt exists");
  assert.equal(idWasPaid({ receipts: [] }, "quick-duel:2:a+b"), false);
});

test("merging two copies keeps a record that only one of them holds", () => {
  const record = writePaidIds([paidIdHash("one"), paidIdHash("two")]);
  assert.equal(mergePaidIds(record, undefined), record, "the local copy's record survives a copy without one");
  assert.equal(mergePaidIds(undefined, record), record, "an imported record is taken in");
  assert.equal(mergePaidIds(undefined, undefined), undefined);
});

const AUTO = { earn: { autoPlay: { allAutoMeritShare: 0.75, ticketsNeedSelfShare: 0.5 } } };

test("Booster Tickets pay when exactly the required share of turns was played by hand", () => {
  assert.equal(autoPlayShare(AUTO, { turns: 10, autoTurns: 5 }).ticketsPaid, true, "5 of 10 by hand meets a 0.5 share");
  assert.equal(autoPlayShare(AUTO, { turns: 10, autoTurns: 6 }).ticketsPaid, false, "4 of 10 does not");
});

test("a watched-speed count is a whole number of turns, rounded down", () => {
  assert.deepEqual(readWatchedSpeeds({ 2: 1.5 }, 4), { 2: 1 }, "1.5 turns at 2x count as 1");
  assert.deepEqual(readWatchedSpeeds({ 2: 3, 4: 3 }, 4), { 4: 3, 2: 1 }, "never more turns than were watched");
});

const SHEET_RULES = { dailyMerit: 100, carryDays: 2, sources: {} };

test("the Timesheet reads full when nothing is left, not only below nothing", () => {
  const day = "2027-03-02";
  assert.equal(timesheetStatus({ day, used: 100, carried: 0, bySource: {} }, SHEET_RULES, day).full, true, "used exactly the allowance");
  assert.equal(timesheetStatus({ day, used: 99, carried: 0, bySource: {} }, SHEET_RULES, day).full, false);
});

test("the Timesheet rules check reports missing sources instead of throwing", () => {
  for (const sources of [null, undefined, "unpaid"]) {
    const errors = validateTimesheetRules({ dailyMerit: 100, carryDays: 2, sources });
    assert.ok(errors.includes("timesheet: no sources"), `sources ${JSON.stringify(sources)}: ${errors.join("; ")}`);
  }
});

test("Paid Time Off accepts a rate of zero per hour (switched off) and refuses a negative one", () => {
  const perHourError = (perHour) => validatePaidTimeOffRules({ perHour, bank: 0, bonus: 0 }).some((error) => error.includes("perHour"));
  assert.equal(perHourError(0), false);
  assert.equal(perHourError(-1), true);
});

test("the effort bonus's unwatched part follows unwatchedEffortShare when it is tuned above zero", () => {
  const lines = [{ id: "effort", merit: 100, rate: 0.75 }];
  const autoShare = { line: { turns: 4, unwatchedTurns: 2 } };
  // keep 0.5: skipped = (1 - 0.75) / (1 - 0.5) = 0.5; the unwatched part is 100 x 0.5 x 0.5 / 0.75 = 33.
  assert.deepEqual(effortParts({ autoPlay: { unwatchedEffortShare: 0.5 } }, lines, [100], autoShare), [33]);
  assert.deepEqual(effortParts({ autoPlay: { unwatchedEffortShare: 0 } }, lines, [100], autoShare), [0], "shipped at 0: none");
});
