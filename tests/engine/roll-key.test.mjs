// A policy's optional rollKey (engine/bout/policy.mjs, engine/bots/difficulty-reading.mjs rollFor): the Bosses V3
// recorder deals a judgement's rolls anew with it to measure each band check's noise. Off, a policy is the very one it
// always was and plays every fight move for move as before (the equivalence digests in tests/equivalence pin that for
// the whole game); on, the same seed plays out differently, so the noise runs measure something.
import assert from "node:assert/strict";
import test from "node:test";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";
import { policyFor } from "../../engine/bout/policy.mjs";
import { V3_ENCOUNTERS } from "../../engine/bosses/v3/content.mjs";
import { TEAMS } from "../../scripts/measure/boss-v3-bands.mjs";

const data = await loadSecondPrintingGameData();
/** A Boss Blitz fight on `policy`, as the band worker plays it: its whole event log. */
function fight(policy, seed) {
  const game = createSecondPrintingModeGame(data, { seed, mode: "dojo-drama", bossRevision: 3, bossEncounters: [V3_ENCOUNTERS[0]], rosters: [TEAMS[0]] });
  game.run({ policy, maxSteps: 150000 });
  return JSON.stringify(game.events);
}
const SEEDS = [1, 2, 3, 4, 5, 6];

test("no roll key is the policy it always was: the same cached object, and an empty key is no key", () => {
  assert.equal(policyFor({ level: "student", rollKey: undefined }), policyFor({ level: "student" }));
  assert.equal(policyFor({ level: "student", rollKey: "" }), policyFor({ level: "student" }));
  assert.notEqual(policyFor({ level: "student", rollKey: "noise-1" }), policyFor({ level: "student" }));
  assert.throws(() => policyFor({ level: "student", rollKey: 7 }), /Not a policy spec/);
});

test("without a key a Student fight plays as before; with one the same seeds play out differently", () => {
  const plain = SEEDS.map((seed) => fight(policyFor({ level: "student" }), seed));
  assert.deepEqual(SEEDS.map((seed) => fight(policyFor({ level: "student", habits: {} }), seed)), plain, "a coached policy with no habits and no key rolls the same");
  const keyed = SEEDS.map((seed) => fight(policyFor({ level: "student", rollKey: "noise-1" }), seed));
  assert.ok(keyed.some((log, at) => log !== plain[at]), "a roll key deals the rolls anew");
  assert.deepEqual(SEEDS.map((seed) => fight(policyFor({ level: "student", rollKey: "noise-1" }), seed)), keyed, "and deterministically");
});
