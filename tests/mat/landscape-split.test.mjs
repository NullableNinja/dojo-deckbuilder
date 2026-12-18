// Sideways phone mat (W2-01): the play field and the hand-and-actions side are two stacks that size apart, so the action
// row never stretches your strip and the arena keeps the height; upright nothing moves. The hand's cards fit its height.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fitCardWidth, HAND_LAYOUTS } from "../../app/mat/hand-layouts.ts";

const css = readFileSync(new URL("../../app/mat/phone-mat.css", import.meta.url), "utf8");
const tsx = readFileSync(new URL("../../app/mat/phone-mat.tsx", import.meta.url), "utf8");
const sideways = css.slice(css.indexOf("@media (orientation: landscape) and (max-height: 520px) {\n  /* Sideways (W2-01)"));

test("the field holds briefing to your strip, the side holds the hand and the dock", () => {
  const field = tsx.slice(tsx.indexOf('<div className="pm-field">'), tsx.indexOf('<div className="pm-side">'));
  const side = tsx.slice(tsx.indexOf('<div className="pm-side">'), tsx.indexOf("<PhoneStatGlossary"));
  for (const part of ["pm-briefing", 'side="ai"', "<PhoneArena", 'side="player"']) assert.ok(field.includes(part), part);
  for (const part of ["<PhoneHandFan", "<PhoneDock", "pm-dock--auto"]) assert.ok(side.includes(part), part);
});

test("upright the two boxes vanish into the mat's grid; sideways they are the grid's two columns", () => {
  assert.match(css, /\.phone-mat :is\(\.pm-field, \.pm-side\) \{ display: contents; \}/);
  assert.ok(sideways.length > 0, "the sideways block exists");
  assert.match(sideways, /grid-template-areas: "top top" "field side"/);
  assert.match(sideways, /\.pm-field > \.pm-arena \{ flex: 1 1 0; min-height: 0; \}/);
  assert.match(sideways, /\.pm-side > \.pm-hand \{ --pm-hand-fit: height;/);
});

test("the upright dock floor (W1-01) stays off the sideways dock, which keeps its own", () => {
  assert.match(css, /@media not \(\(orientation: landscape\) and \(max-height: 520px\)\) \{ \.phone-mat \.pm-dock \{ min-height: 120px; \} \}/);
  assert.match(sideways, /\.phone-mat \.pm-dock \{[^}]*min-height: 100px/);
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
