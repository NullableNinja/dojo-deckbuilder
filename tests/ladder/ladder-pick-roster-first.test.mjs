// Mobile re-score LD1 (docs/briefs/mobile-rescore-plan.md): the Ladder's pre-run pick leads with the roster on a phone.
// The heading, today's Building Notice as one compact chip, then the strip (scrolled so the chosen card is in the
// middle), then the hint, search and filters; the Clock in bar sits outside the section, so it pins in landscape too,
// and shows the chosen fighter's face; the search says what it finds; the dead bottom:16px is gone; the record strip's
// dots are silent.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
const pick = read("app/ladder/ladder-fighter-pick.tsx");
const css = read("app/ladder/ladder.css").replace(/\/\*[\s\S]*?\*\//g, "");

test("on a phone the roster comes before the hint, search and filters; wider screens keep the old order", () => {
  assert.match(pick, /<TodaysNotice compact=\{compact\} \/>\s*\{compact \? <>\{strip\}\{finders\}<\/> : <>\{finders\}\{strip\}<\/>\}/);
  assert.match(read("app/ladder/ladder-references.tsx"), /<NoticeSlip title=\{notice\.title\} line=\{notice\.line\} compact=\{compact\} \/>/);
});

test("the chosen card is scrolled to the middle of the strip, and snaps there", () => {
  assert.match(pick, /strip\.scrollLeft \+= at\.left \+ at\.width \/ 2 - \(box\.left \+ box\.width \/ 2\);/);
  assert.match(css, /\.field-pick-roster > li:has\(\[aria-pressed="true"\]\) \{ scroll-snap-align: center; \}/);
});

test("Clock in sits outside the pick's section (the phone screen's action row on a phone) and shows the chosen fighter's face and name", () => {
  assert.match(pick, /return <>\s*<section className="field-pick" aria-labelledby="field-pick-title">\{pick\}<\/section>\s*\{clockInRow\}\s*<\/>;/, "off a phone the bar follows the section");
  assert.match(pick, /<PfScreen head=\{heading\} action=\{clockInRow\}>\{pick\}<\/PfScreen>/, "on a phone it is the screen's action row");
  assert.match(pick, /const clockInRow = <div className=\{`field-clock-in/);
  assert.match(pick, /<img className="field-clock-in__face" src=\{face\} alt="" /);
  assert.match(css, /\.field-clock-in__face \{[^}]*width: 34px; height: 34px;[^}]*border-radius: 50%;/);
});

test("the search says what it finds; the bar's distance is the shell's (no dead bottom: 16px)", () => {
  assert.match(pick, /placeholder="Name or style"/);
  assert.match(css, /\.field-clock-in\.pf-pinned-cta \{ position: sticky; z-index: 5; \}/);
  assert.doesNotMatch(css, /\.field-clock-in\.pf-pinned-cta \{[^}]*bottom: 16px/);
});

test("the record strip's dots part it on screen and are silent to a screen reader", () => {
  assert.match(css, /\.field-record-strip li \+ li::before \{ content: "·"; content: "·" \/ "";/, "a plain dot first for older Safari");
});
