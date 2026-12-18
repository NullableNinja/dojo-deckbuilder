// Card motion (app/cards/card-motion.ts): which zone change gives which motion, per card instance.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { cardMotionDisabled, diffCardZones, motionFor, sameZones } from "../../app/cards/card-motion.ts";

test("discarding from hand crumples the card", () => {
  const motions = diffCardZones({ hand: ["A", "B"], discard: [] }, { hand: ["A"], discard: ["B"] });
  assert.deepEqual(motions, [{ cardId: "B", copy: 0, from: "hand", to: "discard", motion: "crumple" }]);
});

test("unchanged zones produce no motion", () => {
  assert.deepEqual(diffCardZones({ hand: ["A", "B"], market: ["C"] }, { hand: ["B", "A"], market: ["C"] }), []);
});

test("duplicate copies are tracked separately", () => {
  const motions = diffCardZones({ hand: ["BadHabit", "BadHabit"] }, { hand: ["BadHabit"], discard: ["BadHabit"] });
  assert.equal(motions.length, 1);
  assert.equal(motions[0].motion, "crumple");
});

test("drawn cards slide in; cards leaving the screen still report", () => {
  const motions = diffCardZones({ deck: ["A"], hand: [] }, { deck: [], hand: ["A"] });
  assert.equal(motions[0].motion, "draw");
  const drawnFromHidden = diffCardZones({ hand: [] }, { hand: ["Z"] });
  assert.deepEqual(drawnFromHidden[0], { cardId: "Z", copy: 0, from: null, to: "hand", motion: "draw" });
});

test("motion names cover reveal, restock and destroy", () => {
  assert.equal(motionFor("hand", "playArea"), "fold-in");
  assert.equal(motionFor(null, "filing"), "fold-in");
  assert.equal(motionFor(null, "market"), "restock");
  assert.equal(motionFor("playArea", "destroyed"), "destroy");
  assert.equal(motionFor("discard", "deck"), "move");
  assert.equal(motionFor("discard", "hand"), "draw");
});

test("in-game Motion off or reduced disables card motion", () => {
  assert.equal(cardMotionDisabled("off"), true);
  assert.equal(cardMotionDisabled("reduced"), true);
  assert.equal(cardMotionDisabled("full"), false);
});

test("sameZones: the same cards in the same order in every zone; a missing zone reads as empty", () => {
  assert.equal(sameZones({ hand: ["A", "B"], market: ["C"] }, { hand: ["A", "B"], market: ["C"] }), true);
  assert.equal(sameZones({ hand: [], discard: ["A"] }, { discard: ["A"] }), true);
  assert.equal(sameZones({ hand: ["A", "B"] }, { hand: ["A"] }), false, "a card left");
  assert.equal(sameZones({ hand: ["A"] }, { hand: ["A"], playArea: ["B"] }), false, "a card arrived");
  // A reorder moves no card between zones, but cards sit somewhere new, so it is a change worth measuring.
  assert.equal(sameZones({ hand: ["A", "B"] }, { hand: ["B", "A"] }), false);
  assert.deepEqual(diffCardZones({ hand: ["A", "B"] }, { hand: ["B", "A"] }), [], "and it plays no motion");
});

test("the motion hook skips its diff and its layout read when no zone changed (a render must not force a layout)", () => {
  const hook = readFileSync("app/cards/use-card-motion.ts", "utf8");
  const effect = hook.slice(hook.indexOf("useLayoutEffect(() => {"));
  const skip = effect.indexOf("sameZones(previous.current, snapshot)) return;");
  assert.ok(skip > 0, "the effect returns early on an unchanged snapshot");
  assert.ok(skip < effect.indexOf("measure(container)") && skip < effect.indexOf("diffCardZones("), "before it diffs or measures");
});
