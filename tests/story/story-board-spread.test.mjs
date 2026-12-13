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
