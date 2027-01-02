// Shape-coded board spaces (lead, Jan 2; app/story/space-shapes.tsx): every Story space kind the lead named reads by its
// outline before its colour or glyph, from one shared definition with no per-space IDs. Colour stays a second cue (never
// green), and the board's legend and the spaces' screen-reader names are unchanged.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import "../helpers/tsx-hooks.mjs";

const { SHAPED_KINDS, spaceOutline } = await import("../../app/story/space-shapes.tsx");
const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
// The nine kinds the lead named, as the engine names them: fight, elite, boss, event, shop, rest, treasure, story, fork.
const NAMED = ["bout", "elite", "boss-gate", "event", "shop", "rest", "treasure", "story", "crossroads"];

test("the nine named kinds each have a silhouette of their own, all different", () => {
  assert.deepEqual([...SHAPED_KINDS].sort(), [...NAMED].sort());
  const outlines = NAMED.map(spaceOutline);
  assert.equal(new Set(outlines).size, NAMED.length, "no two kinds share an outline");
  for (const kind of NAMED) assert.match(spaceOutline(kind), /^M[\d. ]+/, `${kind}: a path in the 40 x 40 box`);
});

test("every other kind keeps the plain round space", () => {
  for (const kind of ["start", "training", "hazard", "witness", "shortcut", "door", "key", "carbon", "some-new-kind"]) assert.equal(spaceOutline(kind), spaceOutline("bout"), kind);
});

test("one shared definition, no per-space IDs", () => {
  const module = read("app/story/space-shapes.tsx");
  assert.doesNotMatch(module, /\b(t\d\d|a\d|ch-\d{3}|DDB-)/, "no tile, chapter or fighter ids");
  const board = read("app/story/story-board.tsx");
  assert.match(board, /<SpaceShape kind=\{space\.kind\} \/>\s*<SpaceGlyph kind=\{space\.kind\} \/>/, "the board draws the kind's cut-out under its glyph");
  const css = read("app/story/story.css");
  assert.doesNotMatch(css, /\.saga-space[^{]*::before/, "the old round ::before is gone: the outline is the shape");
});

test("colour stays a second cue: the ink per kind is unchanged and never green", () => {
  const css = read("app/story/story.css");
  const start = css.indexOf(".saga-space-shape {");
  const block = css.slice(start, css.indexOf("/* The board is the record", start)).replace(/\/\*[\s\S]*?\*\//g, "");
  assert.doesNotMatch(block, /green|--pf-guard|--pf-safe/i);
  assert.match(css, /\.saga-space\.is-event \{ --space-ink: var\(--pf-violet\); \}/);
  assert.match(css, /\.saga-space:is\(\.is-bout, \.is-elite, \.is-boss-gate\) \{ --space-ink: var\(--pf-action-text\); \}/);
});

test("the legend and the spaces' screen-reader names are unchanged", () => {
  const sheet = read("app/story/story-sheet.tsx");
  assert.match(sheet, /<summary><b>Map legend<\/b><\/summary>\s*<p className="saga-note">A dotted brass ring marks a board-bonus space:/);
  const board = read("app/story/story-board.tsx");
  assert.match(board, /<button type="button" aria-label=\{label\} onClick=\{\(\) => onSpace\?\.\(space\.id\)\}/);
  assert.match(read("app/story/space-shapes.tsx"), /<svg className="saga-space-shape" viewBox="0 0 40 40" aria-hidden="true" focusable="false">/, "the shape is never announced");
});
