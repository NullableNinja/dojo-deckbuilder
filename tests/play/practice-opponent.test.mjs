// Lane 45 call: a practice match's opponent comes from the match's own seed (the engine's seeded Rng), never from
// Math.random, so the same seed always deals the same opponent and a match is its setup + decisions.
import test from "node:test";
import assert from "node:assert/strict";
import { practiceOpponent } from "../../app/play/practice-opponent.ts";

const roster = ["a", "b", "c", "d", "e"];

test("the seed decides the opponent: the same seed, the same opponent; never the player's own fighter", () => {
  for (let seed = 1; seed <= 200; seed += 1) {
    const opponent = practiceOpponent(roster, "c", seed);
    assert.notEqual(opponent, "c");
    assert.equal(practiceOpponent(roster, "c", seed), opponent);
  }
  const seen = new Set(Array.from({ length: 200 }, (_, index) => practiceOpponent(roster, "c", index + 1)));
  assert.deepEqual([...seen].sort(), ["a", "b", "d", "e"], "every other fighter can come up");
});

test("a rematch keeps the previous opponent when it is still a valid one", () => {
  assert.equal(practiceOpponent(roster, "c", 7, "e"), "e");
  assert.notEqual(practiceOpponent(roster, "c", 7, "c"), "c", "your own fighter is never a rematch");
});
