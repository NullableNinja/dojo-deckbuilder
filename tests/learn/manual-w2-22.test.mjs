// W2-22 part 2 (docs/design/design-study-2026-12.md): the Field Manual on phones is one vertical accordion of its six
// folders under one search, and the floating TOP button stays out of the way. Wider screens keep the folder tabs.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const page = read("app/learn/field-manual-page.tsx");
const css = read("app/learn/field-manual-page.css");
const phone = css.slice(css.indexOf("@media (max-width: 600px)"));

test("phones get the six folders as one accordion, opened from and kept in the address", () => {
  assert.match(page, /compact \? <ManualAccordion tab=\{tab\} onOpen=\{open\} \/>/);
  assert.match(page, /<details key=\{entry\.id\} name="manual-folders" className="manual-fold" open=\{entry\.id === tab\}/);
  assert.match(page, /if \(event\.currentTarget\.open && entry\.id !== tab\) replaceRoute\(\{ page: "manual", tab: entry\.id \}\);/);
  assert.match(page, /\{entry\.id === tab && <FolderBody tab=\{entry\.id\} onOpen=\{onOpen\} fold \/>\}/, "only the open folder renders its entries");
  assert.doesNotMatch(page, /manual-folder-select/, "no separate folder picker");
});

test("one search on phones, and no TOP button over the accordion", () => {
  assert.match(phone, /\.manual-head \.reference-lookup-actions > \.button:first-child \{ display: none; \}/);
  // Phones drop Top on every page now (app-feel H1), so the Field Manual needs no rule of its own.
  assert.match(read("app/ui/globals.css"), /@media \(max-width: 760px\), \(max-width: 1099px\) and \(max-height: 500px\) and \(orientation: landscape\) \{\n    \.back-to-top \{ display: none; \}\n  \}/);
  assert.match(phone, /\.manual-fold > summary \{[^}]*min-height: 52px/);
});

test("wider screens keep the folder tabs and the pager", () => {
  assert.match(page, /<PageTabs id="manual" label="Field Manual tabs" tabs=\{TABS\} value=\{tab\} onChange=\{\(\) => undefined\} route=\{\(next\) => \(\{ page: "manual", tab: next \}\)\} pager sticky className="manual-folder">/);
  assert.match(page, /<FolderBody tab=\{tab\} onOpen=\{open\} fold=\{false\} \/>/);
});
