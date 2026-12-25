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
  assert.match(source, /<div className="saga-covers" role="group" aria-label=/);
  assert.match(source, /<button key=\{entry\.id\} type="button" aria-pressed=\{entry\.id === arcId\} className=\{`saga-cover/);
});

test("W1-14: the strip shows the chosen act's covers only, the act select is the one way across acts, and every cover has a unique spoken name", () => {
  const source = read("app/story/story-arc.tsx");
  assert.doesNotMatch(source, /saga-act-fold|<details/, "no second act switcher under the strip");
  assert.match(source, /const inAct = spine\.filter\(\(entry\) => \(env\.pkg\.arcs\.get\(entry\.id\)\?\.act \?\? ""\) === act\);/);
  assert.match(source, /<select aria-label="Jump to act"/);
  assert.match(source, /aria-label=\{coverLabel\(\{ act, index, shown, complete: entry\.complete \}\)\}/);
});

test("W1-14: ★ is kept for Gold Stars; a cover counts chapters in words", async () => {
  const { arcProgressWords } = await import("../../app/story/story-chapter-label.ts");
  assert.equal(arcProgressWords({ won: 0, chapters: [{}] }), "Open");
  assert.equal(arcProgressWords({ won: 1, chapters: [{}] }), "Won");
  assert.equal(arcProgressWords({ won: 2, chapters: [{}, {}, {}, {}] }), "2 of 4 chapters");
  assert.doesNotMatch(read("app/story/story-arc.tsx"), /★/);
});

test("the chosen cover keeps its look in both themes (one semantic-token rule, keyed on aria-pressed)", () => {
  const css = read("app/story/story.css");
  assert.doesNotMatch(css, /\.saga-cover\[aria-selected/);
  assert.match(css, /\.saga-cover\[aria-pressed="true"\] \{ background: var\(--pf-surface-raised\); border: 2px solid var\(--pf-action\);/);
});

test("Story's unlayered button reset leaves the shared .button alone, so the hero card's ember button keeps its ink (axe contrast)", () => {
  const css = read("app/story/story.css");
  assert.match(css, /:where\(\.saga-screen, \.saga-sheet, \.saga-stage, \.saga-arcs\) :where\(button:not\(\.button\)\) \{ font: inherit; color: inherit;/);
  assert.doesNotMatch(css, /:where\(button\) \{ font: inherit; color: inherit;/);
});

test("a cover's spoken name holds the words it shows, in order: title before 'locked' (WCAG 2.5.3, A11Y-D35)", async () => {
  const { coverLabel } = await import("../../app/story/story-chapter-label.ts");
  assert.equal(coverLabel({ act: "I", index: 1, shown: ["No Meal Deal", "Locked"], complete: false }), "Act I, arc 2: No Meal Deal, locked");
  assert.equal(coverLabel({ act: "II", index: 0, shown: ["Rolling Copier", "2 of 4 chapters"], complete: true }), "Act II, arc 1: Rolling Copier, 2 of 4 chapters, complete");
  assert.equal(coverLabel({ act: "", index: 2, shown: ["Basement", "Coming soon"], complete: false }), "Arc 3: Basement, coming soon");
  assert.match(read("app/story/story-arc.tsx"), /aria-label=\{coverLabel\(\{ act, index, shown, complete: entry\.complete \}\)\}/);
});
