// Reused names from the new-player pass (row 14), as the lead decided for the owner (SN-123, SN-124): Alice's double
// role as guide and examiner is said on purpose, and the first exam reads "Dummy Exam" in the training path, apart
// from Orientation's Crash Test Dummy. Copy only: no fighter changes, and the lineup stays owner decision 158.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const fundamentals = JSON.parse(readFileSync("content/fundamentals.json", "utf8"));
const byId = Object.fromEntries(fundamentals.examiners.map((examiner) => [examiner.id, examiner]));

test("the lineup is unchanged: the Dummy, Alice, Bob and Formless", () => {
  assert.deepEqual(fundamentals.examiners.map((examiner) => examiner.name), ["The Dummy", "Alice", "Bob", "Formless"]);
});

test("Alice says she runs her own exam, and the exam card names her as your guide", () => {
  assert.equal(byId["training-alice"].guideLine, "Alice runs this exam herself. No favours.");
  assert.equal(byId["training-alice"].examinerNote, "Examiner: Alice (your guide)");
  const page = readFileSync("app/learn/fundamentals-page.tsx", "utf8");
  assert.match(page, /examinerNotes\(examiner\)\.note && <p className="exhibit-examiner">/);
  assert.match(page, /examinerNotes\(examiner\)\.guide && <p className="exhibit-guide">/);
});

test("the first exam is the Dummy Exam in the training path; Orientation keeps the Crash Test Dummy", () => {
  assert.equal(byId["training-dummy"].pathTitle, "Dummy Exam");
  const path = readFileSync("app/learn/learn-path.tsx", "utf8");
  assert.match(path, /title: \(entry as \{ pathTitle\?: string \}\)\.pathTitle \?\? entry\.name/);
  assert.match(path, /One guided fight with the Crash Test Dummy/);
});
