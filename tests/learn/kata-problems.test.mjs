// Kata Problems: every puzzle starts on your Yell, has at least one winning line, its HP is exactly the most
// damage the position can deal (so only the best lines win), and a careless line loses. Problems come in one set per
// printing. Second Printing problems also name their intended line and near-misses, replayed here, so a card change
// that breaks a problem fails a test instead of quietly changing what the problem means.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { KATA_PROBLEMS, KATA_SETS, formOpen, kataProblemById, nextOpenProblem, playLine, problemStatus, solveProblem, startProblem } from "../../app/learn/kata-problems.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";

const SECOND_PRINTING_FIXTURES = JSON.parse(readFileSync(new URL("../fixtures/kata-second-printing-fixtures.json", import.meta.url), "utf8"))
  .problems.map((problem) => ({ ...problem, edition: "second-printing" }));
const secondPrintingSet = KATA_SETS.find((set) => set.edition === "second-printing");
/** Weapons and Armor are being repriced (the durability house rule), so no Second Printing problem leans on them. */
const REPRICING_SUBTYPES = new Set(["Weapon", "Defense Equipment"]);

function assertRealPuzzle(problem) {
  const start = startProblem(problem);
  assert.equal(start.setup.edition, problem.edition, "dealt in the printing its position names");
  assert.equal(start.game.activePlayer, 0, "you move first");
  assert.equal(start.game.phase, "Yell");
  assert.equal(problemStatus(start), "solving");
  assert.equal(start.game.players[1].hp, problem.position.seats[1].hp);
  const solution = solveProblem(problem);
  assert.ok(solution.wins > 0, "has a solution");
  assert.ok(solution.wins < solution.lines, "not every line wins");
  assert.equal(solveProblem(problem, { measure: true }).best, problem.position.seats[1].hp, "HP is the best damage available");
  if (problem.solution) assert.equal(playLine(problem, problem.solution), "solved", "the intended line wins");
  for (const line of problem.nearMisses ?? []) assert.equal(playLine(problem, line), "failed", `near-miss loses: ${line.join(" > ")}`);
}

function namedCards(problem) {
  return (problem.position.seats ?? []).flatMap((seat) => ["hand", "equipment", "deckTop", "discard", "deck"].flatMap((zone) => seat[zone] ?? []));
}

for (const set of KATA_SETS) for (const problem of set.problems) {
  test(`${set.edition} ${problem.number}. ${problem.title} is a real puzzle`, () => assertRealPuzzle(problem));
}

for (const fixture of SECOND_PRINTING_FIXTURES) {
  test(`Second Printing fixture (ported from ${fixture.portedFrom}): the solver finds the intended line and rejects the near-misses`, () => {
    assertRealPuzzle(fixture);
    assert.ok(solveProblem(fixture).winning.some((line) => line.join(" > ") === fixture.solution.join(" > ")), "the intended line is one the solver found");
  });
}

test("Second Printing problems are dealt on the Second Printing engine, name their line, and avoid Weapons and Armor", () => {
  assert.ok(secondPrintingSet, "there is a Second Printing set");
  for (const problem of [...secondPrintingSet.problems, ...SECOND_PRINTING_FIXTURES]) {
    assert.ok(problem.solution?.length, `${problem.id} names its intended line`);
    assert.ok(problem.nearMisses?.length, `${problem.id} names at least one near-miss`);
    const session = startProblem(problem);
    assert.equal(session.game.constructor.name, "SecondPrintingGame", problem.id);
    for (const catalogId of namedCards(problem)) {
      const card = session.game.data.byId.get(catalogId);
      assert.ok(!REPRICING_SUBTYPES.has(card.subtype), `${problem.id}: ${card.name} is a Weapon or Armor`);
    }
  }
  for (const problem of KATA_PROBLEMS) assert.equal(startProblem(problem).setup.edition, "second-printing", `${problem.id} is dealt in the Second Printing`);
});

test("a card change that moves a problem's best line fails the check instead of changing the puzzle", () => {
  const [fixture] = SECOND_PRINTING_FIXTURES;
  // Stand-in for a rewrite: the second-Attack bonus card becomes a plain one, so the intended line no longer reaches the HP.
  const changed = { ...fixture, position: { seats: [{ ...fixture.position.seats[0], hand: ["DDB-ATK-CORE-024", "DDB-STA-CORE-002"] }, fixture.position.seats[1]] } };
  assert.throws(() => assertRealPuzzle(changed));
  assert.throws(() => playLine(changed, fixture.solution), /step 3 "Attack Upward Mobility Dropkick" is not a legal play/);
});

test("passing straight to Ascend fails the puzzle, and a position replays from its setup", () => {
  const session = startProblem(KATA_PROBLEMS[0]);
  const again = EngineSession.restore(session.save());
  assert.deepEqual(again.game.players[0].hand.map((card) => card.catalogId), session.game.players[0].hand.map((card) => card.catalogId));
  session.act(session.legalFor(0).find((action) => action.type === "pass"));
  session.stepBots(50);
  assert.equal(problemStatus(session), "failed");
});

test("the set is numbered 1..n, ids are unique, and every Form after the first opens on solves in the Form before", () => {
  assert.deepEqual(KATA_SETS.map((set) => set.edition), ["second-printing"], "one set: the First Printing set is retired (cut-over M11)");
  for (const { problems } of KATA_SETS) assert.deepEqual(problems.map((problem) => problem.number), problems.map((_, index) => index + 1));
  const ids = KATA_SETS.flatMap((set) => set.problems.map((problem) => problem.id));
  assert.equal(new Set(ids).size, ids.length, "progress is kept by id, so no two problems share one");
  for (const set of KATA_SETS) {
    assert.ok(set.forms.length > 1, `${set.edition} is in Forms`);
    assert.equal(set.forms.flatMap((form) => form.problems).length, set.problems.length, `every ${set.edition} problem sits in a Form`);
    assert.ok(formOpen(set, set.forms[0], () => false), "the first Form is always open");
    for (const form of set.forms.slice(1)) {
      const previous = set.forms[form.number - 2];
      assert.equal(formOpen(set, form, () => false), false);
      const solved = new Set(previous.problems.slice(0, set.opensAfter).map((problem) => problem.id));
      assert.ok(formOpen(set, form, (id) => solved.has(id)), `${set.edition} Form ${form.number} opens after ${set.opensAfter} solves`);
    }
  }
});

test("a problem is found by id, a retired id finds nothing, and the next problem comes from the set", () => {
  const [second] = KATA_SETS;
  assert.equal(kataProblemById(second.problems[0].id), second.problems[0]);
  assert.equal(kataProblemById("no-such-problem"), null);
  assert.equal(kataProblemById("order-of-operations"), null, "a retired First Printing problem is not listed");
  assert.equal(nextOpenProblem(second.problems[0], () => false), second.problems[1]);
  assert.equal(nextOpenProblem(second.problems.at(-1), () => false), null, "the last problem of the set has no next");
  const lastOfFormOne = second.forms[0].problems.at(-1);
  assert.equal(nextOpenProblem(lastOfFormOne, () => false), null, "a sealed Form is skipped");
});

test("the set keeps its tally, and the reward ladder still counts solves of the retired First Printing set", async () => {
  const { tallyFor, tallyKata } = await import("../../app/learn/kata-progress.ts");
  const [second] = KATA_SETS;
  const progress = { "order-of-operations": { solvedAt: "t", attempts: 1, clean: true }, [second.problems[0].id]: { solvedAt: "t", attempts: 2, clean: false }, [second.problems[1].id]: { solvedAt: "", attempts: 1 } };
  assert.deepEqual(tallyFor(progress, second.problems.map((problem) => problem.id)), { solved: 1, clean: 0 });
  assert.deepEqual(tallyKata(progress), { solved: 2, clean: 1 });
});

test("a clean solve is the first attempt without the hint; later solves never make it clean", async () => {
  const { nextKataProgress, tallyKata } = await import("../../app/learn/kata-progress.ts");
  let progress = nextKataProgress({}, "a", true, false, "t1");
  progress = nextKataProgress(progress, "b", true, true, "t1");
  progress = nextKataProgress(progress, "c", false, false, "t1");
  progress = nextKataProgress(progress, "c", true, false, "t2");
  progress = nextKataProgress(progress, "a", false, false, "t3");
  assert.deepEqual(tallyKata(progress), { solved: 3, clean: 1 });
  assert.equal(progress.a.solvedAt, "t1", "the first solve date sticks");
  assert.equal(progress.c.clean, false);
  assert.deepEqual(tallyKata({ old: { solvedAt: "t", attempts: 1 } }), { solved: 1, clean: 1 }, "older saves count a one-attempt solve as clean");
});

test("Kata rewards unlock on solves and clean solves, not on level", async () => {
  const { KATA_REWARDS, isUnlocked, worn } = await import("../../app/collection/cosmetics.ts");
  assert.ok(KATA_REWARDS.length >= 5);
  for (const { item } of KATA_REWARDS) {
    assert.equal(isUnlocked(item, 99, { solved: 0, clean: 0 }), false, `${item.id} is not bought with levels`);
    assert.ok(isUnlocked(item, 1, { solved: 99, clean: 99 }), `${item.id} unlocks on the ladder`);
    assert.ok((item.kata ?? item.clean) <= KATA_PROBLEMS.length, `${item.id} is reachable`);
  }
  const choice = { cardBack: "card-back:practice-scroll", matFrame: "mat-frame:hanko", title: "title:problem-solver" };
  assert.deepEqual(worn(choice, 30, { solved: 6, clean: 0 }), { cardBack: "card-back:practice-scroll", matFrame: "mat-frame:none", boardToken: "board-token:paper-crane", title: "title:problem-solver" });
});
