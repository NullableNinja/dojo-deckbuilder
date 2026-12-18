// The engine factory deals only the Boss rules a setup can play (lead review of #278): every Boss field needs a mode
// with a Boss seat, V3-only fields need revision 3, a revision must be one the engine plays, and revision 1 is the
// original contract (engine/bosses/boss-seat.mjs BOSS_RULES_REVISION_V1), dealt exactly like an unstamped fight.
import assert from "node:assert/strict";
import test from "node:test";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";
import { SecondPrintingBossGame } from "../../engine/bosses/boss-game.mjs";
import { SecondPrintingBossV2Game } from "../../engine/bosses/boss-v2-game.mjs";
import { baselinePolicy } from "../../engine/bots/policies.mjs";

const data = await loadSecondPrintingGameData();
const deal = (config) => createSecondPrintingModeGame(data, { seed: 21, ...config });

test("every Boss field is refused on a mode with no Boss seat", () => {
  for (const field of [{ bossProfiles: ["x"] }, { stagePlan: ["rival"] }, { encounters: [null] }, { bossRevision: 3 }, { bossEncounters: [{}] }, { bossTier: "master" }]) {
    assert.throws(() => deal({ mode: "quick-duel", ...field }), /need a mode with a Boss seat; quick-duel has none/, JSON.stringify(field));
  }
  assert.throws(() => deal({ mode: "quick-duel", bossProfiles: ["x"], stagePlan: ["rival"] }), /bossProfiles, stagePlan/);
  assert.ok(deal({ mode: "quick-duel", bossProfiles: null }), "an absent field (null, as engine/replay.mjs passes) is not a Boss field");
});

test("V3-only fields are refused on a Boss fight that isn't revision 3", () => {
  assert.throws(() => deal({ mode: "dojo-drama", bossEncounters: [{}] }), /bossEncounters are Bosses V3 rules; this Boss fight is stamped revision 1/);
  assert.throws(() => deal({ mode: "dojo-drama", bossRevision: 2, bossTier: "master" }), /bossTier are Bosses V3 rules; this Boss fight is stamped revision 2/);
});

test("a revision the engine doesn't play is refused", () => {
  for (const revision of [4, null, "3", 0]) assert.throws(() => deal({ mode: "dojo-drama", bossRevision: revision }), /is not one this engine plays \(1, 2 or 3\)/, String(revision));
});

test("revision 1 is the original rules: the same game as an unstamped fight, run to the same end; revision 2 still dispatches", () => {
  const unstamped = deal({ mode: "dojo-drama" });
  const stampedOne = deal({ mode: "dojo-drama", bossRevision: 1 });
  assert.equal(stampedOne.constructor, SecondPrintingBossGame);
  assert.deepEqual(stampedOne.run({ policy: baselinePolicy, maxSteps: 60000 }), unstamped.run({ policy: baselinePolicy, maxSteps: 60000 }));
  assert.ok(deal({ mode: "dojo-drama", bossRevision: 2 }) instanceof SecondPrintingBossV2Game);
});
