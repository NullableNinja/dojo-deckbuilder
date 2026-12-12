// The Story Mode v2 change ledger (docs/story-mode-v2-changes.json, re-aimed Dec 11): at least 120 distinct, verifiable changes, every
// area and scorecard measure covered, the owner-readable Markdown rendered from the JSON, and the framework's milestone
// "**Ledger" lines listing every ID exactly once under the milestone the ledger gives it.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { LEDGER_MD, MIN_CHANGES, PLAN_MD, expandRanges, idRanges, ledgerProblems, loadLedger, planProblems, renderLedger } from "../../scripts/story/story-change-ledger.mjs";

const ledger = loadLedger();

test("the ledger holds at least 120 distinct, verifiable changes across every required area", () => {
  assert.ok(ledger.changes.length >= MIN_CHANGES, `${ledger.changes.length} changes`);
  assert.deepEqual(ledgerProblems(ledger), []);
});

test("the framework's milestones list every ledger ID once, under the ledger's milestone", () => {
  assert.deepEqual(planProblems(ledger, readFileSync(PLAN_MD, "utf8")), []);
});

test("the Markdown ledger is rendered from the JSON", () => {
  assert.equal(readFileSync(LEDGER_MD, "utf8"), renderLedger(ledger), "run: node scripts/story/story-change-ledger.mjs --write");
});

test("the checks catch padding and gaps", () => {
  const [first, second] = ledger.changes;
  const duplicate = { ...ledger, changes: [first, { ...second, change: first.change }] };
  assert.ok(ledgerProblems(duplicate).some((problem) => problem.includes("same change")));
  const darkOnly = { ...ledger, changes: ledger.changes.map((entry, index) => index ? entry : { ...entry, change: "Works in dark mode." }) };
  assert.ok(ledgerProblems(darkOnly).some((problem) => problem.includes("dark mode")));
  const unchecked = { ...ledger, changes: ledger.changes.map((entry, index) => index ? entry : { ...entry, status: "delivered", verify: "tests/not-written-yet.test.mjs and npm run audit:nothing" }) };
  const missing = ledgerProblems(unchecked).filter((problem) => problem.startsWith("SM2-001: delivered, but"));
  assert.equal(missing.length, 2, "a delivered row names only checks that exist");
  const planned = { ...ledger, changes: ledger.changes.map((entry, index) => index ? entry : { ...entry, status: undefined, verify: "tests/not-written-yet.test.mjs" }) };
  assert.deepEqual(ledgerProblems(planned), [], "a row whose build has not run may name a test it will write");
  const ids = ["SM2-001", "SM2-002", "SM2-003", "SM2-007"];
  assert.equal(idRanges(ids), "SM2-001 to SM2-003, SM2-007");
  assert.deepEqual(expandRanges(idRanges(ids)), ids);
});
