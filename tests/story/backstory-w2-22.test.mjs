// Design study W2-22 (learn/STORY-1): the Backstory opens on the chapter you were reading, picks chapters from a
// Chapters sheet instead of a long contents card above the text, carries a two-line headline, and no longer repeats
// the Golden Rule card (Quick Start's setup step keeps it). The ‹ n of N › pager stays.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const page = read("app/story/backstory-page.tsx");
const css = read("app/story/backstory-page.css");
const pages = read("app/learn/reference-pages.tsx");

test("no Golden Rule card and no goldenRule prop; Quick Start keeps its own", () => {
  assert.doesNotMatch(page, /goldenRule|golden-rule-card/);
  assert.match(pages, /<StoryPage art=\{headerBackstoryUrl\} onPlay=\{\(\) => goTo\("quickstart"\)\} \/>/);
  assert.match(pages, /golden-rule-card quick-golden/, "the setup step still shows the table agreement");
});

test("the headline is two short lines", () => {
  assert.match(page, /title="Approved\. Not filed\."/);
});

test("chapters are chosen from a sheet that names the one being read", () => {
  assert.doesNotMatch(page, /story-contents|role="tablist"/);
  assert.match(page, /<button type="button" className="button ghost story-chapters-button" aria-haspopup="dialog" onClick=\{\(\) => setPicking\(true\)\}>/);
  assert.match(page, /<FileSheet open=\{picking\} onClose=\{\(\) => setPicking\(false\)\} eyebrow=\{`The case file · \$\{CHAPTERS\.length\} chapters`\} title="Chapters"/);
  assert.match(page, /aria-current=\{index === at \? "true" : undefined\}/);
  assert.match(css, /\.story-chapter-list button \{[^}]*min-height: 44px;/);
});

test("the chapter is a labelled region with the pager kept, and the page opens on it", () => {
  assert.match(page, /role="region" id=\{PANEL_ID\} aria-labelledby=\{`\$\{chapter\.id\}-title`\}/);
  assert.match(page, /<PagerSteps labels=\{CHAPTER_TITLES\} at=\{at\}/);
  assert.match(page, /useEffect\(\(\) => \{ if \(at > 0\) showChapter\("instant"\); \}, \[\]\);/, "the opening jump is never animated");
  assert.match(page, /scrollIntoView\(\{ behavior, block: "start" \}\)/);
});
