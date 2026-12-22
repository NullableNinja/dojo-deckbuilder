// "Knockout on the table" (engine/bout/knockout.mjs; x-factor proposal 7, "Finish it"): a generic engine query, checked
// against the Kata Problems, whose solver walks every line of a puzzle and whose HP is exactly the most damage the
// position can deal. So every puzzle has a knockout at its start, and with one more HP on the defender none exists.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { KATA_SETS, startProblem } from "../../app/learn/kata-problems.ts";
import { knockoutAvailable, knockoutLine } from "../../engine/bout/knockout.mjs";

const SECOND_PRINTING_FIXTURES = JSON.parse(readFileSync(new URL("../fixtures/kata-second-printing-fixtures.json", import.meta.url), "utf8"))
  .problems.map((problem) => ({ ...problem, edition: "second-printing" }));
const problems = [...KATA_SETS.flatMap((set) => set.problems), ...SECOND_PRINTING_FIXTURES];
/** The same puzzle with `extra` HP on the defender. */
const sturdier = (problem, extra) => ({ ...problem, position: { ...problem.position, seats: problem.position.seats.map((seat, index) => index === 1 ? { ...seat, hp: seat.hp + extra, maxHp: Math.max(seat.maxHp ?? 0, seat.hp + extra) } : seat) } });

test("a knockout is on the table at the start of every Kata puzzle, and the line found wins when played", () => {
  assert.ok(problems.length > 5);
  for (const problem of problems) {
    const session = startProblem(problem);
    const line = knockoutLine(session.game, 0, { limit: 5000 });
    assert.ok(line, `${problem.id}: a knockout line exists`);
    // Played on the real session, the line wins (the defender answers as the engine's default, as in the query).
    for (const step of line) {
      session.game.advanceAutomaticEvents();
      assert.ok(step.choice ? session.game.resolveChoice(step.choice) : session.game.applyAction(step.action), `${problem.id}: each step is legal`);
      for (let guard = 0; guard < 60 && session.game.pendingChoice && session.game.pendingChoice.playerId !== 0 && session.game.winner === null; guard += 1) session.game.resolveChoice(session.game.defaultChoice());
    }
    session.game.advanceAutomaticEvents();
    assert.equal(session.game.winner, 0, `${problem.id}: the line knocks out`);
    assert.ok(session.game.players[1].hp <= 0);
  }
});

test("with one more HP on the defender no knockout is on the table: the query never guesses", () => {
  for (const problem of problems) {
    assert.equal(knockoutAvailable(startProblem(sturdier(problem, 1)).game, 0, { limit: 5000 }), false, `${problem.id}: the best damage falls one short`);
  }
});

test("the query reads the table only: the real game, its event log and its dice are untouched", () => {
  const session = startProblem(problems[0]);
  const before = JSON.stringify(session.game.getState());
  const events = session.game.events.length;
  const rng = JSON.stringify(session.game.rng);
  knockoutLine(session.game, 0, { limit: 5000 });
  assert.equal(JSON.stringify(session.game.getState()), before);
  assert.equal(session.game.events.length, events);
  assert.equal(JSON.stringify(session.game.rng), rng);
});

test("only the seat whose turn it is can have one, the search is bounded, and it names no card", () => {
  const session = startProblem(problems[0]);
  assert.equal(knockoutLine(session.game, 1), null, "not the defender's turn");
  assert.equal(knockoutLine(session.game, 0, { limit: 0 }), null, "past its budget it says not found, never a guess");
  const source = readFileSync(new URL("../../engine/bout/knockout.mjs", import.meta.url), "utf8");
  assert.doesNotMatch(source, /DDB-|catalogId|cardId ===|\.name ===/, "generic: no card or fighter is named");
});
