// The Bosses V3 balance gate's ratchet (scripts/measure/boss-v3-bands.mjs): misses are signed, so a check may only
// move toward its band on the side it was recorded; crossing over (too hard becoming too easy) is a regression, and a
// check that holds must keep holding. A hand-built report, so this runs in the fast tier without the sim.
import assert from "node:assert/strict";
import test from "node:test";
import { bandBaseline, bandProblems, bandRegressions } from "../../scripts/measure/boss-v3-bands.mjs";

const report = (caseRate, rivalAuto = 88) => ({
  roster: [{ id: "a-rival", stage: "rival", auto: rivalAuto, byTeam: [rivalAuto], memoOff: 80, student: 75 }],
  ladder: { auto: 55, byTeam: [55], playerTeams: { p10: 25, median: 55, p90: 70, lowest: 20 }, student: 20 },
  cases: [{ id: "one", auto: caseRate }, { id: "two", auto: 35 }],
  raid: { median: 70, over120: 15, fullKill: 1 },
});

test("a miss shrinks only toward its band on its own side; crossing over or a new miss is a regression", () => {
  const baseline = bandBaseline(report(20));
  assert.deepEqual(baseline, { "memo gain": -5, "case one": -10, "case spread": 5 }, "one Boss can not show a memo gain on six");
  assert.deepEqual(bandRegressions(report(25), baseline), [], "nearer the band from below: progress");
  assert.deepEqual(bandRegressions(report(35), baseline), [], "inside the band");
  assert.match(bandRegressions(report(15), baseline).join(), /case one: Auto 15%.*misses by -15, recorded -10/, "further below");
  assert.match(bandRegressions(report(45), baseline).join(), /case one: Auto 45%.*misses by 5, recorded -10/, "overshoot is not progress");
  assert.match(bandRegressions(report(20, 95), baseline).join(), /a-rival: Auto 95%/, "a check that held must keep holding");
  assert.deepEqual(bandProblems(report(35)).map((line) => line.split(":")[0]), ["reading the memo gains 5+ points on 1 of 1 Bosses (need 6)"], "inside the bands, the one-Boss memo gain aside");
});
