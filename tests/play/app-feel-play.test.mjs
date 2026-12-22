// App feel on Play setup (owner, Dec 21: "it feels like a webpage"): one heading (P1), no web text links (P2, P3), one
// chevron on every row (P4) and one card style for the other modes, all in view with no sheet repeating them (P5).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const phone = read("app/play/play-phone.tsx");
const css = read("app/play/play-phone.css");

test("P1: the app bar names the game; the page's own heading is for screen readers only", () => {
  assert.match(phone, /<h1 className="sr-only">Choose your fight<\/h1>/);
  assert.doesNotMatch(css, /\.play-phone__title/);
});

test("P2, P3: the ability opens from a chevron beside it, with one fixed name; no All modes link", () => {
  assert.doesNotMatch(phone, /"Full ability"\s*:|▾|▴/, "no text link that flips its words");
  assert.match(phone, /className="play-ticket-phone__info" aria-expanded=\{powerOpen\} aria-controls="play-phone-power" aria-label="Full ability"/);
  assert.match(css, /\.play-ticket-phone__ability \{ display: grid; grid-template-columns: minmax\(0, 1fr\) 44px;/);
  assert.match(css, /\.play-ticket-phone__ability\.is-open \.play-ticket-phone__info span \{ transform: rotate\(180deg\); \}/);
  // Every mode is in the grid and the Game row opens the game tiles, so an All modes sheet would only repeat the page.
  assert.doesNotMatch(phone, /title="All modes"|>All modes/);
  assert.doesNotMatch(css, /play-phone-more__all|play-phone-more__rail|is-list/);
});

test("P4: every ticket row ends in the same chevron, the Cards row too", () => {
  assert.doesNotMatch(css, /play-phone-row__change/);
  assert.match(read("app/play/collection-mode.tsx"), /<span className="play-phone-row__go" aria-hidden="true">›<\/span>/);
});

test("P5: the other modes are one grid of equal paper cards, nothing scrolled out of view", () => {
  assert.match(css, /\.play-phone-more ul \{ display: grid; grid-template-columns: repeat\(2, minmax\(0, 1fr\)\);/);
  assert.doesNotMatch(css, /\.play-phone-more[^{]*\{[^}]*overflow-x: auto/);
  assert.match(css, /\.play-phone-more li > button\.play-phone-chip \{[^}]*min-height: 52px;[^}]*box-shadow: 3px 4px 0 var\(--pf-shadow-ink-color\);/);
  assert.doesNotMatch(phone, /is-today/, "one card style for every mode");
});
