// A finished run's commendation (app/ladder/ladder-commendation.ts, filed through careerStore.recordFieldTestRun:
// earnRules.fieldTestRun). The lead's decisions after the Ladder rules audit: the first pass with a fighter is pinned,
// and a reel watched from the one-tap Auto-battle counts as ladder-watched even in a run that also used Standing
// Orders ("Auto must never read as second-class"); only the reels the orders played count as auto-continue-watched.
import "../equivalence/base-roster-pin.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import "../helpers/tsx-hooks.mjs";
import { newRun } from "../../app/ladder/ladder-run.ts";
import { defaultOrders } from "../../app/ladder/ladder-orders.ts";

const { commendationFiling } = await import("../../app/ladder/ladder-commendation.ts");
const { economy } = await import("../../app/career/career.ts");
const { spendFullPay } = await import("../helpers/full-pay.mjs");

const FIGHTER = "DDB-CHR-CORE-001";
const DAY = "2026-12-14";
const NOBODY = { floors: 0, wins: 0, runsWon: 0, byFighter: {} };
const career = () => economy.newCareer({ profileId: "commendation", createdAt: `${DAY}T08:00:00Z`, rngSeed: 1 });
const finished = (bouts, extra = {}) => ({ ...newRun(FIGHTER, 5, `${DAY}T08:00:00Z`), status: "won", stop: 999, bouts, ...extra });
// Past the day's full pay, where a watched reel counts by its source's share (earnRules.clearance.watchedReelShare).
const file = (run) => economy.applyFieldTestRun(spendFullPay(career(), DAY), { ...commendationFiling(run, NOBODY), day: DAY, at: `${DAY}T20:00:00Z` }).payroll;
const counted = (payroll) => payroll.lines.reduce((sum, line) => sum + (line.counted ?? 0), 0);

test("the first pass with a fighter: a passed run whose fighter has now passed exactly once", () => {
  const run = finished([{ stop: 0, won: true, auto: false }]);
  const passedOnce = { ...NOBODY, byFighter: { [FIGHTER]: { passed: 1 } } };
  assert.equal(commendationFiling(run, passedOnce).firstPassWithFighter, true);
  assert.equal(commendationFiling(run, { ...NOBODY, byFighter: { [FIGHTER]: { passed: 2 } } }).firstPassWithFighter, false, "a second pass");
  assert.equal(commendationFiling({ ...run, status: "lost" }, passedOnce).firstPassWithFighter, false, "not passed");
  const pay = economy.applyFieldTestRun(career(), { ...commendationFiling(run, passedOnce), day: DAY, at: `${DAY}T20:00:00Z` }).payroll;
  assert.ok(pay.lines.some((line) => line.id === "field-first-pass"));
});

test("a one-tap reel watched in a run that also used Standing Orders counts as ladder-watched, not as the chain's", () => {
  // Two bouts by hand and two reels watched to their end; the chain fought other stops (its log), all of them won.
  const bouts = [{ stop: 0, won: true, auto: false }, { stop: 1, won: true, auto: false }, { stop: 2, won: true, auto: true, watched: true }, { stop: 3, won: true, auto: true, watched: true }];
  const chainLog = [{ stop: 7, kind: "fight", text: "bout" }];
  const withoutOrders = finished(bouts);
  const oneTapInChainRun = finished(bouts, { orders: defaultOrders(), orderLog: chainLog });
  const chainWatched = finished(bouts, { orders: defaultOrders(), orderLog: [{ stop: 2, kind: "fight", text: "bout" }, { stop: 3, kind: "fight", text: "bout" }] });
  const filing = commendationFiling(oneTapInChainRun, NOBODY);
  assert.equal(filing.watchedShare, 2 / 4);
  assert.equal(filing.chainWatchedShare, 0);
  assert.equal(commendationFiling(chainWatched, NOBODY).chainWatchedShare, 2 / 4);
  assert.equal(counted(file(oneTapInChainRun)), counted(file(withoutOrders)), "the same as in a run without orders");
  assert.ok(counted(file(oneTapInChainRun)) > counted(file(chainWatched)), "reels the orders played count at the chain's own weight");
});
