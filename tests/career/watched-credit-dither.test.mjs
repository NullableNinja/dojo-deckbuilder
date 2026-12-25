// A watched Ladder reel's level credit is dithered, not rounded (lead, Dec 24; engine/economy/watched-source.mjs
// ditheredMerit): whole Merit, up with the chance of its fraction, drawn from the receipt's id by the seeded textRng,
// so whole-Merit rounding no longer moves a watched chain's credit by more than OPA-3's band
// (docs/decisions/economy-owner-path-audit.md). Every other line keeps plain rounding: the equivalence digests hold.
import assert from "node:assert/strict";
import test from "node:test";
import { economy } from "../../app/career/career.ts";
import { ditheredMerit } from "../../engine/economy/watched-source.mjs";
import { loadEconomy } from "../../scripts/lib/economy-inputs.mjs";
import { withoutFullPay, withoutHandsOn } from "../helpers/full-pay.mjs";

/** A spread of fractional credits, like a chain's bouts (about 8.4 of 15 Merit, wins and losses). */
const exactAt = (index) => 8 + ((index * 37) % 100) / 100;
const run = (count, prefix) => {
  let exact = 0;
  let dithered = 0;
  for (let index = 0; index < count; index += 1) { exact += exactAt(index); dithered += ditheredMerit(exactAt(index), `${prefix}-${index}`, 0); }
  return { exact, dithered, error: dithered - exact };
};

test("(i) over 10,000 bouts the dithered total is within 0.1% of the exact total", () => {
  const { exact, error } = run(10_000, "long");
  assert.ok(Math.abs(error) <= 0.001 * exact, `${error.toFixed(1)} Merit off ${exact.toFixed(0)}`);
});

test("(ii) every 75-bout session stays within 2 x sqrt(75) Merit of exact", () => {
  for (let session = 0; session < 200; session += 1) {
    const { error } = run(75, `session-${session}`);
    assert.ok(Math.abs(error) <= 2 * Math.sqrt(75), `session ${session}: ${error.toFixed(1)} Merit off`);
  }
});

test("(iv) no bias: the mean error over 200 seeded 75-bout sessions is within half a Merit", () => {
  const errors = Array.from({ length: 200 }, (_, session) => run(75, `bias-${session}`).error);
  const mean = errors.reduce((sum, error) => sum + error, 0) / errors.length;
  assert.ok(Math.abs(mean) <= 0.5, `mean error ${mean.toFixed(2)}`);
});

test("whole credit is never dithered, and every credit lands on a neighbouring whole number", () => {
  for (const whole of [0, 1, 8, 15]) assert.equal(ditheredMerit(whole, "any", 0), whole);
  for (let index = 0; index < 500; index += 1) {
    const value = exactAt(index);
    assert.ok([Math.floor(value), Math.ceil(value)].includes(ditheredMerit(value, `n-${index}`, 0)));
  }
});

// ---------- Through the payroll ----------

const watchedReel = (matchId) => ({ matchId, mode: "quick-duel", table: "auto-battle", result: "win", rounds: 4, difficulty: "certified", promotions: 2, opponents: 1, event: "field-test", day: "2027-01-01", at: null, played: {}, timesheet: { source: "auto-continue-watched", watchedSeconds: 18.6, reelSeconds: 18.6 } });
const handBout = (matchId) => ({ matchId, mode: "quick-duel", table: "vs-bots", result: "win", rounds: 4, difficulty: "certified", promotions: 2, opponents: 1, event: "field-test", day: "2027-01-01", at: null });
// Auto's everyday rate (past the day's full pay, where a watched reel counts by its time): the base earn rules.
const base = loadEconomy({ packs: withoutHandsOn(withoutFullPay(economy.packs)) });
const career = (rules = base) => rules.newCareer({ profileId: "dither", createdAt: "2027-01-01T00:00:00Z", rngSeed: 7 });

test("(iii) the same receipt always counts the same, and filing it again is refused", () => {
  const first = base.applyMatchResult(career(), watchedReel("reel-42"));
  const again = base.applyMatchResult(career(), watchedReel("reel-42"));
  assert.equal(first.payroll.counted, again.payroll.counted, "the same id, the same credit");
  assert.deepEqual(first.payroll.lines.map((line) => line.counted), again.payroll.lines.map((line) => line.counted));
  const refiled = base.applyMatchResult(first.state, watchedReel("reel-42"));
  assert.equal(refiled.payroll.reason, "already-paid");
});

test("a bout by hand keeps plain rounding: its credit never depends on its id", () => {
  const counted = new Set(Array.from({ length: 40 }, (_, index) => base.applyMatchResult(career(), handBout(`hand-${index}`)).payroll.counted));
  assert.equal(counted.size, 1, `hand credit by id: ${[...counted].join(", ")}`);
});

test("a watched reel's credit is dithered through the payroll: by its id, between two neighbouring whole numbers", () => {
  const counted = Array.from({ length: 60 }, (_, index) => base.applyMatchResult(career(), watchedReel(`reel-${index}`)).payroll.counted);
  const values = [...new Set(counted)].sort((a, b) => a - b);
  assert.equal(values.length, 2, `watched credit by id: ${values.join(", ")}`);
  assert.equal(values[1] - values[0], 1);
});
