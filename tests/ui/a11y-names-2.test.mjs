// Scanner pass 2 (accessible-name driven), accessibility lane: names read without a stray space before their comma or
// colon, the Forge says which step a question belongs to, and the Desk search status tells the truth while it loads.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { deskSearchStatus } from "../../app/shell/desk-search-status.ts";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the Library's Filters button is named in one string (\"Filters, none on\"), not text plus a hidden span", () => {
  const filters = read("app/cards/library-filters.tsx");
  assert.match(filters, /aria-label=\{`Filters, \$\{on \|\| "none"\} on`\}/);
  assert.doesNotMatch(filters, /<span className="sr-only">\{on \? `, \$\{on\} on` : ", none on"\}<\/span>/, "an out-of-flow span reads as \"Filters , none on\"");
});

test("the Forge's Continue button is named \"Continue: <card>\" in one string", () => {
  const home = read("app/forge/forge-home.tsx");
  assert.match(home, /aria-label=\{`Continue: \$\{draft\.design\.name\}`\}>Continue<\/button>/);
  assert.doesNotMatch(home, /Continue<span className="sr-only">/);
});

test("each Forge question is described by its step (\"Step 2 of 5\"), so the step is heard when focus moves to it", () => {
  const builder = read("app/forge/forge-builder.tsx");
  assert.match(builder, /<span className="eyebrow" id="forge-step-status">/);
  assert.match(builder, /<h2 id="forge-question" ref=\{heading\} tabIndex=\{-1\} aria-describedby="forge-step-status">/);
});

test("the Desk search status says Searching until the index loads, then the count or that nothing matched", () => {
  assert.equal(deskSearchStatus("k", false, 0), "");
  assert.equal(deskSearchStatus("kick", false, 0), "Searching the cabinet…", "not \"0 results\" while loading");
  assert.equal(deskSearchStatus("kick", true, 0), "Nothing on file for “kick”.");
  assert.equal(deskSearchStatus("kick", true, 1), "1 result");
  assert.equal(deskSearchStatus(" kick ", true, 7), "7 results");
  const desk = read("app/shell/desk.tsx");
  assert.match(desk, /<p className="sr-only" role="status">\{deskSearchStatus\(query, Boolean\(searchIndex\), ordered\.length\)\}<\/p>/);
  assert.equal((desk.match(/role="status"/g) ?? []).length, 1, "one live region for the search, not two saying different things");
});
