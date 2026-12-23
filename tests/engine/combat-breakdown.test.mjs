// The combat breakdown adds up (rules ch 8, Final Combat Formula): every attack event's attackParts sum to its Attack
// Power and its blockParts to its Defense, whatever the Second Printing changed (Wet Floor's DEF, Laminate's Power,
// Piercing, a floor at 0), and damage is Attack − Defense − prevented + status bonus, less any Last Stand. The mat's
// fight log and preview show these parts as the explanation of a strike, so a part the engine leaves out is a wrong line.
import test from "node:test";
import assert from "node:assert/strict";
import { quickDuel } from "../fixtures/game.mjs";
import { data, seatGame } from "../helpers/seats.mjs";
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";

const sum = (parts = []) => parts.reduce((total, part) => total + part.value, 0);

function assertStrikesAddUp(game, label) {
  game.run({ maxSteps: 100000 });
  const strikes = game.events.filter((event) => event.type === "attack");
  assert.ok(strikes.length > 0, `${label} has strikes`);
  for (const strike of strikes) {
    const { attackParts, blockParts, prevented = 0, status, lastStand = 0 } = strike.breakdown;
    const where = `${label} round ${strike.round} ${strike.card}`;
    assert.equal(sum(attackParts), strike.attack, `${where}: Attack parts ${JSON.stringify(attackParts)}`);
    assert.equal(sum(blockParts), strike.block, `${where}: Defense parts ${JSON.stringify(blockParts)}`);
    assert.equal(strike.damage, Math.max(0, strike.attack - strike.block - prevented + (status?.bonus ?? 0)) - lastStand, `${where}: damage`);
  }
}

test("every Quick Duel strike's breakdown adds up to its totals", () => {
  for (let seed = 1; seed <= 12; seed += 1) assertStrikesAddUp(quickDuel({ seed }), `quick-duel seed ${seed}`);
});

test("every Tag Team strike's breakdown adds up to its totals", () => {
  for (let seed = 1; seed <= 10; seed += 1) assertStrikesAddUp(seatGame("tag-team", { seed }), `tag-team seed ${seed}`);
});

test("every Boss Blitz strike's breakdown adds up to its totals, solo and co-op", () => {
  for (let seed = 1; seed <= 6; seed += 1) assertStrikesAddUp(createSecondPrintingModeGame(data, { seed, mode: "dojo-drama", players: 1 + (seed % 2) }), `dojo-drama seed ${seed}`);
});
