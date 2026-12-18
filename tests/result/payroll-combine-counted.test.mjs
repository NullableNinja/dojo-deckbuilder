// combinePayrolls (app/result/payroll-combine.ts): when a match and its event both pay, the result states one total,
// and what counts toward the Clearance Level is the slips' counted parts added up (a mutation sweep found it untested).
import test from "node:test";
import assert from "node:assert/strict";
import { combinePayrolls } from "../../app/result/payroll-combine.ts";

const slip = (merit, extra = {}) => ({ eligible: true, reason: null, lines: [], merit, tickets: 0, stubs: 0, levelBefore: 3, levelAfter: 3, levels: [], stubsExchanged: 0, ticketsConverted: 0, meritFromTickets: 0, unlocked: { characters: [], bosses: [] }, ...extra });

test("the combined slip counts toward the level what each slip counted", () => {
  const combined = combinePayrolls([slip(100, { counted: 40, meritOnly: 60 }), slip(50, { counted: 50 })]);
  assert.equal(combined.merit, 150);
  assert.equal(combined.counted, 90, "40 + 50 toward the level");
  assert.equal(combined.meritOnly, 60);
});

test("a slip without a counted split counts its whole Merit when another slip has one", () => {
  assert.equal(combinePayrolls([slip(100, { counted: 40 }), slip(50)]).counted, 90, "40 + all 50");
  assert.equal(combinePayrolls([slip(100), slip(50)]).counted, undefined, "no split at all: none stated");
});
