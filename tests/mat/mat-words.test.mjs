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

/** Every string a player reads in a tour file: values only, never keys, and never a step's internal id. */
function playerStrings(node, key = "") {
  if (typeof node === "string") return key === "id" ? [] : [node];
  if (Array.isArray(node)) return node.flatMap((item) => playerStrings(item));
  if (node && typeof node === "object") return Object.entries(node).flatMap(([name, value]) => playerStrings(value, name));
  return [];
}

test("one name for striking back after a Block: Reversal, never counter, in any case, on the mat and in Orientation", () => {
  for (const path of ["app/mat/mat-parts.tsx", "app/mat/mat-view.ts"]) assert.doesNotMatch(read(path), /\bcounter\b/i, path);
  for (const path of ["content/tours/first-match.json", "content/tours/first-match-second-printing.json"]) {
    for (const text of playerStrings(JSON.parse(read(path)))) assert.doesNotMatch(text, /\bcounter\b/i, `${path}: ${text}`);
  }
});

test("only the Stats sheet brings term slips onto the mat: no other mat file imports them", async () => {
  const { phoneMatFiles, tableMatFiles } = await import("../helpers/mat-source.mjs");
  for (const file of [...phoneMatFiles(), ...tableMatFiles()].map((name) => `app/mat/${name}`).filter((file) => file !== "app/mat/phone-stat-glossary.tsx")) {
    assert.doesNotMatch(read(file), /from "\.\.\/ui\/term(-lazy)?(\.tsx?)?"/, `${file} imports no term slip`);
  }
});

test("the sheet's tap pads never overlap: each effect and word is a 44px box that clips its term's pad", () => {
  const css = read("app/mat/phone-mat.css");
  for (const list of ["effects", "words"]) {
    assert.match(css, new RegExp(`\\.pm-stat-glossary__paper \\.pm-stat-glossary__${list} \\{ display: flex; flex-wrap: wrap;`), `${list}: a wrapping row, not the sheet's grid`);
    assert.match(css, new RegExp(`\\.pm-stat-glossary__${list} li \\{[^}]*min-height: 44px; min-width: 44px;[^}]*overflow: hidden;`), `${list}: 44px boxes that clip the pad`);
  }
});
