// Bosses V3 balance (docs/bosses-v3.md §8), measured on the seeded engine and the shipped content. Slow tier
// (tests/slow-tests.json). The judgement the bands are for is Certified Auto (the answerMemo habit on); the control is
// the same Auto with the habit off. Seeds are fixed, so every number here is the same on every run: a change to rules,
// content or Auto that moves a fight out of its band fails here. The bands carry ±8 points for 32-seed sampling.
import assert from "node:assert/strict";
import test from "node:test";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";
import { Rng } from "../../engine/rng.mjs";
import { policyFor } from "../../engine/bout/policy.mjs";
import { agendaEncounter, caseEncountersV3, drawLadderV3, V3_CASES, V3_ENCOUNTERS } from "../../engine/bosses/v3/content.mjs";

const data = await loadSecondPrintingGameData();
const SEEDS = 32;
const SAMPLING = 8;
const BANDS = { rival: [75, 90], "mini-boss": [60, 75], "final-boss": [40, 55], ladder: [25, 40], case: [25, 45] };
const AUTO = policyFor({ level: "certified" });
const MEMO_OFF = policyFor({ level: "certified", habits: { answerMemo: 0 } });

function play(encounters, policy, seed, extra = {}) {
  const game = createSecondPrintingModeGame(data, { seed, mode: "dojo-drama", bossRevision: 3, bossEncounters: encounters, ...extra });
  const result = game.run({ policy, maxSteps: 150000 });
  return { won: Boolean(result.boss.playersWon), damage: game.boss.maxHp - game.boss.hp };
}
/** Auto's clear rate (%) over seeds 1..SEEDS for the encounters a seed gives. */
const clearRate = (encountersFor, policy = AUTO, extra = {}) => Math.round((100 * Array.from({ length: SEEDS }, (_, at) => play(encountersFor(at + 1), policy, at + 1, extra).won).filter(Boolean).length) / SEEDS);
const inBand = (rate, [low, high]) => rate >= low - SAMPLING && rate <= high + SAMPLING;

const rates = new Map(V3_ENCOUNTERS.map((encounter) => [encounter.id, clearRate(() => [encounter])]));

test("every roster encounter is in its tier's band for Auto", () => {
  const out = V3_ENCOUNTERS.filter((encounter) => !inBand(rates.get(encounter.id), BANDS[encounter.stage])).map((encounter) => `${encounter.id} ${rates.get(encounter.id)}% (band ${BANDS[encounter.stage].join("-")})`);
  assert.deepEqual(out, []);
});

test("a random ladder and each Case are in band for Auto", () => {
  const ladder = clearRate((seed) => drawLadderV3(new Rng(seed)));
  assert.ok(inBand(ladder, BANDS.ladder), `random ladder ${ladder}%`);
  // A V3 Case is played with the player's own team (docs/decisions/bosses-v3-tuning.md), as here.
  for (const entry of V3_CASES) {
    const rate = clearRate(() => caseEncountersV3(entry.id));
    assert.ok(inBand(rate, BANDS.case), `case ${entry.id} ${rate}%`);
  }
});

test("counterplay matters: reading the memo is worth at least 10 points of clear rate, on average over the roster", () => {
  const gains = V3_ENCOUNTERS.map((encounter) => rates.get(encounter.id) - clearRate(() => [encounter], MEMO_OFF));
  const mean = gains.reduce((total, gain) => total + gain, 0) / gains.length;
  assert.ok(mean >= 10, `mean gain ${mean.toFixed(1)} (per encounter: ${gains.join(", ")})`);
});

test("flat curves: 3 HP either way moves no encounter by more than 15 points (paired seeds)", () => {
  for (const encounter of V3_ENCOUNTERS) for (const delta of [-3, 3]) {
    const moved = clearRate(() => [{ ...encounter, hp: encounter.hp + delta }]);
    assert.ok(Math.abs(moved - rates.get(encounter.id)) <= 15, `${encounter.id} hp ${delta > 0 ? "+" : ""}${delta}: ${rates.get(encounter.id)}% -> ${moved}%`);
  }
});

test("the Regional Manager is a damage race: Auto's median damage is 60-90, and some weeks reach 120", () => {
  const damage = Array.from({ length: 24 }, (_, at) => play([agendaEncounter(at + 1)], AUTO, at + 1).damage).sort((left, right) => left - right);
  const median = damage[12];
  assert.ok(median >= 60 && median <= 90, `median ${median}`);
  assert.ok(damage.some((value) => value >= 120), `max ${damage.at(-1)}`);
});
