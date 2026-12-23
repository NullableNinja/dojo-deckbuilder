// "Keep going unpaid" (content/field-test.json autoContinue.fixedStops; app/mat/auto-continue.ts): a bout filed unpaid
// pays 0 Merit and files no Personnel or Seniority, and it earns nothing toward a later bout either (Ladder rules
// audit, finding 3). Before this, an unpaid win still carried the match's extras, so it raised the win streak and the
// next paid win collected the streak's Ticket Stubs on the strength of unpaid ones.
import "../equivalence/base-roster-pin.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { economy } from "../../app/career/career.ts";
import { timesheetReceipt } from "../../engine/economy/timesheet.mjs";

const DAY = "2026-12-14";
let count = 0;
const win = () => ({ matchId: `unpaid-${(count += 1)}`, mode: "quick-duel", table: "auto-battle", event: "field-test", result: "win", rounds: 5, difficulty: "certified", promotions: 0, opponents: 1, played: {}, day: DAY, at: `${DAY}T12:00:00Z` });
const fullRoom = (state) => ({ ...state, timesheet: { day: DAY, used: 1350, carried: 0, bySource: { "ladder-auto": 1350 } } });

test("unpaid wins leave the streak where it was, so the next paid win collects no streak bonus they did not earn", () => {
  let state = fullRoom(economy.newCareer({ profileId: "unpaid", createdAt: `${DAY}T08:00:00Z`, rngSeed: 1 }));
  const streakBefore = state.streak.current;
  for (let index = 0; index < 2; index += 1) {
    const filed = economy.applyMatchResult(state, timesheetReceipt(win(), "auto-continue", { unpaid: true }));
    assert.equal(filed.payroll.merit, 0);
    assert.equal(filed.payroll.stubs ?? 0, 0);
    state = filed.state;
  }
  assert.equal(state.streak.current, streakBefore, "unpaid wins are not on the streak");
  const paid = economy.applyMatchResult(state, timesheetReceipt(win(), "auto-continue-watched", { speed: 1, watchedSeconds: 30, reelSeconds: 30 }));
  assert.equal(paid.payroll.lines.some((line) => line.id === "win-streak"), false, "no streak bonus from unpaid wins");
  assert.equal(paid.state.streak.current, streakBefore + 1);
});
