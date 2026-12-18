// gradeOf (engine/ladder/pay-grades.mjs): a stored Pay Grade is read as a whole grade from 0 to the top, rounded down,
// so a fractional or tampered value never opens a higher grade (a mutation sweep found the rounding untested).
import test from "node:test";
import assert from "node:assert/strict";
import { TOP_GRADE, gradeOf } from "../../engine/ladder/pay-grades.mjs";

test("a fractional grade rounds down, never up", () => {
  assert.ok(TOP_GRADE >= 3);
  assert.equal(gradeOf(1.5), 1);
  assert.equal(gradeOf("2.9"), 2);
});

test("a grade outside 0 to the top, or unreadable, is clamped", () => {
  assert.equal(gradeOf(-1), 0);
  assert.equal(gradeOf(TOP_GRADE + 5), TOP_GRADE);
  assert.equal(gradeOf("not a grade"), 0);
});
