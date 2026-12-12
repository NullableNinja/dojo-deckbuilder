// 200 seeded Six-Fighter Brawls (Free-for-All, six seats) on the Second Printing engine finish clean: no crash, no
// invariant failure, no stall, one winner every time (cut-over plan M9).
import test from "node:test";
import assert from "node:assert/strict";
import { seatGame } from "../helpers/seats.mjs";

test("200 seeded Six-Fighter Brawls finish clean with one winner", () => {
  const reasons = {};
  for (let seed = 1; seed <= 200; seed += 1) {
    const game = seatGame("standard-clash", { seed, players: 6 });
    const result = game.run({ maxSteps: 400000 });
    assert.deepEqual(result.invariantFailures, [], `seed ${seed}`);
    assert.ok(result.winner >= 0 && result.winner < 6, `seed ${seed}`);
    if (result.reason === "last-fighter-standing") assert.equal(game.players.filter((player) => !player.eliminated).length, 1, `seed ${seed}`);
    reasons[result.reason] = (reasons[result.reason] ?? 0) + 1;
  }
  assert.ok(reasons["last-fighter-standing"] > 100, JSON.stringify(reasons));
});
