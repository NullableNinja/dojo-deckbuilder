// The rulebook's chapter range is decided once (app/learn/rule-chapters.ts RULE_CHAPTERS): search and the reference pages
// read that list instead of repeating the filter, so they can never disagree about which chapters exist. These modules
// import generated JSON the way only the bundler can, so the wiring is read from their source; the chapter set is read
// from the generated rulebook itself.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const rules = JSON.parse(read("app/data/rules.json"));
const FILTER = /chapters\.filter\(\(chapter\) => chapter\.number >= 1 && chapter\.number <= 16\)/;

test("the site's chapter set is the rulebook's sixteen numbered chapters, 1 to 16 in order", () => {
  const shown = rules.chapters.filter((chapter) => chapter.number >= 1 && chapter.number <= 16);
  assert.deepEqual(shown.map((chapter) => chapter.number), Array.from({ length: 16 }, (_, index) => index + 1));
  assert.equal(shown[0].id, "1-welcome-to-paper-fu");
});

test("only rule-chapters.ts decides the range; search and the reference pages read RULE_CHAPTERS", () => {
  assert.match(read("app/learn/rule-chapters.ts"), FILTER);
  for (const path of ["app/shell/search.ts", "app/learn/reference-pages.tsx"]) {
    const source = read(path);
    assert.doesNotMatch(source, FILTER, `${path} repeats the chapter filter`);
    assert.match(source, /import \{[^}]*\bRULE_CHAPTERS\b[^}]*\} from "[^"]*rule-chapters"/, `${path} reads RULE_CHAPTERS`);
  }
  assert.doesNotMatch(read("app/shell/search.ts"), /displayRuleNumber/, "search numbers chapters with chapterNumber");
});
