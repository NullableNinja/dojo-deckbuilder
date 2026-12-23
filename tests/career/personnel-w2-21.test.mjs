// W2-21 (docs/design/design-study-2026-12.md): Personnel on phones and tablets. Phone tiles show a "1/3" chapter pip;
// the Files tab links to the Seals tab's "Closest to the next seal"; from 700px the drawer wraps into a grid; and a tall
// viewport no longer stretches the hero and the tab strip.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const css = read("app/career/personnel.css");
const page = read("app/career/personnel-page.tsx");
const parts = read("app/career/personnel-file-parts.tsx");

test("phone tiles show the chapter count as a pip", () => {
  assert.match(parts, /personnel-folder-pip[^>]*>\{done \? 3 : won\}\/3</);
  const phone = css.slice(css.indexOf("@media (max-width: 600px)"));
  assert.match(phone, /\.personnel-folder-pip \{ display: inline-block;/);
  assert.match(css, /\.personnel-folder-pip \{ display: none;/, "wider tiles keep the full chapter label");
});

test("the Files tab links to the Seals tab's closest list, which takes focus", () => {
  assert.match(read("app/career/personnel-files-tab.tsx"), /<ClosestSealLink fighters=\{fighters\} personnel=\{personnel\} onShow=\{onShowSeals\} \/>/);
  assert.match(page, /<PersonnelFilesTab fighters=\{FIGHTERS\} [^>]*onShowSeals=\{\(\) => setTab\("seals"\)\} \/>/);
  assert.match(parts, /className="personnel-seal-link"/);
  assert.match(parts, /replaceRoute\(\{ page: "personnel", tab: "seals" \}\)/);
  assert.match(page, /id="seals-next-title" tabIndex=\{-1\}/);
  assert.match(parts, /prefersReducedMotion\(\) \? "auto" : "smooth"/, "no smooth scroll with reduced motion");
  assert.match(css, /\.personnel-seal-link \.text-link \{[^}]*min-height: 44px/);
});

test("from 700px the drawer wraps into a grid; the page never stretches its rows", () => {
  const block = css.slice(css.indexOf("@media (min-width: 700px) and (max-width: 860px)"));
  assert.match(block, /\.personnel-cabinet\.roster-strip \{ grid-auto-flow: row;/);
  assert.match(css, /\.personnel-page \{ display: grid; align-content: start;/);
});
