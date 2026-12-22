// App feel (A): on a phone held upright the Field Manual is one screen (app/learn/field-manual-screen.tsx). The search
// heads it and never scrolls away; the folders (the accordion) or the search results and the About note scroll in the
// body; there is no action row. Entries still open as sheets with their own address, so Back and deep links behave as
// before, and the rows stay inside .manual-page for the sheet's return. scripts/check/phone-screens.mjs measures #manual.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const page = read("app/learn/field-manual-page.tsx");
const screen = read("app/learn/field-manual-screen.tsx");

test("on a screen the search heads it and the folders and About scroll in the body; wider screens keep the page", () => {
  assert.match(page, /\{screen \? <ManualScreen search=\{search\}>\{folders\}<AboutTheDojo \/><\/ManualScreen> : <>/);
  assert.match(screen, /<PfScreen className="manual-screen" head=\{head\}>\{children\}<\/PfScreen>/, "no action row: an entry is the action");
  assert.match(screen, /<h1 id="manual-title" className="sr-only">Field Manual<\/h1>/, "the page is still labelled by its title");
});

test("a screen always shows the folders as the accordion", () => {
  assert.match(page, /const screen = usePfScreen\(\);\n\s*const compact = useMediaQuery\("\(max-width: 600px\)"\) \|\| screen;/);
  assert.match(page, /compact \? <ManualAccordion tab=\{tab\} onOpen=\{open\} \/>/);
});

test("the folds are styled wherever the page draws them, phone screens from 601 to 760px included (#506 review)", () => {
  const css = read("app/learn/field-manual-page.css");
  assert.match(css, /^\.manual-fold > summary \{[^}]*min-height: 52px;/m, "a top-level rule, under no width query: 52px folds on every screen");
  assert.match(css, /^\.manual-accordion \{ display: grid;/m);
});

test("the entry sheet stays outside the screen, under .manual-page, where Back and the sheet's return find it", () => {
  const main = page.slice(page.indexOf('return <main className="page-shell shell manual-page"'));
  assert.ok(main.indexOf("</ManualScreen>") < main.indexOf("<EntrySheet "), "the sheet follows the screen inside main.manual-page");
});

test("the screen's rules use tokens only", () => {
  assert.doesNotMatch(read("app/learn/field-manual-screen.css").replace(/\/\*[\s\S]*?\*\//g, ""), /#[0-9a-f]{3,8}\b|rgb\(/i);
});
