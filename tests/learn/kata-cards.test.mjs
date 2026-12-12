// Second Printing Kata Problems: the set is at least 18 problems, easy to hard, and every problem names every line that
// wins. The solver walks each whole position and must find exactly those lines: the solution, plus alsoWins only where
// two lines are mirror images of one idea. So a card change (durability pricing, a rewrite) that opens another answer
// or closes the intended one fails here instead of quietly changing the puzzle. tests/learn/kata-problems.test.mjs checks
// the rest for every set: the target HP is the best damage, the intended line wins and every near-miss loses.
import test from "node:test";
import assert from "node:assert/strict";
import { KATA_SETS, playLine, solveProblem } from "../../app/learn/kata-problems.ts";

const MIN_PROBLEMS = 18;
/** Far above any position in the set, so a walk that reaches it means the position grew, not that it was solved. */
const WALK_LIMIT = 20000;
/** solveProblem keeps the first five winning lines, so an intended set must fit in five to be compared line by line. */
const LINES_KEPT = 5;

const problems = KATA_SETS.find((set) => set.edition === "second-printing")?.problems ?? [];
const asText = (line) => line.join(" > ");
const intendedLines = (problem) => [problem.solution, ...(problem.alsoWins ?? [])].map(asText);
const problemById = (id) => problems.find((problem) => problem.id === id);

test(`the Second Printing set has at least ${MIN_PROBLEMS} problems, ids match numbers, and difficulty never drops`, () => {
  assert.ok(problems.length >= MIN_PROBLEMS, `${problems.length} problems`);
  problems.forEach((problem, index) => {
    assert.equal(problem.id, `sp-kata-${String(problem.number).padStart(2, "0")}`);
    if (index > 0) assert.ok(problem.difficulty >= problems[index - 1].difficulty, `${problem.id} is easier than the problem before it`);
  });
});

for (const problem of problems) {
  test(`${problem.id} ${problem.title}: the solver finds exactly the intended winning lines`, () => {
    const intended = intendedLines(problem);
    assert.equal(new Set(intended).size, intended.length, "the intended lines are distinct");
    assert.ok(intended.length <= LINES_KEPT, "the intended set is small enough to compare line by line");
    const solved = solveProblem(problem, { limit: WALK_LIMIT });
    assert.ok(solved.lines < WALK_LIMIT, "the solver walked the whole position");
    assert.equal(solved.wins, intended.length, `${solved.wins} winning lines: ${solved.winning.map(asText).join(" | ")}`);
    assert.deepEqual(solved.winning.map(asText).sort(), [...intended].sort());
  });
}

test("the solver plays through a Reversal: a Blocked Jab is Reversed, and only low HP makes that a loss", () => {
  const problem = problemById("sp-kata-08");
  const [baited] = problem.nearMisses;
  assert.equal(playLine(problem, baited), "failed", "on 2 HP the Reversal knocks you out");
  const healthy = { ...problem, position: { seats: [{ ...problem.position.seats[0], hp: 25 }, problem.position.seats[1]] } };
  const solved = solveProblem(healthy);
  assert.ok(solved.winning.map(asText).includes(asText([...baited, "Play Look Up, File Down", "Attack Executive Fly-In"])), "on 25 HP you survive the Reversal and still win");
});
