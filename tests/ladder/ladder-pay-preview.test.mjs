import assert from "node:assert/strict";
import test from "node:test";
import { economy } from "../../app/career/career.ts";
import { ladderPayPreview } from "../../app/ladder/ladder-pay-preview.ts";
import { newRun, boutSetup } from "../../engine/ladder/run.mjs";
import { spendFullPay } from "../helpers/full-pay.mjs";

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
  assert.equal(oneLeft.auto.win.merit, 1, "the room's last Merit");
  // An open room on full pay (earnRules.fullPay): the skipped auto-battle earns the bout's full Merit, counted at the
  // Ladder's unwatched weight, so skipping never out-levels watching (lead's option B); fighting it yourself adds the
  // Hands-on bonus (earnRules.handsOn) on top.
  const open = ladderPayPreview(timesheet(0), setup, table, day);
  assert.equal(open.auto.win.clearance, Math.round(open.auto.win.merit * economy.packs.earnRules.clearance.weights["ladder-auto"]));
  assert.equal(open.hand.win.merit, open.auto.win.merit + Math.round(open.auto.win.merit * economy.packs.earnRules.handsOn.meritShare));
  // Past the day's full pay: the auto-battle table's 15% of a Certified win, 0.346 of it toward the level (owner, Dec 17).
  assert.deepEqual(ladderPayPreview(spendFullPay(timesheet(0), day), setup, table, day).auto.win, { merit: 15, clearance: 5 });
});

test("grudge bouts show no expected merit preview", () => {
  assert.equal(ladderPayPreview(state, { ...setup, event: { ...setup.event, kind: "ladder-grudge" } }, table, day), null);
});
