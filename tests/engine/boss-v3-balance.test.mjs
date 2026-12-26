// Bosses V3 balance (docs/bosses-v3.md §8, stack review P6: docs/decisions/bosses-v3-p6.md), measured on the seeded
// engine and the shipped content by scripts/measure/boss-v3-bands.mjs. Slow tier (tests/slow-tests.json). The bands are
// for Balanced Auto (the agent the mat plays a Boss Blitz bout with), per fixed team and 96 seeds each, a fight's number being the median over the four teams; the
// memo-off control reads 96 seeds shared out over the teams, and the Student floor 480; the Regional Manager is played
// for every week of 2027 by every team, with the week's Equipment, as the review deals it. Seeds and teams are fixed,
// so every number is the same on every run. The gate is a ratchet, like npm run health: the bands are the targets, and
// tests/engine/boss-v3-balance.baseline.json records how far each check misses today. A change may only bring a check
// nearer its band; a check that holds must keep holding. A change that adds an event re-deals the bots' rolls, so the
// baseline also records each check's noise (its spread over runs with the rolls dealt anew), and a check that has any
// may drift by its allowance (three times its spread, 1 to 4.5 points), so a 5-point regression still fails. Student checks have the most; Balanced Auto's have a little
// (the baseline's `noise` lists each); a check with none is exact. Record lower misses with
// `node scripts/measure/boss-v3-sim.mjs --bands --record`, and only after the numbers improve.
import assert from "node:assert/strict";
import test from "node:test";
import { V3_ENCOUNTERS } from "../../engine/bosses/v3/content.mjs";
import { readFileSync } from "node:fs";
import { allowance, bandChecks, bandProblems, bandRegressions, CELL_SEEDS, clearRates, holdingAtRisk, measureBands, NOISE_CAP, seedFactor, TEAMS } from "../../scripts/measure/boss-v3-bands.mjs";

const report = await measureBands();
const baseline = JSON.parse(readFileSync(new URL("./boss-v3-balance.baseline.json", import.meta.url), "utf8"));
const cellNoise = JSON.parse(readFileSync(new URL("./boss-v3-balance.cell-noise.json", import.meta.url), "utf8")).sd;

test("no band check moves further from its band (each tier for Auto and the Student floor, memo gain and the memo-off floor, the ladders, the Cases and the Regional Manager)", (context) => {
  assert.deepEqual(bandRegressions(report, baseline), []);
  context.diagnostic(`still outside a band: ${bandProblems(report).length}\n${bandProblems(report).join("\n")}`);
});

/** The report with the rate behind `key` moved `points` (a Boss's Auto, Student or memo-off rate, a ladder's or a Case's). */
function moved(report, key, points) {
  const copy = structuredClone(report);
  const [, id, column] = key.match(/^(.*) (auto|student|memo off|random teams)$/) ?? [];
  const row = key.startsWith("case ") ? copy.cases.find((entry) => `case ${entry.id}` === key) : id === "ladder" ? copy.ladder : copy.roster.find((entry) => entry.id === id);
  const field = key.startsWith("case ") ? "auto" : { auto: "auto", student: "student", "memo off": "memoOff", "random teams": "randomTeams" }[column];
  if (!row || !field) return null;
  row[field] += points;
  return copy;
}
const rateChecks = () => bandChecks(report).filter((check) => check.miss !== 0 && moved(report, check.key, 0));
/** Every check behind a single rate, missing or holding. */
const everyRateCheck = () => bandChecks(report).filter((check) => moved(report, check.key, 0));
const missOf = (each, key) => bandChecks(each).find((check) => check.key === key).miss;
/** The report with a holding check's rate pushed down until it misses by `points` (every rate check has a floor). */
function missingBy(key, points) {
  for (let step = 1; step <= 100; step += 1) { const each = moved(report, key, -step); if (missOf(each, key) <= -points) return each; }
  return null;
}

// The ratchet must not get easier to pass: a real 5-point regression on any check, Student checks included, still fails.
// A check that misses is moved 5 points past its recorded miss; one that holds is pushed until it misses by 5.
test("5 points worse than its recorded miss fails every check that misses, noisy or not", () => {
  const checks = everyRateCheck();
  assert.ok(checks.length >= 20, `${checks.length} rate checks`);
  for (const check of checks) {
    const recorded = baseline.misses[check.key] ?? 0;
    const worse = check.miss !== 0 ? moved(report, check.key, recorded - check.miss + 5 * Math.sign(recorded || check.miss)) : missingBy(check.key, 5);
    assert.ok(worse, `${check.key}: can be pushed 5 points out`);
    assert.ok(bandRegressions(worse, baseline).some((line) => line.startsWith(check.text.split(":")[0])), `${check.key}: 5 points further out is a regression`);
  }
});

test("a check drifting within its recorded noise is not a regression; a check with none moving a point is", () => {
  const noisy = rateChecks().filter((check) => baseline.noise[check.key]);
  // Every noisy MISSING rate check the baseline records is exercised, Auto and Student alike (a noisy holding check may
  // wobble at most HOLD_CAP, 2.4, past its edge, so the 5-point test above already holds it).
  const recordedNoisy = Object.keys(baseline.noise).filter((key) => baseline.misses[key] !== undefined && moved(report, key, 0));
  assert.deepEqual(noisy.map((check) => check.key).sort(), recordedNoisy.sort(), "each recorded noisy rate check is exercised");
  assert.ok(noisy.some((check) => check.key.endsWith(" student")) && noisy.some((check) => check.key.endsWith(" auto")), "a Student and an Auto check among them");
  assert.ok(NOISE_CAP < 5, "the cap keeps a 5-point move a regression");
  for (const check of noisy) {
    const drift = Math.floor(allowance(baseline.noise[check.key]) + Math.abs(baseline.misses[check.key]) - Math.abs(check.miss));
    if (drift <= 0) continue;
    assert.deepEqual(bandRegressions(moved(report, check.key, drift * Math.sign(check.miss)), baseline), [], `${check.key}: ${drift} points of drift`);
  }
  for (const check of rateChecks().filter((each) => !baseline.noise[each.key])) {
    const lines = bandRegressions(moved(report, check.key, Math.sign(check.miss)), baseline);
    assert.ok(lines.some((line) => line.startsWith(check.text.split(":")[0])), `${check.key}: a point further out is a regression`);
  }
});

// P6-16, self-enforcing: a holding check flags only by landing past its band edge beyond its allowance, so one that
// sits close to its edge needs enough seeds that three spreads stay within its margin plus its allowance. Re-derived
// from today's measured values and the larger of two spreads: the stored six-run one (scaled to each cell's seeds) and
// the baseline's recorded nine-run one (already at those seeds). A spread from so few runs is itself rough, so the
// larger one judges. Content that moves a check toward its edge fails here until its CELL_SEEDS entry is raised.
const spreadOf = (key) => Math.max((cellNoise[key] ?? 0) / Math.sqrt(seedFactor(key)), baseline.noise[key] ?? 0);
test("no holding check is at risk of flagging on a re-deal: each one near its edge has CELL_SEEDS enough", () => {
  const atRisk = bandChecks(report)
    .filter((check) => check.miss === 0 && spreadOf(check.key) > 0)
    .map((check) => ({ check, noise: spreadOf(check.key) }))
    .filter(({ check, noise }) => holdingAtRisk(check, noise))
    .map(({ check, noise }) => `${check.key}: value ${check.value}, spread ${noise.toFixed(2)} at ${seedFactor(check.key).toFixed(2)}x seeds`);
  assert.deepEqual(atRisk, [], "raise these cells' CELL_SEEDS (scripts/measure/boss-v3-bands.mjs)");
  for (const key of Object.keys(CELL_SEEDS)) assert.ok(cellNoise[key] !== undefined || key === "ladder player teams", `${key}: a seeded cell has a stored spread`);
});

test("flat curves: 3 HP either way moves no encounter by more than 15 points (paired seeds, the first team)", async () => {
  const seeds = Array.from({ length: 32 }, (_, at) => at + 1);
  const fights = {};
  for (const encounter of V3_ENCOUNTERS) for (const delta of [-3, 0, 3]) fights[`${encounter.id} ${delta}`] = seeds.map((seed) => ({ encounters: [{ ...encounter, hp: encounter.hp + delta }], team: TEAMS[0], seed, judgement: "auto" }));
  const rates = await clearRates(fights);
  for (const encounter of V3_ENCOUNTERS) for (const delta of [-3, 3]) {
    const [base, moved] = [rates[`${encounter.id} 0`], rates[`${encounter.id} ${delta}`]];
    assert.ok(Math.abs(moved - base) <= 15, `${encounter.id} hp ${delta > 0 ? "+" : ""}${delta}: ${base}% -> ${moved}%`);
  }
});
