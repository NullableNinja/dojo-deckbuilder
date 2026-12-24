// A watched Ladder reel's level credit follows the time it played (lead, Dec 22: "an hour watched levels you as fast as
// an hour played", whatever the reel's length). Each reel counts min(1, k x its watched seconds / its 1x seconds), with
// k per way of watching (earnRules.clearance.watchedReelShare: the stop's reel, the auto-continue chain), calibrated over
// seeded reels and each way's real time between reels (scripts/measure/auto-pacing-measure.mjs), so an hour of either
// at 1x counts within 5% under an hour of the Ladder by hand, and 2x or 4x counts less. That is Auto's everyday rate:
// on full pay (earnRules.fullPay) a watched reel counts in full, so these run on a career whose full pay is used up.
import assert from "node:assert/strict";
import test from "node:test";
import { economy } from "../../app/career/career.ts";
import { timesheetReceipt } from "../../engine/economy/timesheet.mjs";
import { ladderFiling, watchPace } from "../../app/ladder/ladder-merit-stamp.ts";
import { reelWatch } from "../../app/ladder/ladder-reel-watch.ts";
import { reelPlannedSeconds } from "../../app/mat/reel-timing.ts";
import { sessionYield, watchedReelShareFor } from "../../scripts/measure/auto-pacing-measure.mjs";
import { ladderReelSeconds, reelSpread } from "../../scripts/measure/ladder-reels.mjs";
import { spendFullPay, withoutFullPay, withoutHandsOn } from "../helpers/full-pay.mjs";
import { loadEconomy } from "../../scripts/lib/economy-inputs.mjs";
import { ditheredCredit } from "../helpers/dithered-credit.mjs";

const SHARES = economy.packs.earnRules.clearance.watchedReelShare;
const economyPacks = economy.packs;
const DAY = "2026-12-18";
const fresh = () => spendFullPay(economy.newCareer({ profileId: "reel", createdAt: "2026-12-01T00:00:00Z", rngSeed: 4 }), DAY);
const bout = (won) => ({ matchId: `reel-${won}`, mode: "quick-duel", table: "auto-battle", result: won ? "win" : "loss", rounds: 7, difficulty: "certified", promotions: 0, opponents: 1, event: "field-test", day: DAY, at: null });
const payroll = (won, source, options) => economy.applyMatchResult(fresh(), timesheetReceipt(bout(won), source, options)).payroll;
const WAYS = [["ladder-watched", "the stop's reel"], ["ladder-chain-watched", "the auto-continue chain"]];

test("a reel counts k times the share of its 1x length it played, never more than in full; faster counts less", () => {
  for (const source of ["ladder-watched", "auto-continue-watched"]) {
    const k = SHARES[source];
    assert.ok(k > 0 && k <= 1, `${source}: ${k}`);
    for (const won of [true, false]) {
      const { merit } = payroll(won, source, { watchedSeconds: 20, reelSeconds: 20 });
      const counted = (watchedSeconds, reelSeconds) => payroll(won, source, { watchedSeconds, reelSeconds }).counted;
      // Exactly the dithered credit of its fixed id (watched-source.mjs ditheredMerit), never plain rounding.
      const weight = economy.packs.earnRules.clearance.weights[source];
      const exact = (watchedSeconds, reelSeconds) => ditheredCredit(payroll(won, source, { watchedSeconds, reelSeconds }), weight * Math.min(1, (k * watchedSeconds) / reelSeconds), bout(won).matchId);
      assert.equal(counted(20, 20), exact(20, 20), `${source}: a whole 1x reel counts k (${merit} x ${k}, dithered)`);
      assert.equal(counted(10, 20), exact(10, 20), `${source}: at 2x, half that`);
      assert.equal(counted(40, 10), merit, `${source}: never more than in full`);
      assert.equal(counted(12, 12), counted(30, 30), `${source}: a short reel and a long one, both whole at 1x, count the same`);
    }
  }
  // Without both seconds, the speed rule.
  assert.equal(payroll(true, "ladder-watched", { speed: 2 }).counted, payroll(true, "ladder-watched", { speed: 2, reelBeats: 12 }).counted);
});

test("the payroll says a watched reel counted by its time", () => {
  const { lines } = payroll(true, "ladder-watched", { watchedSeconds: 10, reelSeconds: 20 });
  const line = lines.find((entry) => entry.id === "watched-time");
  assert.equal(line.share, Math.round(100 * SHARES["ladder-watched"] / 2) / 100);
  assert.equal(line.merit, 0);
});

test("each way files its own watched source with the reel's 1x seconds, and its pace for the run's commendation", () => {
  const seen = { watched: true, speed: 2, seconds: 9, planned: 18, beats: 14 };
  assert.deepEqual(ladderFiling(seen), { source: "ladder-watched", speed: 2, watchedSeconds: 9, reelSeconds: 18, reelBeats: 14 });
  assert.equal(ladderFiling(seen, "auto-continue").source, "auto-continue-watched");
  assert.deepEqual(ladderFiling({ ...seen, watched: false }, "auto-continue"), { source: "auto-continue", speed: 1 });
  assert.equal(watchPace(seen), 0.5);
  assert.equal(watchPace({ ...seen, seconds: 30 }), 1, "never above 1");
  assert.equal(timesheetReceipt(bout(true), "ladder-watched", { watchedSeconds: 9.04, reelSeconds: 18.06 }).timesheet.reelSeconds, 18.1);
  let clock = 1000;
  const watch = reelWatch(() => clock);
  watch.start();
  clock += 10_000;
  watch.played(8.5);
  watch.finish();
  assert.equal(watch.seconds(), 8.5, "the seconds the reel reports it played, not the wall clock");
});

test("the run's commendation counts its watched bouts by their pace, with the same factor as their reels", () => {
  const run = (watchedPace, timesheetSource = "ladder-auto") => economy.applyFieldTestRun(fresh(), { runId: `r-${watchedPace}-${timesheetSource}`, floorsCleared: 4, passed: false, foughtShare: 0, watchedShare: 1, watchedPace, timesheetSource, day: DAY }).payroll;
  const whole = run(1);
  const half = run(0.5);
  assert.equal(whole.merit, half.merit, "the same Merit paid");
  assert.equal(whole.counted, Math.round(whole.merit * SHARES["ladder-watched"]));
  assert.ok(half.counted < whole.counted);
  assert.equal(run(1, "auto-continue").counted, Math.round(whole.merit * SHARES["auto-continue-watched"]), "the chain's factor for a run on orders");
});

test("the seeded reels spread like real reels, timed as the reel times itself", () => {
  const spread = reelSpread();
  assert.equal(spread.n, ladderReelSeconds().length);
  assert.ok(spread.p10 < spread.median && spread.median < spread.p90 && spread.p90 > spread.p10 * 2, JSON.stringify(spread));
  assert.ok(reelPlannedSeconds([], [20, 20]) > 0, "a reel's face-off counts");
});

test("an hour of either way at 1x counts within 5% under an hour of the Ladder by hand; 2x and 4x count less", () => {
  // Auto's everyday rate is the base earn rules (past full pay), so it is measured on them alone, on the pinned day;
  // every Building Notice: tests/career/ladder-notice-pacing.test.mjs.
  const economy = loadEconomy({ packs: withoutHandsOn(withoutFullPay(economyPacks)) });
  const hand = sessionYield(economy, "ladder-hand").counted;
  for (const [way, label] of WAYS) {
    // The fast guard: a change to the payroll or the reels that moves the calibration fails here, in every PR's CI.
    const source = way === "ladder-watched" ? "ladder-watched" : "auto-continue-watched";
    assert.equal(SHARES[source], watchedReelShareFor(economy, way), `${label}: the data is the measure's calibration (every notice)`);
    const [one, two, four] = [1, 2, 4].map((speed) => sessionYield(economy, way, { speed }).counted);
    assert.ok(one <= hand && one >= hand * 0.95, `${label}: ${one} an hour at 1x against ${hand} by hand`);
    assert.ok(two < one && four < two, `${label}: 2x ${two} and 4x ${four} under 1x ${one}`);
  }
});
