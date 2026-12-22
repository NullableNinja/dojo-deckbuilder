// Mat jargon a new player meets (docs/qa/new-player-30min.md row 13): every status on the mat and the mat's own words
// have a Field Manual entry, the Stats sheet makes each one a tap-to-explain word, and the mat says Reversal, not
// Counter, for the one action.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import { manualEntry } from "../../app/learn/field-manual.ts";

const read = (path) => readFileSync(path, "utf8");
const statuses = Object.keys(JSON.parse(read("content/editions/second-printing/statuses.json")).statuses);
const slug = (name) => name.toLowerCase().replace(/[^a-z]+/g, "-");

test("every Second Printing status has a plain-words Field Manual entry under On the mat · Statuses", () => {
  for (const name of statuses) {
    const entry = manualEntry(slug(name));
    assert.ok(entry, `${name} has an entry`);
    assert.equal(entry.term, name);
    assert.equal(entry.tab, "mat");
  }
});

test("the Stats sheet names each status and the mat's words as tap-to-explain terms", () => {
  const sheet = read("app/mat/phone-stat-glossary.tsx");
  assert.match(sheet, /<li key=\{status\}><StatusWords label=\{status\} \/><\/li>/);
  assert.match(sheet, /const id = isTempoChip\(label\) \? "tempo" : name\.toLowerCase\(\)\.replace\(\/\[\^a-z\]\+\/g, "-"\);/);
  const words = /const MAT_WORDS = (\[.*?\]) as const;/.exec(sheet)[1];
  for (const [id] of JSON.parse(words)) assert.ok(manualEntry(id), `${id} opens an entry`);
});

test("one name for striking back after a Block: Reversal, never Counter, on the mat and in Orientation", () => {
  for (const path of ["app/mat/mat-parts.tsx", "app/mat/mat-view.ts", "content/tours/first-match.json", "content/tours/first-match-second-printing.json"]) assert.doesNotMatch(read(path), /\bCounter\b/, path);
});
