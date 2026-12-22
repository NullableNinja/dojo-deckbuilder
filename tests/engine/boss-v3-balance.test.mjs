// Bosses V3 balance (docs/bosses-v3.md §8, stack review P6: docs/decisions/bosses-v3-p6.md), measured on the seeded
// engine and the shipped content by scripts/measure/boss-v3-bands.mjs. Slow tier (tests/slow-tests.json). The bands are
// for Balanced Auto (the agent the mat plays a Boss Blitz bout with), per fixed team and 96 seeds each, a fight's number being the median over the four teams; the
// Student floor and the memo-off control read 96 seeds shared out over the teams; the Regional Manager is played for
// every week of 2027 by every team, with the week's Equipment, as the review deals it. Seeds and teams are fixed, so
// every number is the same on every run. The gate is a ratchet, like npm run health: the bands are the targets, and
// tests/engine/boss-v3-balance.baseline.json records how far each check misses today. A change may only bring a
// check nearer its band; a check that holds must keep holding. Record lower misses with
// `node scripts/measure/boss-v3-sim.mjs --bands --record`, and only after the numbers improve.
import assert from "node:assert/strict";
import test from "node:test";
import { V3_ENCOUNTERS } from "../../engine/bosses/v3/content.mjs";
import { readFileSync } from "node:fs";
import { bandProblems, bandRegressions, clearRates, measureBands, TEAMS } from "../../scripts/measure/boss-v3-bands.mjs";

const report = await measureBands();
const baseline = JSON.parse(readFileSync(new URL("./boss-v3-balance.baseline.json", import.meta.url), "utf8")).misses;

test("no band check moves further from its band (each tier for Auto and the Student floor, memo gain and the memo-off floor, the ladders, the Cases and the Regional Manager)", (context) => {
  assert.deepEqual(bandRegressions(report, baseline), []);
  context.diagnostic(`still outside a band: ${bandProblems(report).length}\n${bandProblems(report).join("\n")}`);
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
