// App feel on Play setup (owner, Dec 21: "it feels like a webpage"): one heading (P1), no web text links (P2, P3), one
// chevron on every row (P4) and one card style for the other modes, all in view (P5).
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

test("P2, P3: the ability opens from a chevron beside it, and All modes is a See-all, not a text link", () => {
  assert.doesNotMatch(phone, /"Full ability"|▾|▴/);
  assert.match(css, /\.play-ticket-phone__ability \{ display: grid; grid-template-columns: minmax\(0, 1fr\) 44px;/);
  assert.match(css, /\.play-ticket-phone__ability\.is-open \.play-ticket-phone__info span \{ transform: rotate\(180deg\); \}/);
  assert.match(phone, /className="play-phone-more__all" onClick=\{onAll\} aria-haspopup="dialog">All modes <span aria-hidden="true">›<\/span>/);
  assert.doesNotMatch(phone, /className="text-link" onClick=\{onAll\}/);
  assert.match(css, /\.play-phone-more header \.play-phone-more__all \{ min-height: 44px;/);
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
