// The bots' look-ahead (engine/bots/difficulty-lookahead.mjs) fails loudly when no judge is registered: before the
// split it could not be unwired, so a missing registration must not quietly turn Master into a bot without look-ahead.
import test from "node:test";
import assert from "node:assert/strict";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";
import { bestBySimulation, LookAheadNotWired, setSimulationJudge } from "../../engine/bots/difficulty-lookahead.mjs";

const data = await loadSecondPrintingGameData();
const newGame = () => createSecondPrintingModeGame(data, { seed: 3, mode: "quick-duel" });

test("with its judge registered at load, Master plays a seeded game to the end", () => {
  const game = newGame();
  game.run({ policy: difficultyPolicy("master"), maxSteps: 20000 });
  assert.notEqual(game.winner, null);
});

// Last in this file: it unregisters the judge, and only difficulty.mjs (already loaded) can register it again.
test("without a judge, the look-ahead throws, and Master's guard passes the error on instead of hiding it", () => {
  setSimulationJudge(null);
  assert.throws(() => bestBySimulation(newGame(), 0, [], () => true, {}), LookAheadNotWired);
  assert.throws(() => newGame().run({ policy: difficultyPolicy("master"), maxSteps: 20000 }), LookAheadNotWired);
});
