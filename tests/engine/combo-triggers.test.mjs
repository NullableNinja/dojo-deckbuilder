// The Red Belt exam is "Trigger one learned Combo" (owner report: "combos aren't triggering, so I can never reach Black
// Belt"): a Combo triggered before the Red Belt files the exam as soon as the player is promoted. On the Second Printing
// engine; its own Combo triggers are covered by tests/second-printing-combos*.test.mjs. (The First Printing Combo cases
// went with the printing, cut-over M12.)
import test from "node:test";
import assert from "node:assert/strict";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";

const data = await loadSecondPrintingGameData();

test("a Combo triggered before Blue Belt completes the Red Belt exam as soon as you are promoted", () => {
  const game = createSecondPrintingModeGame(data, { seed: 5, mode: "quick-duel" });
  const me = game.players[0];
  me.comboTriggeredThisGame = true;
  const red = game.definition.progression.belts.findIndex((belt) => belt.exam?.kind === "combo");
  me.beltIndex = red - 2; me.xp = 999;
  me.completedTasks = Array.from({ length: red }, (_, index) => index);
  game.phase = "Ascend"; game.activePlayer = 0;
  assert.ok(game.promote(me), "promoted to the Belt before Red");
  assert.ok(me.completedTasks.includes(red), "the Red Belt exam is filed at once");
});
