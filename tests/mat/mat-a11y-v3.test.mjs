// The mat's V3 accessibility sweep (dark theme, both motion settings): what a screen reader gets while the mat animates.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { tableMatSource } from "../helpers/mat-source.mjs";

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");

test("the combat cue's fading words are decoration: the layer is hidden, and the same words reach a polite live region", () => {
  const table = tableMatSource();
  const layer = table.slice(table.indexOf('<div className="playtest-vfx-layer"'), table.indexOf('<div className="playtest-vfx-announcer"'));
  assert.match(layer, /^<div className="playtest-vfx-layer" aria-hidden="true">/, "the cue layer is hidden from assistive tech");
  assert.match(layer, /<strong>\{vfx\.cue\}<\/strong><small>\{vfx\.announcement\}<\/small>/, "the cue's small words are the announcement");
  assert.match(table, /<div className="playtest-vfx-announcer" role="status" aria-live="polite">\{vfx\.announcement\}<\/div>/);
});

test("the scene reveal keeps its one control tabbable while it flies away, so the scrolling overlay never holds nothing focusable", () => {
  const reveal = read("app/story/scene-reveal.tsx");
  assert.match(reveal, /className="scene-reveal-dismiss" onClick=\{dismiss\} aria-disabled=\{leaving \|\| undefined\}>/);
  assert.doesNotMatch(reveal, /disabled=\{leaving\}/, "a disabled button drops focus and leaves the overlay without a tab stop");
  assert.match(reveal, /if \(leavingRef\.current\) return;/, "a second press while leaving does nothing");
});
