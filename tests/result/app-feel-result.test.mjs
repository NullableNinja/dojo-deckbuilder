// App feel on the Result (owner, Dec 21: "it feels like a webpage"): the receipt is a summary card, not a statement (R1);
// no document header, the case number in the stamp and the winner's line in a speech bubble (R3); one-line tiles on a
// phone (R4).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const page = read("app/result/match-result.tsx");
const css = read("app/result/match-result.css");
const receipt = page.slice(page.indexOf("function Receipt("), page.indexOf("function LevelLine("));

test("R1: the paid receipt is the Merit, the level bar, what else was paid, and the row into the breakdown", () => {
  const paid = receipt.slice(receipt.indexOf('return <section className="mr-receipt" aria-label="Payroll">\n    <p className="mr-receipt-row">'));
  assert.match(paid, /<span className="mr-receipt-merit">\+\{pay\.merit\}/);
  assert.match(paid, /<LevelLine pay=\{pay\} \/>\n\s*\{chips\.length > 0 && <p className="mr-receipt-chips">/);
  assert.match(paid, /\{more\("How it adds up"\)\}/);
  for (const moved of [/toward Clearance|ClearanceEarned/, /Merit only/, /Includes the/, /Timesheet/]) assert.doesNotMatch(paid, moved, `${moved} is in the sheet`);
  assert.match(page, /<PayrollSlip session=\{session\} filed=\{filed\}/, "the sheet keeps the whole breakdown");
});

test("R1: the level bar does not repeat its own numbers in a sentence", () => {
  const level = page.slice(page.indexOf("function LevelLine("), page.indexOf("/** A sheet over the result:"));
  assert.doesNotMatch(level, /Merit to \{clearanceGoalLabel/);
  assert.match(level, /className="mr-meter-label"/);
});

test("R3: no document header; the case number is inked into the stamp", () => {
  assert.doesNotMatch(page, /className="mr-case"/);
  assert.doesNotMatch(css, /\.mr-case/);
  assert.match(page, /<span>\{stamp\.top\}<\/span><b>\{stamp\.mid\}<\/b><span>\{stamp\.bottom\}<\/span><small>#\{caseNo\}<\/small>/);
  assert.match(page, /<Stamp stamp=\{view\.stamp\} caseNo=\{caseNumber\(matchId\)\} \/>/);
  assert.match(css, /\.mr-stamp small \{ font: 700 12px\/1 var\(--pf-mono\);/, "no text under the 12px floor");
});

test("R3: the winner's line is a speech bubble with a tail, in tokens", () => {
  assert.match(css, /\.mr-quote:not\(\.is-tip\) \{[^}]*border-radius: 14px; background: var\(--pf-surface-raised\);/);
  assert.match(css, /\.mr-quote:not\(\.is-tip\)::after \{[^}]*rotate: 45deg;/);
});

test("R4: on a phone the tiles are named by their titles alone", () => {
  const phone = css.slice(css.indexOf("W2-15: on a phone the Incident Report"));
  assert.match(phone, /@media \(max-width: 899px\) \{[\s\S]*\.mr-tile small \{ display: none; \}/);
});
