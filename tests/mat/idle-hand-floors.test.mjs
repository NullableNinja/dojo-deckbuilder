// The idle hand's tap-area ratchet (scripts/check/idle-hand-floors.mjs; docs/decisions/landscape-idle-hand.md, LIH-B3):
// a case measured below its floor fails, a floor is only ever raised, and the checked-in floors cover every held case.
import test from "node:test";
import assert from "node:assert/strict";
import { BAR_SIZES, HAND_SIZES, RATCHET_SIZES, caseName, floorProblems, raisedFloors, readFloors } from "../../scripts/check/idle-hand-floors.mjs";

const floors = { "740x360, 7 cards": 1460, "360x800, 7 cards": 1436 };

test("a case measured below its floor fails; at or above it passes", () => {
  assert.deepEqual(floorProblems({ "740x360, 7 cards": 1460, "360x800, 7 cards": 1500 }, floors), []);
  const problems = floorProblems({ "740x360, 7 cards": 1459, "360x800, 7 cards": 1436 }, floors);
  assert.equal(problems.length, 1);
  assert.match(problems[0], /^740x360, 7 cards: a card keeps only 1459px² to tap, below its floor of 1460px²/);
});

test("a case with no floor recorded fails rather than passing unheld", () => {
  assert.match(floorProblems({ "740x360, 6 cards": 9999 }, floors)[0], /no floor recorded/);
});

test("raising the floors never lowers one, and records a new case at its minimum", () => {
  const raised = raisedFloors(floors, { "740x360, 7 cards": 1400, "360x800, 7 cards": 1600, "390x844, 7 cards": 1864 });
  assert.equal(raised["740x360, 7 cards"], 1460, "a worse run leaves the floor where it was");
  assert.equal(raised["360x800, 7 cards"], 1600, "a better run raises it");
  assert.equal(raised["390x844, 7 cards"], 1864);
});

test("the checked-in floors hold every ratchet case, and no case the 1936px² bar already covers", () => {
  const recorded = readFloors();
  for (const [width, height] of RATCHET_SIZES) for (const cards of HAND_SIZES) assert.ok(Number.isFinite(recorded[caseName(width, height, cards)]), caseName(width, height, cards));
  for (const [width, height] of BAR_SIZES) assert.ok(!Object.keys(recorded).some((name) => name.startsWith(`${width}x${height},`)), `${width}x${height} is held to the bar, not a floor`);
  assert.equal(Object.keys(recorded).length, RATCHET_SIZES.length * HAND_SIZES.length);
});
