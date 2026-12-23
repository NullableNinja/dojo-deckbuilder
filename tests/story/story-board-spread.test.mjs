// UX-04: neighbouring board spaces closer than one target are nudged apart until their hit areas stop overlapping.
import test from "node:test";
import assert from "node:assert/strict";
import { spreadTargets } from "../../app/story/story-board-spread.ts";

const overlaps = (spots, nudges, width, height, size) => {
  const at = spots.map((spot) => ({ x: spot.x / 100 * width + (nudges.get(spot.id)?.dx ?? 0), y: spot.y / 100 * height + (nudges.get(spot.id)?.dy ?? 0) }));
  let count = 0;
  for (let i = 0; i < at.length; i += 1) for (let j = i + 1; j < at.length; j += 1) if (Math.abs(at[i].x - at[j].x) < size && Math.abs(at[i].y - at[j].y) < size) count += 1;
  return count;
};

test("spaces already a target apart are left where the package put them", () => {
  const spots = [{ id: "a", x: 10, y: 90 }, { id: "b", x: 30, y: 90 }, { id: "c", x: 50, y: 50 }];
  assert.equal(spreadTargets(spots, 336, 597).size, 0);
});

test("a dense bottom row 39px apart at 360 wide comes apart along the row, by a few pixels", () => {
  const width = 336, height = 597;
  const spots = [0, 1, 2, 3, 4, 5].map((index) => ({ id: `t${index}`, x: 10 + index * 11.6, y: 88 + (index % 2) * 1.5 }));
  assert.ok(overlaps(spots, new Map(), width, height, 44) > 0);
  const nudges = spreadTargets(spots, width, height);
  assert.equal(overlaps(spots, nudges, width, height, 44), 0);
  for (const { dx, dy } of nudges.values()) assert.ok(Math.abs(dx) <= 20 && dy === 0, "a row moves sideways only, never far");
});

test("a dense column comes apart vertically", () => {
  const spots = [{ id: "a", x: 8, y: 40 }, { id: "b", x: 8, y: 46 }];
  const nudges = spreadTargets(spots, 336, 597);
  assert.equal(overlaps(spots, nudges, 336, 597, 44), 0);
  assert.ok([...nudges.values()].every(({ dx }) => dx === 0));
});

test("every chapter's board, at 360 and 390 wide: every target wholly on the board and no two overlapping", async () => {
  const { readdirSync, readFileSync, existsSync } = await import("node:fs");
  const root = new URL("../../content/story/packages/", import.meta.url);
  const chapterDirs = readdirSync(root, { withFileTypes: true }).filter((entry) => entry.isDirectory()).flatMap((pkg) => {
    const chapters = new URL(`${pkg.name}/chapters/`, root);
    return existsSync(chapters) ? readdirSync(chapters).map((id) => new URL(`${id}/`, chapters)) : [];
  });
  const boards = chapterDirs.map((dir) => new URL("board.json", dir)).filter((file) => existsSync(file));
  assert.ok(boards.length > 0 && boards.length === chapterDirs.length, `every chapter has a board: found ${boards.length} of ${chapterDirs.length}`);
  const size = 44;
  for (const file of boards) {
    const tiles = JSON.parse(readFileSync(file, "utf8")).tiles;
    for (const [width, height] of [[336, 597], [366, 651]]) {
      const nudges = spreadTargets(tiles, width, height, size);
      const at = tiles.map((tile) => ({ id: tile.id, x: tile.x / 100 * width + (nudges.get(tile.id)?.dx ?? 0), y: tile.y / 100 * height + (nudges.get(tile.id)?.dy ?? 0) }));
      for (const spot of at) {
        assert.ok(spot.x - size / 2 >= 0 && spot.x + size / 2 <= width && spot.y - size / 2 >= 0 && spot.y + size / 2 <= height,
          `${file.pathname.split("/chapters/")[1]} ${spot.id} at ${width}x${height} pokes off the board (${spot.x.toFixed(1)}, ${spot.y.toFixed(1)})`);
      }
      assert.equal(overlaps(tiles, nudges, width, height, size), 0, `${file.pathname.split("/chapters/")[1]} at ${width}x${height} still has overlapping targets`);
    }
  }
});

test("a pair held by an edge parts by moving the free target (ch-029-3's t20 case)", () => {
  const spots = [{ id: "inner", x: 85, y: 50 }, { id: "edge", x: 93, y: 50 }];
  const nudges = spreadTargets(spots, 336, 597);
  const edge = 93 / 100 * 336 + (nudges.get("edge")?.dx ?? 0);
  assert.ok(edge + 22 <= 336, "the edge target never goes past the edge");
  assert.equal(overlaps(spots, nudges, 336, 597, 44), 0);
});
