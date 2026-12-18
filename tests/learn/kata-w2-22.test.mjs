// W2-22 part 1 (docs/design/design-study-2026-12.md, KATA-1): the Kata page. The hero tally says what unlocks next;
// each problem row leads with a round position glyph that fills when solved; the kicker is "Practice forms"; and on
// phones the folder strip's counter sits between its ‹ › arrows. The ‹ › pager stays (owner decisions 200 and 233).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const page = read("app/learn/kata-page.tsx");
const css = read("app/learn/kata.css");

test("the hero tally names the next unlock", () => {
  const hero = page.slice(page.indexOf('<header className="page-hero">'));
  assert.match(hero, /<span className="eyebrow">Practice forms<\/span>/);
  assert.match(hero, /className="kata-tally-next">Next unlock: <b>\{nextUnlock\.item\.name\}<\/b>/);
  assert.match(page, /const nextUnlock = KATA_REWARDS\.find\(\(\{ item \}\) => !isUnlocked\(item, 0, tallyKata\(progress\)\)\);/);
});

test("problem rows lead with a position glyph that shows solved and clean", () => {
  assert.match(page, /<span className=\{`kata-list-glyph\$\{entry\?\.solvedAt \? \(clean \? " is-clean" : " is-solved"\) : ""\}`\} aria-hidden="true">\{problem\.number\}<\/span>/);
  assert.match(css, /\.kata-list-glyph \{[^}]*border-radius: 50%/);
  assert.match(css, /\.kata-list-glyph\.is-solved/);
});

test("on phones the counter sits between the ‹ › arrows, which stay", () => {
  const phone = css.slice(css.indexOf("@media (max-width: 860px)"));
  assert.match(phone, /\.kata-folder > \.page-tabs-bar > \.page-tabs-pager \{ display: flex;/);
  assert.match(phone, /\.kata-folder \.page-tabs-count \{[^}]*order: 0/);
  assert.match(page, /<PageTabs id=\{`kata-\$\{set\.edition\}`\}[^>]*sticky className="kata-folder">/);
});
