// "Your ladder" and Boss rules revision 2 (app/play/boss-rules-flag.ts): one data flag in content/bosses/roster.json,
// default off. Off, a new Boss Blitz setup carries no stamp (the original game); on, it is stamped revision 2 and the
// random ladder draws every stage from the V2 roster.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { yourLadderBossRules } from "../../app/play/boss-rules-flag.ts";
import { matSetup } from "../../app/mat/mat-session.ts";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";
import { SecondPrintingBossGame } from "../../engine/bosses/boss-game.mjs";
import { baselinePolicy } from "../../engine/bots/policies.mjs";

const roster = JSON.parse(readFileSync(new URL("../../content/bosses/roster.json", import.meta.url), "utf8"));
const defaults = { rulesVersion: "test", table: { tempo: true }, difficulty: "certified" };

test("the shipped flag decides a new Your ladder setup: on, it is stamped revision 2; off, it is the original Boss Blitz", () => {
  assert.equal(typeof roster.yourLadderV2, "boolean");
  const setup = matSetup({ mode: "dojo-drama", fighterId: "a", opponentId: "a", team: ["a", "b", "c"], seed: 3, ...yourLadderBossRules() }, defaults);
  assert.equal(setup.bossRevision, roster.yourLadderV2 ? 2 : undefined);
  assert.deepEqual(yourLadderBossRules(false), {}, "off: no stamp");
  const original = matSetup({ mode: "dojo-drama", fighterId: "a", opponentId: "a", team: ["a", "b", "c"], seed: 3, ...yourLadderBossRules(false) }, defaults);
  assert.equal("bossRevision" in original, false);
});

test("flipped on, the setup is stamped revision 2", () => {
  assert.deepEqual(yourLadderBossRules(true), { bossRevision: 2 });
  assert.deepEqual(yourLadderBossRules("yes"), {}, "only a real true turns it on");
  const setup = matSetup({ mode: "dojo-drama", fighterId: "a", opponentId: "a", team: ["a", "b", "c"], seed: 3, ...yourLadderBossRules(true) }, defaults);
  assert.equal(setup.bossRevision, 2);
});

test("a random revision 2 ladder (no Profiles named) deals and plays on every seed", async () => {
  const data = await loadSecondPrintingGameData();
  const drawn = new Set();
  for (let seed = 1; seed <= 12; seed += 1) {
    const game = createSecondPrintingModeGame(data, { seed, mode: "dojo-drama", bossRevision: 2 });
    assert.ok(!(game.constructor === SecondPrintingBossGame), "the V2 game");
    game.bossProfiles.forEach((card, index) => drawn.add(`${card.catalogId}@${game.stages[index].id}`));
    if (seed <= 3) assert.notEqual(game.run({ policy: baselinePolicy, maxSteps: 80000 }).winner, undefined);
  }
  assert.ok(drawn.size >= 6, `the draw varies (${[...drawn].join(", ")})`);
});
