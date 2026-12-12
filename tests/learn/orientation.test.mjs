// Orientation Day: the guided first match. Its table comes from the first-match tour file (the spotlight tour teaches
// it; tests/learn/first-match-tour.test.mjs plays it), and the tutorial seed really gives the player the first move with
// Attacks and Defenses in hand.
import test from "node:test";
import assert from "node:assert/strict";
import { ORIENTATION, orientationSetup } from "../../app/learn/orientation.ts";
import { FIRST_MATCH } from "../../app/learn/tour/first-match.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { eventAllowsAuto } from "../../app/result/match-events.ts";

test("Orientation Day's match is the tour file's match block", () => {
  assert.equal(ORIENTATION.fighterId, FIRST_MATCH.fighterId);
  assert.equal(ORIENTATION.opponentId, FIRST_MATCH.opponent.catalogId);
  assert.equal(ORIENTATION.seed, FIRST_MATCH.seed);
  assert.deepEqual(ORIENTATION.table, FIRST_MATCH.table);
  const { characterCards, position } = orientationSetup();
  assert.equal(characterCards[0].catalogId, ORIENTATION.opponentId);
  assert.equal(position.seats[1].hp, FIRST_MATCH.opponent.hp);
  assert.equal(eventAllowsAuto("orientation"), false, "decision 249: Orientation Day has no Auto");
});

test("the tutorial seed gives the player the first move with Attacks and Defenses", () => {
  EngineSession.cardPoolSource = () => null;
  const session = new EngineSession({ mode: "quick-duel", seed: ORIENTATION.seed, fighters: [ORIENTATION.fighterId, ORIENTATION.opponentId], humanSeats: [0], rulesVersion: "test", table: ORIENTATION.table, difficulty: ORIENTATION.difficulty, event: { kind: "orientation" }, ...orientationSetup() });
  const num = (value) => Number.parseInt(String(value ?? 0), 10) || 0;
  assert.equal(session.game.activePlayer, 0);
  const hand = session.game.players[0].hand;
  assert.ok(hand.filter((card) => num(card.stats?.["Attack Power"]) > 0).length >= 2);
  assert.ok(hand.filter((card) => num(card.stats?.Guard) > 0).length >= 2);
  const restored = EngineSession.restore(session.save());
  assert.equal(restored.game.players[1].character.name, "Crash Test Dummy", "the Dummy rides in the save, so a resumed match rebuilds it");
});
