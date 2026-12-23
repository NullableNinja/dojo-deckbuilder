// Pay Grades (engine/ladder/pay-grades.mjs, content/pay-grades.json): ten cumulative burdens made only of table data the
// engine already takes. A run without a grade is untouched; a graded run's bouts and table carry every grade below it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { boutSetup, newRun } from "../../app/ladder/ladder-run.ts";
import { clearedGrade, gradeDifficultySteps, gradePay, gradeOf, gradeRunPatch, gradeTable, gradeTwist, openGrades, PAY_GRADES, TOP_GRADE } from "../../engine/ladder/pay-grades.mjs";

const FIGHTER = "DDB-CHR-CORE-001";
const TABLE = { tempo: true, locations: false, balancedMarket: true, houseRules: [] };
const rules = JSON.parse(readFileSync(new URL("../../app/data/rules.json", import.meta.url), "utf8")).houseRules;

test("ten grades, numbered in order, each one burden in the shared vocabulary", () => {
  assert.equal(TOP_GRADE, 10);
  assert.deepEqual(PAY_GRADES.map((entry) => entry.grade), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const kinds = ["them", "difficultyStep", "houseRules", "table", "run"];
  for (const entry of PAY_GRADES) {
    assert.ok(entry.title && entry.burden, `Grade ${entry.grade} has words`);
    assert.equal(kinds.filter((kind) => kind in entry).length, 1, `Grade ${entry.grade} adds exactly one burden`);
    for (const id of entry.houseRules ?? []) assert.equal(rules.find((rule) => rule.id === id)?.quickDuel.status, "supported", `${id} is a playable house rule`);
  }
  assert.ok(PAY_GRADES.some((entry) => entry.houseRules?.length), "some grade adds house rules, so the playable check read one");
});

test("no grade changes nothing: the same bout, the same table, an empty patch", () => {
  const run = newRun(FIGHTER, 41, "2026-12-12T10:00:00.000Z");
  assert.deepEqual(boutSetup({ ...run, payGrade: 0 }), boutSetup(run));
  assert.equal(gradeTable(TABLE, 0), TABLE);
  assert.deepEqual(gradeTwist(undefined), {});
  assert.equal(gradeDifficultySteps(undefined), 0);
  assert.deepEqual(gradeRunPatch(0), { payGrade: 0 });
});

test("grades stack: Grade N carries the burdens of Grades 1 to N", () => {
  assert.deepEqual(gradeTwist(1), { them: { hp: 2 } });
  assert.deepEqual(gradeTwist(8), { them: { hp: 8 } });
  assert.deepEqual(gradeTwist(10), { them: { hp: 8, equipment: 1 } });
  assert.equal(gradeDifficultySteps(6), 0);
  assert.equal(gradeDifficultySteps(7), 1);
  assert.deepEqual(gradeTable(TABLE, 5).houseRules, ["market-scramble", "durability"]);
  assert.equal(gradeTable(TABLE, 5).locations, false);
  assert.equal(gradeTable(TABLE, 6).locations, true);
  assert.deepEqual(TABLE.houseRules, [], "the run's table is never changed in place");
  assert.deepEqual(gradeRunPatch(2), { payGrade: 2 });
  assert.deepEqual(gradeRunPatch(3), { payGrade: 3, rerolls: 0 });
  assert.deepEqual(gradeRunPatch(10), { payGrade: 10, rerolls: 0, spares: 0 });
});

test("a graded run's bouts: tougher opponents a step up, your seat untouched", () => {
  const run = newRun(FIGHTER, 41, "2026-12-12T10:00:00.000Z");
  const plain = boutSetup(run);
  const graded = boutSetup({ ...run, ...gradeRunPatch(10) });
  assert.equal(graded.opponentId, plain.opponentId);
  assert.equal(graded.seed, plain.seed);
  assert.deepEqual(graded.position.seats[0], plain.position.seats[0]);
  assert.equal(graded.position.seats[1].hp, plain.position.seats[1].hp + 8);
  assert.equal(graded.position.seats[1].maxHp, plain.position.seats[1].maxHp + 8);
  assert.equal(graded.position.seats[1].equipment?.length ?? 0, (plain.position.seats[1].equipment?.length ?? 0) + 1);
  assert.notEqual(graded.difficulty, plain.difficulty, "Grade 7 steps the opponent up");
});

test("grade numbers are clamped; only a won run clears its grade; the next grade opens one at a time", () => {
  assert.equal(gradeOf("4"), 4);
  assert.equal(gradeOf(99), TOP_GRADE);
  assert.equal(gradeOf(-2), 0);
  assert.equal(gradeOf("nope"), 0);
  assert.equal(clearedGrade({ status: "won", payGrade: 3 }), 3);
  assert.equal(clearedGrade({ status: "lost", payGrade: 3 }), 0);
  assert.equal(clearedGrade({ status: "won" }), 0);
  assert.equal(openGrades(0).length, 1);
  assert.equal(openGrades(4).length, 5);
  assert.equal(openGrades(TOP_GRADE).length, TOP_GRADE);
});

test("pay: the pay-grades idea rule, once per grade unit, first clears only, never for practice", () => {
  const rules = (merit, enabled = true) => ({ ideas: { rules: [{ id: "pay-grades", enabled, grants: { merit } }] } });
  assert.deepEqual(gradePay({}, 5), {});
  assert.deepEqual(gradePay(rules(10, false), 5), {}, "off pays nothing");
  assert.deepEqual(gradePay(rules(10), 5), { merit: 50 });
  assert.deepEqual(gradePay(rules(10), 5, { highestCleared: 5 }), {}, "a grade already cleared pays nothing");
  assert.deepEqual(gradePay(rules(10), 5, { highestCleared: 4 }), { merit: 50 });
  assert.deepEqual(gradePay(rules(10), 5, { practice: true }), {});
  const packs = JSON.parse(readFileSync(new URL("../../content/packs.json", import.meta.url), "utf8"));
  assert.ok(packs.earnRules.ideas.rules.some((rule) => rule.id === "pay-grades"), "the rule this reads is in content/packs.json");
});
