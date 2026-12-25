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

// Who played each bout is recorded on the bout when it is filed (`chain`: Standing Orders filed it), never read back
// from the stop index or the orders log: a Spare Uniform retry shares its stop, and the log keeps only its latest lines.
const handFought = [{ stop: 0, won: true, auto: false }, { stop: 1, won: true, auto: false }];
const oneTap = (stop, won = true) => ({ stop, won, auto: true, watched: true });
const chained = (stop, won = true) => ({ ...oneTap(stop, won), chain: true });

test("a one-tap reel watched in a run that also used Standing Orders counts as ladder-watched, not as the chain's", () => {
  const bouts = [...handFought, oneTap(2), oneTap(3)];
  const oneTapInChainRun = finished([...bouts, { stop: 4, won: true, auto: true, chain: true }], { orders: defaultOrders() });
  const chainWatched = finished([...handFought, chained(2), chained(3)], { orders: defaultOrders() });
  const filing = commendationFiling(oneTapInChainRun, NOBODY);
  assert.equal(filing.watchedShare, 2 / 5);
  assert.equal(filing.chainWatchedShare, 0, "the chain's bout was not watched");
  assert.equal(commendationFiling(chainWatched, NOBODY).chainWatchedShare, 2 / 4);
  assert.equal(counted(file(finished([...bouts, { stop: 4, won: true, auto: true }]))), counted(file(oneTapInChainRun)), "the same as in a run without orders");
  assert.ok(counted(file(finished(bouts, { orders: defaultOrders() }))) > counted(file(chainWatched)), "reels the orders played count at the chain's own weight");
});

test("a Spare Uniform retry at the same stop files each attempt by who played it, both ways round", () => {
  const chainThenOneTap = commendationFiling(finished([...handFought, chained(2, false), oneTap(2)], { orders: defaultOrders() }), NOBODY);
  assert.equal(chainThenOneTap.chainWatchedShare, 1 / 4, "the chain's lost attempt");
  assert.equal(chainThenOneTap.watchedShare, 1 / 4, "the one-tap retry that won");
  const oneTapThenChain = commendationFiling(finished([...handFought, oneTap(2, false), chained(2)], { orders: defaultOrders() }), NOBODY);
  assert.equal(oneTapThenChain.watchedShare, 1 / 4, "the one-tap attempt that lost");
  assert.equal(oneTapThenChain.chainWatchedShare, 1 / 4, "the chain's retry");
});

test("a long chained run's early reels stay the chain's, though the orders log has dropped their lines", () => {
  const early = Array.from({ length: 40 }, (_, stop) => chained(stop));
  const latestOnly = Array.from({ length: 132 }, (_, at) => ({ stop: 200 + at, kind: "pass", text: "pass" }));
  const filing = commendationFiling(finished(early, { orders: defaultOrders(), orderLog: latestOnly }), NOBODY);
  assert.equal(filing.chainWatchedShare, 1);
  assert.equal(filing.watchedShare, 0, "never filed as one-tap reels, which pay more");
});

test("the bout records who played it when it is filed: Standing Orders' fight step marks it, a one-tap filing does not", async () => {
  const { applyStep } = await import("../../engine/ladder/orders.mjs");
  const { isFight, recordBout, stopsFor } = await import("../../engine/ladder/run.mjs");
  const run = newRun(FIGHTER, 5, `${DAY}T08:00:00Z`);
  const at = { ...run, stop: stopsFor(run).findIndex((stop) => isFight(stop.kind)) };
  const result = { won: true, hpAfter: at.hp, opponentId: "DDB-CHR-CORE-002" };
  assert.equal(applyStep(at, { kind: "fight" }, result).bouts.at(-1).chain, true);
  assert.equal("chain" in recordBout(at, { ...result, stop: at.stop, auto: true, watched: true }).bouts.at(-1), false);
  assert.equal("chain" in recordBout(at, { ...result, stop: at.stop, auto: false, chain: true }).bouts.at(-1), false, "a bout by hand is never the chain's");
});
