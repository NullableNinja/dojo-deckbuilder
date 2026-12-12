// The engine's determinism and invariants, on the Second Printing engine. (Scenario overlays, engine/scenarios.mjs,
// went with the First Printing simulator, cut-over M12.)
import test from "node:test";
import assert from "node:assert/strict";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { SecondPrintingGame } from "../../engine/game.mjs";
import { baselinePolicy } from "../../engine/bots/policies.mjs";
import { replayGame, replayMatches } from "../../engine/replay.mjs";

test("headless result is replayable with identical telemetry and state", async () => {
  const data = await loadSecondPrintingGameData();
  const result = new SecondPrintingGame(data, { seed: 4411, strategies: ["balanced", "aggressive"] }).run({ policy: baselinePolicy });
  const replay = replayGame(data, result);
  assert.equal(replayMatches(result, replay), true);
  assert.ok(result.decisions.length > 0);
  assert.equal(result.invariantFailures.length, 0);
  assert.ok(result.telemetry.cardsDrawn > 0);
  assert.ok(result.telemetry.effectApplications > 0);
  assert.equal(result.telemetry.choicesPresented, result.telemetry.choicesResolved);
});

test("invariants reject negative HP and cross-zone duplicate cards", async () => {
  const data = await loadSecondPrintingGameData();
  const game = new SecondPrintingGame(data, { seed: 12 });
  game.players[0].hp = -1;
  assert.match(game.checkInvariants().join("\n"), /negative HP/);
  game.players[0].hp = game.players[0].maxHp;
  const card = game.players[0].hand[0];
  game.market.push(card);
  assert.match(game.checkInvariants().join("\n"), /duplicates/);
});
