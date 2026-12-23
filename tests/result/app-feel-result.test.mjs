// App feel on the Result (owner, Dec 21: "it feels like a webpage"): the receipt is a summary card, not a statement (R1);
// no document header, the case number beside the Merit and the winner's line in a speech bubble (R3); one-line tiles on
// a phone (R4).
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

test("R3: no document header; the case number is one line by the Merit, and the loss stamp no longer prints it", () => {
  assert.doesNotMatch(page, /className="mr-case"/);
  assert.match(page, /const filedAs = <span className="mr-receipt-case">Case #\{caseNo\}<\/span>;/, "words a screen reader reads");
  assert.doesNotMatch(read("app/result/result-view-model.ts"), /File \$\{/, "the stamp is decoration: no number in it");
  // Where it sits, that it shows once, the stamp's words inside its ring and the bubble on its speaker's side are
  // geometry: scripts/probes/measure-result.mjs checks them in every result mode, both themes.
});

test("R4: on a phone the tiles are named by their titles alone", () => {
  const phone = css.slice(css.indexOf("W2-15: on a phone the Incident Report"));
  assert.match(phone, /@media \(max-width: 899px\), \(max-width: 1099px\) and \(max-height: 500px\) and \(orientation: landscape\) \{[\s\S]*\.mr-tile small \{ display: none; \}/);
});
