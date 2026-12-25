// The Bosses V3 balance gate's ratchet (scripts/measure/boss-v3-bands.mjs): misses are signed, so a check may only
// move toward its band on the side it was recorded; crossing over (too hard becoming too easy) is a regression, and a
// check that holds must keep holding. A check whose miss spreads over the re-dealt runs is noisy and may drift by its
// allowance: three times its spread, at least 1 point, at most 4.5, so never 5. A hand-built report, so this runs in the fast tier without the sim.
import assert from "node:assert/strict";
import test from "node:test";
import { allowance, bandBaseline, bandProblems, bandRegressions, HOLD_CAP, holdingAtRisk, NOISE_CAP, NOISE_MIN, seedFactor } from "../../scripts/measure/boss-v3-bands.mjs";

const report = (caseRate, rivalAuto = 88) => ({
  roster: [{ id: "a-rival", stage: "rival", auto: rivalAuto, byTeam: [rivalAuto], memoOff: 80, student: 75 }],
  ladder: { auto: 55, byTeam: [55], playerTeams: { p10: 25, median: 55, p90: 70, lowest: 20 }, student: 20 },
  cases: [{ id: "one", auto: caseRate }, { id: "two", auto: 35 }],
  raid: { median: 70, over120: 15, fullKill: 1 },
});

test("a miss shrinks only toward its band on its own side; crossing over or a new miss is a regression", () => {
  const baseline = bandBaseline(report(20));
  assert.deepEqual(baseline, { misses: { "memo gain": -5, "case one": -10, "case spread": 5 }, noise: {} }, "one Boss can not show a memo gain on six; one run records no noise");
  assert.deepEqual(bandRegressions(report(25), baseline), [], "nearer the band from below: progress");
  assert.deepEqual(bandRegressions(report(35), baseline), [], "inside the band");
  assert.match(bandRegressions(report(15), baseline).join(), /case one: Auto 15%.*misses by -15, recorded -10/, "further below");
  assert.match(bandRegressions(report(45), baseline).join(), /case one: Auto 45%.*misses by 5, recorded -10/, "overshoot is not progress");
  assert.match(bandRegressions(report(20, 95), baseline).join(), /a-rival: Auto 95%/, "a check that held must keep holding");
  assert.deepEqual(bandProblems(report(35)).map((line) => line.split(":")[0]), ["reading the memo gains 5+ points on 1 of 1 Bosses (need 6)"], "inside the bands, the one-Boss memo gain aside");
});

test("a check whose miss spreads over re-dealt runs records its mean and noise, and may drift 4.5 points but not 5", () => {
  const baseline = bandBaseline(report(20), [report(22), report(18), report(20)]);
  assert.equal(baseline.misses["case one"], -10, "the mean miss over every run");
  assert.ok(baseline.noise["case one"] > 0, "its spread marks it noisy");
  assert.equal(baseline.noise["case two"], undefined, "a check that never moves records no noise");
  assert.deepEqual(bandRegressions(report(16), baseline).filter((line) => line.startsWith("case one")), [], "4 points worse: within its noise");
  assert.match(bandRegressions(report(15), baseline).join(), /case one: Auto 15%.*misses by -15, recorded -10 \(allowed 4\.5\)/, "5 points worse: a regression");
  const exact = bandBaseline(report(20));
  assert.match(bandRegressions(report(19), exact).join(), /case one: Auto 19%/, "with no recorded noise, one point is a regression");
});

test("a holding check records the spread of its value; with none it stays exact", () => {
  // 35, 26, 36, 31: holds in the plain run (35), so it records no miss, but its value spreads (SD 4.5 → allowance 2.4).
  const wobbly = bandBaseline(report(35), [report(26), report(36), report(31)]);
  assert.equal(wobbly.misses["case one"], undefined, "recorded as holding");
  assert.ok(wobbly.noise["case one"] > 0, "its value's spread is recorded, holding or not (P6-16)");
  assert.deepEqual(bandRegressions(report(28), wobbly).filter((line) => line.startsWith("case one")), [], "2 past the band edge: within its capped 2.4");
  assert.match(bandRegressions(report(27), wobbly).join(), /case one: Auto 27%.*misses by -3, recorded 0 \(allowed 2\.4\)/, "3 past: a regression");
  const steady = bandBaseline(report(35), [report(35), report(35)]);
  assert.equal(steady.noise["case one"], undefined, "a value that never moves records no noise");
  assert.match(bandRegressions(report(29), steady).join(), /case one: Auto 29%.*misses by -1, recorded 0/, "so any miss is a regression");
  assert.deepEqual(bandRegressions(report(35), steady), [], "holding is clear");
});

test("a noisy check's allowance is at most three times its recorded spread (at least 1 point), never past the cap", () => {
  assert.ok(NOISE_CAP < 5, "the cap keeps a 5-point move a regression");
  assert.equal(allowance(0), 0, "no spread: exact");
  for (const noise of [0.1, 0.2, 0.5, 0.6, 1, 1.4, 1.6, 2.3, 4, 10]) {
    const allowed = allowance(noise);
    assert.ok(allowed <= Math.max(1, 3 * noise) + 1e-9, `spread ${noise}: ${allowed} is at most three times it (min 1)`);
    assert.ok(allowed <= NOISE_CAP, `spread ${noise}: ${allowed} stays under the cap`);
    assert.ok(allowed >= Math.min(1, NOISE_CAP), `spread ${noise}: at least a point`);
  }
  assert.deepEqual([0.5, 0.6, 1, 1.4].map((noise) => allowance(noise)), [1.5, 1.8, 3, 4.2], "a barely noisy check gets a small allowance");
  const baseline = { misses: { "case one": -10 }, noise: { "case one": 0.5 } };
  const report = (auto) => ({ roster: [], ladder: { auto: 40, byTeam: [55], playerTeams: { p10: 25, median: 55, p90: 70, lowest: 20 }, student: 20 }, cases: [{ id: "one", auto }], raid: { median: 70, over120: 15, fullKill: 3 } });
  assert.match(bandRegressions(report(18), baseline).join(), /case one: Auto 18%/, "spread 0.5 allows 1.5, so 2 points worse is a regression");
});

test("a holding check's allowance is exactly three times its spread, no minimum, never past 2.4", () => {
  assert.equal(allowance(0, true), 0, "a holding check with no spread is exact");
  for (const noise of [0.1, 0.2, 0.3, 0.5, 0.8, 1, 2.3, 4]) {
    const allowed = allowance(noise, true);
    assert.ok(allowed <= Math.ceil(3 * noise * 10 - 1e-9) / 10 + 1e-9, `spread ${noise}: ${allowed} is at most three times it`);
    assert.ok(allowed <= HOLD_CAP, `spread ${noise}: ${allowed} never past ${HOLD_CAP}`);
  }
  assert.deepEqual([0.1, 0.2, 0.5, 0.8, 1].map((noise) => allowance(noise, true)), [0.3, 0.6, 1.5, 2.4, 2.4], "no 1-point minimum, capped at 2.4");
  assert.equal(HOLD_CAP, 2.4);
  assert.ok(NOISE_MIN <= HOLD_CAP, "a missing check's minimum is at most the holding cap");
});

test("a holding check is at risk when three spreads reach past its edge beyond its allowance; more seeds shrink the spread", () => {
  const near = { value: 38, edges: [30, 40] };
  assert.equal(holdingAtRisk(near, 3.49), true, "2 inside the edge with spread 3.49: 10.5 > 2 + 2.4");
  assert.equal(holdingAtRisk(near, 3.49 / Math.sqrt(8.5)), false, "the same cell dealt 8.5 times the seeds");
  assert.equal(holdingAtRisk({ value: 35, edges: [30, 40] }, 2), false, "5 inside, spread 2: 6 <= 5 + 2.4");
  assert.equal(holdingAtRisk({ value: 85, edges: [85, 92] }, 1), true, "on the edge, spread 1: 3 > 0 + 2.4");
  assert.equal(holdingAtRisk({ value: 71, edges: [70, Infinity] }, 0), false, "no spread: exact, never at risk");
  assert.ok(seedFactor("case seating-chart") > 1, "a seeded cell is dealt more");
  assert.equal(seedFactor("case spread"), Math.min(seedFactor("case seating-chart"), seedFactor("case traffic-court"), seedFactor("case the-cabinet"), seedFactor("case refund-denial")), "the spread reads its least-dealt Case");
  assert.equal(seedFactor("raid 120+"), 1, "a raid check has no seedable cell");
});
