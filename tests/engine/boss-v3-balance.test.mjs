// Bosses V3 balance (docs/bosses-v3.md §8, stack review P6: docs/decisions/bosses-v3-p6.md), measured on the seeded
// engine and the shipped content by scripts/measure/boss-v3-bands.mjs. Slow tier (tests/slow-tests.json). The bands are
// for Certified Auto, per fixed team and 96 seeds each, a fight's number being the median over the four teams; the
// Student floor and the memo-off control read 96 seeds shared out over the teams; the Regional Manager is played for
// every week of 2027 by every team, with the week's Equipment, as the review deals it. Seeds and teams are fixed, so
// every number is the same on every run: a change to rules, content or Auto that moves a fight out of its band fails.
import assert from "node:assert/strict";
import test from "node:test";
import { V3_ENCOUNTERS } from "../../engine/bosses/v3/content.mjs";
import { bandProblems, clearRates, measureBands, TEAMS } from "../../scripts/measure/boss-v3-bands.mjs";

const report = await measureBands();

test("every band holds: each tier for Auto and the Student floor, memo gain and the memo-off floor, the ladders, the Cases and the Regional Manager", () => {
  assert.deepEqual(bandProblems(report), []);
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
