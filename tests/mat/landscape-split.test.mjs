// Sideways phone mat (W2-01): three columns that size apart. The field (strips and arena) never stretches to the action
// row; the hand stands the full height so its cards read; the actions sit in a column at the right edge. Upright nothing
// moves. A hand that is ever too short shrinks its cards to fit.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HAND_LAYOUTS } from "../../app/mat/hand-layouts.ts";
import { fitCardWidth } from "../../app/mat/hand-fit.ts";

const css = readFileSync(new URL("../../app/mat/phone-mat.css", import.meta.url), "utf8");
const tsx = readFileSync(new URL("../../app/mat/phone-mat.tsx", import.meta.url), "utf8");
const sideways = css.slice(css.indexOf("@media (orientation: landscape) and (max-height: 520px) {\n  /* Sideways (W2-01)"));

test("the field holds briefing to your strip, the side holds the hand and the dock", () => {
  const field = tsx.slice(tsx.indexOf('<div className="pm-field">'), tsx.indexOf('<div className="pm-side">'));
  const side = tsx.slice(tsx.indexOf('<div className="pm-side">'), tsx.indexOf("<PhoneStatGlossary"));
  for (const part of ["pm-briefing", 'side="ai"', "<PhoneArena", 'side="player"']) assert.ok(field.includes(part), part);
  for (const part of ["<PhoneHandFan", "<PhoneDock", "pm-dock--auto"]) assert.ok(side.includes(part), part);
});

test("upright the two boxes vanish into the mat's grid; sideways the field is a stack and the side two columns", () => {
  assert.match(css, /\.phone-mat :is\(\.pm-field, \.pm-side\) \{ display: contents; \}/);
  assert.ok(sideways.length > 0, "the sideways block exists");
  assert.match(sideways, /grid-template-areas: "top top" "field side"/);
  assert.match(sideways, /\.pm-field > \.pm-arena \{ flex: 1 1 0; min-height: 0; \}/);
  assert.match(sideways, /\.pm-side \{ grid-area: side; display: grid; grid-template-columns: minmax\(0, 1fr\) clamp\(164px, 44%, 210px\);/);
  assert.match(sideways, /\.pm-side > \.pm-hand \{ --pm-hand-fit: height; grid-column: 1; grid-row: 1 \/ -1;/);
  assert.match(sideways, /\.pm-side > \.pm-dock \{ grid-row: 1;[^}]*overflow-y: auto;/, "the action column scrolls rather than cuts");
});

test("the upright dock floor (W1-01) stays off the sideways action column", () => {
  assert.match(css, /@media not \(\(orientation: landscape\) and \(max-height: 520px\)\) \{ \.phone-mat \.pm-dock \{ min-height: 120px; \} \}/);
});

test("a height-bound hand shrinks its cards to fit, never below a readable floor, and never grows them", () => {
  for (const layout of HAND_LAYOUTS) {
    assert.equal(fitCardWidth(layout, 140, null), 140, "upright: untouched");
    assert.equal(fitCardWidth(layout, 140, 1000), 140, "room to spare: untouched");
    const fit = fitCardWidth(layout, 140, 180);
    assert.ok(fit < 140 && fit * 1.4 <= 180, `${layout} fits 180px: ${fit}`);
    assert.equal(fitCardWidth(layout, 140, 40), 72, "the floor");
  }
});

test("sideways the stood card joins the hand's column above the fan, capped by the screen's height (mat-clunky PR 1)", () => {
  const stand = readFileSync(new URL("../../app/mat/phone-stand.css", import.meta.url), "utf8");
  assert.match(stand, /\.phone-mat \.pm-side > \.pm-hand > \.pm-stand \{ --pm-stand-w: min\(30vw, 150px\); position: relative; left: auto; translate: none; order: -1;/);
  assert.match(stand, /\.phone-mat \.pm-side > \.pm-hand > \.pm-stand \.pm-stand-card \{ max-height: 26dvh; overflow: hidden; \}/);
  assert.doesNotMatch(css, /\.pm-side \.pm-stand-(row|card|side)|\.pm-stand-preview/, "W2-14 owns Read and To hand in the dock row");
});

test("a stood card's Read and To hand sit under the answers in the action column, never squeezing them", () => {
  assert.match(sideways, /\.pm-side > \.pm-dock \.pm-dock-row \{ grid-template-columns: 1fr 1fr; grid-template-areas: "answers answers" "read back"; \}/);
  assert.match(sideways, /\.pm-side > \.pm-dock \.pm-dock-row > :nth-child\(2\) \{ grid-area: answers; \}/);
});
