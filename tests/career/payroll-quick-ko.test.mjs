// A match won before the payroll's round (a quick K.O. in Exam 1, say) says so as a fact, not as a scolding (P2-04's
// copy half): "Quick K.O. — Payroll files from round 3". The 3-round rule itself is unchanged.
import assert from "node:assert/strict";
import test from "node:test";
import { economy } from "../../app/career/career.ts";
import { refusalWords } from "../../app/career/payroll-refusals.ts";

test("a too-short match reads Quick K.O. with the round the payroll files from", () => {
  const rounds = economy.packs.earnRules.eligibility.minimumCompletedRounds;
  assert.equal(rounds, 3, "the rule is unchanged");
  const words = refusalWords("too-short");
  assert.equal(words.text, "Quick K.O. — Payroll files from round 3.");
  assert.equal(words.stamp, "Quick K.O.");
  assert.doesNotMatch(`${words.stamp} ${words.text}`, /not filed|needs at least|longer match/i);
});

test("the other refusals keep their words", () => {
  assert.equal(refusalWords("already-paid").stamp, "Paid");
  assert.equal(refusalWords(null).stamp, "No record");
});
