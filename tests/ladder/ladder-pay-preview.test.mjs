import assert from "node:assert/strict";
import test from "node:test";
import { economy } from "../../app/career/career.ts";
import { ladderPayPreview } from "../../app/ladder/ladder-pay-preview.ts";
import { newRun, boutSetup } from "../../engine/ladder/run.mjs";

const day = "2026-12-14";
const state = economy.newCareer({ profileId: "ladder-preview", createdAt: day + "T12:00:00Z", rngSeed: 1 });
const setup = { ...boutSetup(newRun("DDB-CHR-CORE-004", 17)), difficulty: "certified" };
const table = { tempo: true, locations: false, balancedMarket: true, houseRules: [] };
const timesheet = (used, carried = 0) => ({ ...state, timesheet: { day, used, carried, bySource: { "ladder-auto": used } } });

test("Ladder preview shows both amounts at full, partly full, and with the Ladder's room open", () => {
  const room = economy.timesheet(state, day, "ladder-auto").allowance;
  const full = ladderPayPreview(timesheet(room), setup, table, day);
  assert.deepEqual(full.auto.win, { merit: 0, clearance: 0 });
  assert.ok(full.hand.win.merit > 0);
  assert.equal(full.hand.win.clearance, full.hand.win.merit);
  const oneLeft = ladderPayPreview(timesheet(room - 1), setup, table, day);
  assert.deepEqual(oneLeft.auto.win, { merit: 1, clearance: 0 });
  // An open room: the auto-battle table's 15% of a Certified win, 0.346 of it toward the level (owner, Dec 17).
  const open = ladderPayPreview(timesheet(0), setup, table, day);
  assert.deepEqual(open.auto.win, { merit: 15, clearance: 5 });
});

test("grudge bouts show no expected merit preview", () => {
  assert.equal(ladderPayPreview(state, { ...setup, event: { ...setup.event, kind: "ladder-grudge" } }, table, day), null);
});
