// W2-01, sideways pages: with ~294px between the bars on a phone held sideways, the compact heroes of W2-02 apply there
// too, a page's one action stays pinned above the thumb bar, and the Quarterly Review's Start is on the first screen.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const SIDEWAYS = "(max-width: 1099px) and (max-height: 500px) and (orientation: landscape)";
const both = new RegExp(`@media \\(max-width: 600px\\), ${SIDEWAYS.replace(/[()]/g, "\\$&")} \\{`);

test("the compact hero (W2-02) is the sideways hero too", () => {
  const globals = read("app/ui/globals.css");
  assert.match(globals.slice(globals.indexOf(".page-hero-more { display: none; }")), both, "titles and one-line intros");
  assert.match(read("app/shell/mobile-pages.css"), both, "tally chips");
  assert.match(read("app/ui/section-header.css"), both, "Rules and Backstory");
  assert.doesNotMatch(read("app/ui/section-header.css"), /@media \(max-height: 500px\) and \(max-width: 1000px\)/, "the old sideways banner rules are gone");
  assert.match(globals, /:is\(\.daily-hero-heading, \.qr-header\) h1 \{ position: absolute;/, "Daily and Review titles step aside sideways only");
});

test("a page's one action is pinned on sideways phones as well as upright ones", () => {
  assert.match(read("app/ui/globals.css"), new RegExp(`@media \\(max-width: 760px\\), ${SIDEWAYS.replace(/[()]/g, "\\$&")} \\{\\s*/\\*[^*]*\\*/\\s*\\.pf-pinned-cta \\{ position: sticky;`));
});

test("sideways, the Quarterly Review's actions take the portrait's column, so Start is on the first screen", () => {
  const css = read("app/today/quarterly-review.css");
  assert.match(css, /grid-template-areas: "heading body" "manager body" "equipment body" "\. body";/);
  assert.match(css, /@media \(min-width: 640px\) and \(max-width: 1099px\) and \(orientation: landscape\) and \(max-height: 500px\) \{[^}]*\}\s*\.qr-boss \{ display: none; \}/);
});

test("the Ladder's fighter pick opens on its record strip, and Search on its box", () => {
  assert.match(read("app/ladder/ladder.css"), /\.field-page:not\(\.field-page--run, \.field-page--ended\) > \.page-hero \{ padding: 0; border: 0; background: none; box-shadow: none; \}/);
  assert.match(read("app/shell/search-page.css"), /\.search-page-hero \.search-page-paper-art, \.search-page-hero \.search-page-heading p \{ display: none; \}/);
});
