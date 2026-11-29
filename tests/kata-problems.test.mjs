// Kata Problems: every puzzle starts on your Yell, has at least one winning line, its HP is exactly the most
// damage the position can deal (so only the best lines win), and a careless line loses.
import test from "node:test";
import assert from "node:assert/strict";
import { KATA_PROBLEMS, problemStatus, solveProblem, startProblem } from "../app/kata-problems.ts";
import { EngineSession } from "../app/engine-session.ts";

for (const problem of KATA_PROBLEMS) {
  test(`${problem.number}. ${problem.title} is a real puzzle`, () => {
    const start = startProblem(problem);
    assert.equal(start.game.activePlayer, 0, "you move first");
    assert.equal(start.game.phase, "Yell");
    assert.equal(problemStatus(start), "solving");
    assert.equal(start.game.players[1].hp, problem.position.seats[1].hp);
    const solution = solveProblem(problem);
    assert.ok(solution.wins > 0, "has a solution");
    assert.ok(solution.wins < solution.lines, "not every line wins");
    assert.equal(solveProblem(problem, { measure: true }).best, problem.position.seats[1].hp, "HP is the best damage available");
  });
}

test("passing straight to Ascend fails the puzzle, and a position replays from its setup", () => {
  const session = startProblem(KATA_PROBLEMS[0]);
  const again = EngineSession.restore(session.save());
  assert.deepEqual(again.game.players[0].hand.map((card) => card.catalogId), session.game.players[0].hand.map((card) => card.catalogId));
  session.act(session.legalFor(0).find((action) => action.type === "pass"));
  session.stepBots(50);
  assert.equal(problemStatus(session), "failed");
});
