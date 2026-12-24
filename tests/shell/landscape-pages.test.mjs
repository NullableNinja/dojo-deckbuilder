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

test("a page's one action is pinned on sideways phones as well as upright ones, each with its own bar", () => {
  const sideways = SIDEWAYS.replace(/[()]/g, "\\$&");
  assert.match(read("app/ui/globals.css"), new RegExp(`@media ${sideways} \\{\\s*\\.pf-pinned-cta:not\\(\\.bout-fight\\) \\{ position: sticky;`), "Case Files and the Boss preview pin themselves (cases.css, up to 860)");
  assert.match(read("app/learn/fundamentals.css"), new RegExp(`@media \\(max-width: 760px\\), ${sideways} \\{\\s*\\.exhibit-action\\.pf-pinned-cta \\{ padding`));
  const daily = read("app/today/daily-bout.css");
  const bar = daily.slice(daily.indexOf(`@media ${SIDEWAYS} {\n    .daily-hero-fight`));
  assert.match(bar, /\.daily-hero-fight\.pf-pinned-cta \{[^}]*--pf-pinned-bar: var\(--pf-surface\);/, "its paper bar, named in the shell's token so the shell layer does not paint over it");
  assert.match(bar, /\.daily-hero-fight :is\(\.daily-bout-status, \.daily-stake\), \.daily-hero > \.daily-win-pay \{ position: absolute;/, "today's result, the streak at stake and what a win pays are read, not drawn");
  assert.match(bar, /\.daily-hero-fight \.bout-fight \{ min-height: 44px; font-size: 18px; white-space: nowrap; \}/);
});

test("short sideways windows of any width keep the section header a strip; one sideways query for .page-hero", () => {
  assert.match(read("app/ui/section-header.css"), /@media \(orientation: landscape\) and \(max-height: 500px\) \{\s*\.section-header \{ display: block; \}\s*\.section-header \.section-header-art \{ display: none; \}/);
  assert.match(read("app/shell/mobile-pages.css"), new RegExp(`@media \\(max-width: 860px\\), ${SIDEWAYS.replace(/[()]/g, "\\$&")} \\{\\s*\\.site-frame > \\.view-stage \\.page-shell`));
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
