// A Ladder reel watched to its end (the free ladder-watched source) counts toward the level by the speed it was watched
// at, like watched Auto on the mat (earnRules.clearance.watchedBySpeed): at 2x it counts half, so per minute it never
// out-levels a bout played by hand (lead review of PR #106, B1). That is Auto's everyday rate: on full pay
// (earnRules.fullPay) a watched reel counts in full, so these run on a career whose full pay is used up.
import assert from "node:assert/strict";
import test from "node:test";
import { loadEconomy } from "../../scripts/lib/economy-inputs.mjs";
import { spendFullPay } from "../helpers/full-pay.mjs";
import { ditheredCredit } from "../helpers/dithered-credit.mjs";

const economy = loadEconomy();
const fresh = () => spendFullPay(economy.newCareer({ profileId: "reel", createdAt: "2027-01-01T00:00:00Z", rngSeed: 5 }), "2027-01-02");
let serial = 0;
const bout = (extra) => ({ matchId: `reel-${(serial += 1)}`, mode: "quick-duel", result: "win", rounds: 4, difficulty: "certified", promotions: 0, opponents: 1, event: "field-test", day: "2027-01-02", ...extra });
const reel = (speed) => {
  const receipt = bout({ table: "auto-battle", played: {}, timesheet: { source: "ladder-watched", ...(speed > 1 ? { speed } : {}) } });
  return { ...economy.applyMatchResult(fresh(), receipt).payroll, matchId: receipt.matchId };
};
// Minutes a bout takes (docs/design/auto-pacing-case-study.md, measured): a Ladder bout by hand 6.7, its reel at 1x 0.95.
const HAND_MINUTES = 6.7, REEL_MINUTES = 0.95;

test("a watched reel at 2x and 4x counts by watchedBySpeed; the Merit paid is the same", () => {
  const rules = economy.packs.earnRules.clearance;
  const [one, two, four] = [1, 2, 4].map(reel);
  assert.equal(two.merit, one.merit);
  assert.equal(four.merit, one.merit);
  // Exactly the dithered credit of its fixed id (engine/economy/watched-source.mjs ditheredMerit).
  const byId = (payroll, speed) => ditheredCredit(payroll, rules.weights["ladder-watched"] * (rules.watchedBySpeed[speed] / rules.watchedBySpeed["1"]), payroll.matchId);
  assert.equal(two.counted, byId(two, "2"), "2x");
  assert.equal(four.counted, byId(four, "4"), "4x");
  assert.ok(!two.lines.some((line) => line.id === "timesheet"), "still never charged");
});

test("per minute, a watched reel at any speed counts no more toward the level than the same bout played by hand", () => {
  const hand = economy.applyMatchResult(fresh(), bout({ table: "vs-bots" })).payroll;
  for (const speed of [1, 2, 4]) {
    const perMinute = reel(speed).counted / (REEL_MINUTES / speed);
    assert.ok(perMinute <= hand.counted / HAND_MINUTES, `${speed}x: ${perMinute.toFixed(1)} vs hand ${(hand.counted / HAND_MINUTES).toFixed(1)} a minute`);
  }
});

test("only a free (watched) source is scaled by speed: an unwatched auto-battle ignores a speed on its receipt", () => {
  const plain = economy.applyMatchResult(fresh(), bout({ table: "auto-battle", played: {}, timesheet: { source: "ladder-auto" } })).payroll;
  const claimed = economy.applyMatchResult(fresh(), bout({ table: "auto-battle", played: {}, timesheet: { source: "ladder-auto", speed: 4 } })).payroll;
  assert.equal(claimed.counted, plain.counted);
});

test("the run commendation pays its watched reels like a watched reel: not charged, counted by the reels' factor (minor c)", () => {
  const run = (extra) => economy.applyFieldTestRun(fresh(), { runId: `run-${(serial += 1)}`, floorsCleared: 7, passed: true, foughtShare: 0, day: "2027-01-02", ...extra }).payroll;
  const unwatched = run({}), watched = run({ watchedShare: 1 }), half = run({ watchedShare: 0.5 });
  assert.equal(watched.merit, unwatched.merit, "the same pay");
  assert.ok(!watched.lines.some((line) => line.id === "timesheet"), "every reel watched: nothing charged");
  // Each of its lines at a whole 1x reel's weight. A commendation is a run's lump sum, not a reel's receipt: it keeps
  // plain rounding (only a reel's own lines are dithered, watched-source.mjs).
  const reelWeight = economy.packs.earnRules.clearance.weights["ladder-watched"] * Math.min(1, economy.packs.earnRules.clearance.watchedReelShare["ladder-watched"]);
  const asReel = watched.lines.reduce((sum, line) => sum + Math.min(line.merit, Math.round(line.merit * reelWeight)), 0);
  assert.equal(watched.counted, asReel, "and it counts as a whole 1x reel does (lead, Dec 22: by time)");
  const charged = (payroll) => payroll.lines.find((line) => line.id === "timesheet")?.charged ?? 0;
  assert.ok(charged(half) > 0 && charged(half) < charged(unwatched), `half watched charges about half: ${charged(half)} of ${charged(unwatched)}`);
  assert.ok(half.counted > unwatched.counted && half.counted < watched.counted);
  assert.equal(run({ foughtShare: 0.6, watchedShare: 0.9 }).merit, run({ foughtShare: 0.6, watchedShare: 0.4 }).merit, "the watched share never passes the Auto share");
});
