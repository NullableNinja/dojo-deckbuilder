// The Second Printing engine refuses moves it should not take: actions after the match is decided, and actions from a
// seat that does not exist. A running game with a queued choice can still be copied for previews and look-ahead.
import test from "node:test";
import assert from "node:assert/strict";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { createSecondPrintingModeGame } from "../../engine/game-factory.mjs";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";
import { cloneGame } from "../../engine/game-clone.mjs";

const data = await loadSecondPrintingGameData();
const fighters = data.cards.filter((card) => card.cardType === "Character");
const fighterFor = (seed, seat) => fighters[(seed * (7 + seat * 4) + seat * 3) % fighters.length];
const quickDuel = (seed) => createSecondPrintingModeGame(data, { seed, characters: [fighterFor(seed, 0), fighterFor(seed, 1)] });

/** Every Location and Learned Combo move a player could try once the match is over. */
function postGameMoves(game) {
  const player = game.players[game.activePlayer];
  const combos = game.knownCombos(player).map((combo) => ({ type: "activate-combo", playerId: player.id, cardId: combo.instanceId }));
  const location = game.currentLocation ? [{ type: "use-location", playerId: player.id, cardId: game.currentLocation.instanceId }] : [];
  const gear = player.equipment.map((card) => ({ type: "activate-equipment", playerId: player.id, cardId: card.instanceId }));
  return [...combos, ...location, ...gear];
}

// Seeds 23 (a payable Combo) and 35 (a usable Location) end by knockout during the winner's own Yell.
for (const seed of [23, 35]) {
  test(`a finished Quick Duel (seed ${seed}) offers and accepts no further moves`, () => {
    const game = quickDuel(seed);
    game.run({ policy: difficultyPolicy("certified"), maxSteps: 100000 });
    assert.notEqual(game.winner, null);
    for (const player of game.players) assert.deepEqual(game.getLegalActions(player.id), []);
    const events = game.events.length;
    const momentum = game.players.map((player) => game.momentum(player));
    const destroyed = game.players.map((player) => player.destroyed.length);
    const moves = postGameMoves(game);
    assert.ok(moves.length > 0);
    for (const move of moves) assert.equal(game.applyAction(move), false, move.type);
    assert.equal(game.events.length, events);
    assert.deepEqual(game.players.map((player) => game.momentum(player)), momentum);
    assert.deepEqual(game.players.map((player) => player.destroyed.length), destroyed);
  });
}

test("an action from a seat that does not exist is refused, not thrown", () => {
  const game = quickDuel(1);
  game.advanceAutomaticEvents();
  game.applyAction({ type: "pass", playerId: 0 });
  assert.equal(game.phase, "Yell");
  for (const type of ["activate-combo", "activate-equipment", "use-location", "answer-combo-offer"]) {
    assert.equal(game.applyAction({ type, playerId: 7, cardId: "x" }), false, type);
  }
  assert.deepEqual(game.getLegalActions(7), []);
});

test("a game with a Fighter choice and a discard queued behind the pending choice can be copied", () => {
  const game = quickDuel(1);
  game.advanceAutomaticEvents();
  const player = game.players[0];
  const pending = { kind: "structured", playerId: 0, options: [{ id: "a", label: "A" }, { id: "b", label: "B" }] };
  game.pendingChoice = pending;
  const options = [{ id: "x", label: "X" }, { id: "y", label: "Y" }];
  game.offerCharacterChoice(player, "test.queuedChoice", options);
  game.drawThenDiscard(player, 1, 1);
  assert.equal(game.choiceQueue.length, 2);

  const copy = cloneGame(game);
  copy.pendingChoice = null;
  copy.presentQueuedChoice();
  assert.equal(copy.pendingChoice.characterAbility, "test.queuedChoice");
  assert.deepEqual(copy.pendingChoice.options, options);
  copy.pendingChoice = null;
  copy.presentQueuedChoice();
  assert.equal(copy.pendingChoice.movement, "discard");
  assert.equal(copy.pendingChoice.playerId, 0);
  // The copy's queue answered into the copy: the real table still waits on its own choice with both entries queued.
  assert.equal(game.pendingChoice, pending);
  assert.equal(game.choiceQueue.length, 2);
});
