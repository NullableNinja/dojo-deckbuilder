// The scene reveal on the mat says "Scene change" and "Leaving <old scene>" when the Location changes mid-match, and
// "Opening scene" only at the start. The replaced Location has already left the table when the reveal is set up, so
// its name is read from the session's catalog (app/mat/session-card-name.ts sceneChangeOf).
import assert from "node:assert/strict";
import test from "node:test";
import { EngineSession } from "../../app/mat/engine-session.ts";

const { sceneChangeOf, sessionCard, tableCardName } = await import("../../app/mat/session-card-name.ts");

const session = new EngineSession({ mode: "quick-duel", seed: 1, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-005"], humanSeats: [0], rulesVersion: "t", difficulty: "certified" });
const game = session.game;
const before = game.currentLocation.catalogId;
/** The table just after the scene changed: the next Location is in play and the old one has left the table. */
const moved = { ...game, currentLocation: game.locationDeck[0] };

test("a scene change names the scene it leaves", () => {
  assert.notEqual(moved.currentLocation.catalogId, before);
  assert.deepEqual(sceneChangeOf(moved, before), { opening: false, leaving: sessionCard(game, before).name });
  assert.equal(sceneChangeOf(moved, before).leaving, game.currentLocation.name);
});

test("the cause, pinned: the table no longer holds the scene that left it", () => {
  assert.equal(tableCardName(moved, before), null);
});

test("the opening scene is an opening", () => {
  assert.deepEqual(sceneChangeOf(game, null), { opening: true, leaving: null });
});

test("a change is never an opening, even when the old scene's name is unknown", () => {
  assert.deepEqual(sceneChangeOf({ data: { byId: new Map() } }, "DDB-LOC-NOPE"), { opening: false, leaving: null });
});
