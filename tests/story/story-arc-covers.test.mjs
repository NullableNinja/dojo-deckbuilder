// The Story arc covers pick which arc the page shows. They were announced as tabs (role=tab in a tablist) with no tab
// panel, no roving tabindex and no arrow keys, so screen readers promised a widget that did not behave like one. They
// are plain toggle buttons in a labelled group now, like the chapter buttons under them.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("arc covers are a group of pressed/unpressed buttons, not an incomplete tab widget", () => {
  const source = read("app/story/story-arc.tsx");
  assert.doesNotMatch(source, /role="tablist"|role="tab"|aria-selected/);
  assert.match(source, /<div className="saga-covers" role="group" aria-label="Arcs open now">/);
  assert.match(source, /<button key=\{entry\.id\} type="button" aria-pressed=\{entry\.id === arcId\} className=\{`saga-cover/);
});

test("UX-13: later arcs wait under one disclosure an act, and every cover has a unique spoken name", () => {
  const source = read("app/story/story-arc.tsx");
  assert.match(source, /shown: entry\.open \|\| entry\.id === lit \|\| index === lastOpen \+ 1/);
  assert.match(source, /new Set\(filed\.map\(\(cover\) => cover\.act\)\)/, "later covers are grouped by distinct acts");
  assert.match(source, /<details key=\{act\} id=\{`saga-picker-act-\$\{act\}`\} className="saga-act-fold"/, "each disclosure can be reached by Jump to act");
  assert.match(source, /counts\.set\(act, number\)/, "numbering advances within each act");
  assert.match(source, /aria-label=\{`\$\{act \? `Act \$\{act\}, arc` : "Arc"\} \$\{number\}: /);
});

test("the chosen cover keeps its look in both themes (one semantic-token rule, keyed on aria-pressed)", () => {
  const css = read("app/story/story.css");
  assert.doesNotMatch(css, /\.saga-cover\[aria-selected/);
  assert.match(css, /\.saga-cover\[aria-pressed="true"\] \{ background: var\(--pf-surface-raised\); border: 2px solid var\(--pf-action\);/);
});
