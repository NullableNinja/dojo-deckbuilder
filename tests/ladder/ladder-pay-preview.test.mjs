import assert from "node:assert/strict";
import test from "node:test";
import { economy } from "../../app/career/career.ts";
import { ladderPayPreview } from "../../app/ladder/ladder-pay-preview.ts";
import { newRun, boutSetup } from "../../engine/ladder/run.mjs";
import { spendFullPay } from "../helpers/full-pay.mjs";
import { ditheredMerit } from "../../engine/economy/watched-source.mjs";
import { matchIdFor } from "../../app/career/match-id.ts";

const day = "2026-12-14";
const state = economy.newCareer({ profileId: "ladder-preview", createdAt: day + "T12:00:00Z", rngSeed: 1 });
const setup = { ...boutSetup(newRun("DDB-CHR-CORE-004", 17, `${day}T12:00:00.000Z`)), difficulty: "certified" };
const table = { tempo: true, locations: false, balancedMarket: true, houseRules: [] };
const UNWATCHED = { watch: false }, WATCHED = { watch: true };
const timesheet = (used, carried = 0) => ({ ...state, timesheet: { day, used, carried, bySource: { "ladder-auto": used } } });

test("Ladder preview, Watch off: the unwatched Auto-battle with the Timesheet full, partly full and with the Ladder's room open", () => {
  const room = economy.timesheet(state, day, "ladder-auto").allowance;
  const full = ladderPayPreview(timesheet(room), setup, table, day, UNWATCHED);
  assert.deepEqual(full.auto.win, { merit: 0, clearance: 0 });
  assert.ok(full.hand.win.merit > 0);
  assert.equal(full.hand.win.clearance, full.hand.win.merit);
  const oneLeft = ladderPayPreview(timesheet(room - 1), setup, table, day, UNWATCHED);
  assert.equal(oneLeft.auto.win.merit, 1, "the room's last Merit");
  // An open room on full pay (earnRules.fullPay): the skipped auto-battle earns the bout's full Merit, counted at the
  // Ladder's unwatched weight, so skipping never out-levels watching (lead's option B); fighting it yourself adds the
  // Hands-on bonus (earnRules.handsOn) on top.
  const open = ladderPayPreview(timesheet(0), setup, table, day, UNWATCHED);
  assert.equal(open.auto.win.clearance, Math.round(open.auto.win.merit * economy.packs.earnRules.clearance.weights["ladder-auto"]));
  assert.equal(open.hand.win.merit, open.auto.win.merit + Math.round(open.auto.win.merit * economy.packs.earnRules.handsOn.meritShare));
  // Past the day's full pay: the auto-battle table's 15% of a Certified win, 0.346 of it toward the level (owner, Dec 17).
  assert.deepEqual(ladderPayPreview(spendFullPay(timesheet(0), day), setup, table, day, UNWATCHED).auto.win, { merit: 15, clearance: 5 });
});

test("grudge bouts show no expected merit preview", () => {
  assert.equal(ladderPayPreview(state, { ...setup, event: { ...setup.event, kind: "ladder-grudge" } }, table, day, WATCHED), null);
});

// Watch is on by default (app/ladder/ladder-run-view.tsx): a tap files the reel as ladder-watched, which the Timesheet
// never charges (earnRules.timesheet.sources["ladder-watched"].free) and full pay counts as by hand (earnRules.fullPay),
// so the chip must price that, not the unwatched bout (Ladder rules audit, finding 4; "Auto is never second class").
test("Ladder preview, Watch on: the chip prices the watched reel, paid and counted in full even with the Timesheet full", () => {
  const room = economy.timesheet(state, day, "ladder-auto").allowance;
  const open = ladderPayPreview(timesheet(0), setup, table, day, WATCHED);
  const unwatched = ladderPayPreview(timesheet(0), setup, table, day, UNWATCHED);
  assert.equal(open.auto.win.merit, unwatched.auto.win.merit, "the same Merit as the unwatched bout on full pay");
  assert.equal(open.auto.win.clearance, open.auto.win.merit, "counted in full toward the level, not at the unwatched weight");
  assert.ok(open.auto.win.clearance > unwatched.auto.win.clearance);
  const full = ladderPayPreview(timesheet(room), setup, table, day, WATCHED);
  assert.deepEqual(full.auto.win, open.auto.win, "a full Timesheet never charges a watched reel");
  assert.equal(full.watch, true);
});

test("the full-Timesheet note says a watched reel still pays; only an unwatched Auto-battle pays 0", async () => {
  const { readFileSync } = await import("node:fs");
  const preview = readFileSync(new URL("../../app/ladder/ladder-objective-preview.tsx", import.meta.url), "utf8");
  assert.match(preview, /preview\.watch \? "The Timesheet is full\. A watched reel is never charged to it and pays as shown; an unwatched Auto-battle pays 0 Merit\."/);
  assert.doesNotMatch(preview, /The Timesheet is full\. Auto-battle pays 0 Merit\./, "never the blanket 0");
  assert.match(preview, /Auto-battle unwatched pays 0 Merit; tick Watch auto-battles play out to be paid\./, "Watch off: the control by its name (UX desk)");
  assert.match(readFileSync(new URL("../../app/ladder/ladder-stop-panel.tsx", import.meta.url), "utf8"), /useLadderPayPreview\(run, watch\)/, "the switch the tap reads");
});

// The lead's review of #647: the watched forecast carries Ringside's speed and a full watch, as a reel played to its
// end at that speed files (watchedSeconds over reelSeconds), so the level figure is exact at 2x and 4x too. Past the
// day's full pay a watched reel counts its clearance weight times min(1, watchedReelShare x the share watched).
test("Watch on: the forecast is exact at the reel's speed, 2x counting what a full 2x watch files", () => {
  const earn = economy.packs.earnRules;
  const spent = spendFullPay(timesheet(0), day);
  const at = (speed) => ladderPayPreview(spent, setup, table, day, { watch: true, speed }).auto.win;
  const weight = earn.clearance.weights["ladder-watched"];
  const share = Number(earn.clearance.watchedReelShare["ladder-watched"]);
  for (const speed of [2, 4]) {
    const win = at(speed);
    // Dithered by the bout's match id, the one its receipt files under (matchIdFor), so the forecast is the filed credit.
    const matchId = matchIdFor({ mode: "quick-duel", seed: setup.seed, fighters: [setup.fighterId, setup.opponentId] });
    assert.equal(win.clearance, ditheredMerit(win.merit * weight * Math.min(1, share / speed), matchId, 0), `${speed}x`);
    assert.deepEqual(at(speed), win, `${speed}x: the same forecast every time`);
  }
  assert.ok(at(2).clearance < at(1).clearance, "a 2x watch counts less past full pay");
  assert.deepEqual(at(0), at(1), "Step is watched at the player's own pace: as 1x");
});
