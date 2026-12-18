// The Story audit's payout reconciliation (scripts/story/audit-story-reconcile.mjs): every completed bout on the engine
// receipt must be explained by a career filing or a stated reason, and every filing by a bout. A missing filing must
// fail even when the receipt's own total shrank with it (the circular check Codex flagged on PR #94).
import test from "node:test";
import assert from "node:assert/strict";
import { reconcileBouts } from "../../scripts/story/audit-story-reconcile.mjs";

const bout = (opponentId, merit, reason = null) => ({ how: "watched", opponentId, pay: { merit, reason } });
const filing = (opponentId, merit, seed = 1) => ({ id: `quick-duel:${seed}:DDB-CHR-CORE-001+${opponentId}`, merit });

test("each eligible bout matches its filing", () => {
  const result = reconcileBouts([bout("B", 109), bout("C", 67)], [filing("B", 109), filing("C", 67, 2)]);
  assert.deepEqual(result, { failures: [], ineligible: [] });
});

test("an ineligible bout is listed with its reason and needs no filing", () => {
  const result = reconcileBouts([bout("B", 0, "too-short"), bout("C", 67)], [filing("C", 67)]);
  assert.deepEqual(result.failures, []);
  assert.deepEqual(result.ineligible, ["bout 1 (watched vs B): too-short"]);
});

test("a bout with no pay at all is an unexplained missing filing", () => {
  const result = reconcileBouts([{ how: "watched", opponentId: "B" }], []);
  assert.deepEqual(result.failures, ["bout 1 (watched vs B) has no filing and no reason for one"]);
});

test("a bout whose filing is missing fails, though its own pay says it was paid", () => {
  const result = reconcileBouts([bout("B", 109), bout("C", 67)], [filing("B", 109)]);
  assert.deepEqual(result.failures, ["bout 2 (watched vs C) says +67 Merit but the career has no filing for it"]);
});

test("a filing for another opponent, another amount, or no bout at all fails", () => {
  assert.match(reconcileBouts([bout("B", 109)], [filing("Z", 109)]).failures[0], /another opponent/);
  assert.match(reconcileBouts([bout("B", 109)], [filing("B", 108)]).failures[0], /its filing says 108/);
  assert.match(reconcileBouts([], [filing("B", 109)]).failures[0], /which no bout on the receipt explains/);
});
