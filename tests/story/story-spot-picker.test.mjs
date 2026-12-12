// The board spot picker (SM2-245): a dev-only page that places a chapter's spaces on delivered art and exports
// board.json. Its arithmetic is pure and tested here; the page is never part of a production build.
import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { boardFile, crowded, nudge, percentAt } from "../../app/labs/spot-picker-model.ts";
import { demoEnv, demoRaw } from "../helpers/story-fixtures.mjs";
import { checkPackage } from "../../engine/story/package-check.mjs";
import { loadRefs } from "../../scripts/lib/story-package-fs.mjs";

test("a pointer on the art is a board percentage, kept on the board, to one decimal", () => {
  const rect = { left: 10, top: 20, width: 200, height: 400 };
  assert.deepEqual(percentAt(rect, 110, 220), { x: 50, y: 50 });
  assert.deepEqual(percentAt(rect, 0, 1000), { x: 0, y: 100 });
  assert.deepEqual(percentAt(rect, 10 + 200 / 3, 20), { x: 33.3, y: 0 });
  assert.deepEqual(nudge({ x: 99.8, y: 0.2 }, 0.5, -0.5), { x: 100, y: 0 });
  assert.deepEqual(nudge({ x: 10, y: 10 }, 2, 0.5), { x: 12, y: 10.5 });
});

test("spaces closer than one tap target on a phone are flagged", () => {
  assert.deepEqual(crowded({ a: { x: 10, y: 10 }, b: { x: 15, y: 10 }, c: { x: 60, y: 60 } }), [["a", "b"]]);
  assert.deepEqual(crowded({ a: { x: 10, y: 10 }, b: { x: 10, y: 20 } }), [], "10% down a portrait board is 16% across");
});

test("the exported board.json is the package's board with the new spots, valid for story:check", () => {
  const env = demoEnv();
  const chapter = [...env.pkg.chapters.values()].find((entry) => entry.board);
  const board = chapter.board;
  const first = [...board.tiles.keys()][0];
  const file = boardFile(board, { [first]: { x: 12.5, y: 40 } }, "boards/test-art");
  const raw = demoRaw();
  const original = raw.chapters.find((entry) => entry.chapter.id === chapter.id).board;
  assert.deepEqual(Object.keys(file), Object.keys(original), "same keys, same order");
  assert.equal(file.art, "boards/test-art");
  assert.deepEqual(file.tiles[0], { ...original.tiles[0], x: 12.5, y: 40 });
  assert.deepEqual(file.tiles.slice(1), original.tiles.slice(1));
  assert.deepEqual(file.edges, original.edges);
  const { art: _art, ...withoutArt } = JSON.parse(JSON.stringify(file));
  raw.chapters.find((entry) => entry.chapter.id === chapter.id).board = { ...withoutArt, art: original.art };
  assert.deepEqual(checkPackage(raw, loadRefs(".")).errors, []);
});

test("the spot picker is dev only: its page exists, is not indexed, and no production build includes it", () => {
  assert.ok(existsSync("spot-picker.html"));
  assert.match(readFileSync("spot-picker.html", "utf8"), /noindex/);
  const config = readFileSync("vite.config.ts", "utf8");
  assert.match(config, /input: mode === "offline" \? undefined : \{ main: "index.html" \}/);
  assert.ok(!config.includes("spot-picker"));
  for (const file of ["app/main.tsx", "app/App.tsx", "index.html"].filter(existsSync)) assert.ok(!readFileSync(file, "utf8").includes("spot-picker"), file);
});
