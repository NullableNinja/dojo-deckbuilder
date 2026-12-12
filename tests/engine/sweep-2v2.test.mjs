// 200 seeded 2v2 Tag Team matches (Dojo War: teammates opposite) on the Second Printing engine finish clean: no crash,
// no invariant failure, no stall, and a winning team every time (cut-over plan M9).
import test from "node:test";
import assert from "node:assert/strict";
import { seatGame } from "../helpers/seats.mjs";

test("200 seeded 2v2 Tag Team matches finish clean with a winning team", () => {
  const reasons = {};
  for (let seed = 1; seed <= 200; seed += 1) {
    const game = seatGame("tag-team", { seed, players: 4, teams: [[0, 2], [1, 3]] });
    const result = game.run({ maxSteps: 400000 });
    assert.deepEqual(result.invariantFailures, [], `seed ${seed}`);
    assert.ok([0, 1].includes(result.winningTeam), `seed ${seed}: a team wins`);
    assert.equal(game.players[result.winner].team, result.winningTeam);
    reasons[result.reason] = (reasons[result.reason] ?? 0) + 1;
  }
  assert.ok(reasons["last-fighter-standing"] > 100, JSON.stringify(reasons));
});
