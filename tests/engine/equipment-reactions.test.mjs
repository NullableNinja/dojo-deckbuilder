// Attack zones and choice plumbing in the shared engine, on the Second Printing engine (rules: The Reaction Window;
// glossary: Ready, Anytime). Fixtures pick cards by canonical properties, never by name or ID. (The First Printing's
// Reaction Item, Consumable and Equipment card cases went with the printing, cut-over M12; the Second Printing's own
// items are covered by tests/engine/game.test.mjs.)
import assert from "node:assert/strict";
import test from "node:test";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { SecondPrintingGame } from "../../engine/game.mjs";
import { randomLegalPolicy } from "../../engine/bots/policies.mjs";
import { difficultyPolicy } from "../../engine/bots/difficulty.mjs";

// The plain printed starters (the canonical rule the Kata Problems deal) for hand-built positions; whole games deal
// the Second Printing's own starters.
const data = await loadSecondPrintingGameData({ starters: "canonical" });
const playData = await loadSecondPrintingGameData();
const starter = (type, zone) => data.cards.find((card) => card.cardType === "Starter" && card.details?.Type === type && card.zone === zone);
const highAttack = starter("Attack", "High");

/** A two-player game at player 0's Yell with chosen hands and neutral combat stats. */
function yellWith(attackerHand, defenderHand, { seed = 5, definition = null } = {}) {
  const game = new SecondPrintingGame(definition ? { ...data, definition } : data, { seed, mode: "standard-clash", players: 2 });
  advanceTo(game, "Yell", 0);
  game.currentLocation = null;
  for (const [player, hand] of [[game.players[0], attackerHand], [game.players[1], defenderHand]]) {
    player.hand = hand.map((card) => game.cardInstance(card));
    Object.assign(player, { atk: 0, def: 2, tempo: false, nextAttackPower: 0, nextAttackFlow: false, statuses: [], equipment: [], exhaustedEquipment: [], hp: 20, maxHp: 20, reversalUsedThisRound: false, focus: 0 });
  }
  return { game, attacker: game.players[0], defender: game.players[1] };
}

function advanceTo(game, phase, playerId, guard = 400) {
  for (let step = 0; step < guard; step += 1) {
    game.advanceAutomaticEvents();
    if (game.pendingChoice) { game.resolveChoice(game.defaultChoice()); continue; }
    if (game.phase === phase && game.activePlayer === playerId) return;
    game.applyAction(game.phase === "Hide" ? { type: "hide", playerId: game.activePlayer } : { type: "pass", playerId: game.activePlayer });
  }
  throw new Error(`never reached ${phase} for player ${playerId}`);
}

const declare = (game, card, extra = {}) => game.applyAction({ type: "play-attack", playerId: 0, cardId: card.instanceId, targetId: 1, ...extra });

test("fixtures exist", () => {
  assert.ok(highAttack);
});

test("play-attack checks the zone against the card's printed zones and zone grants", () => {
  const { game, attacker } = yellWith([highAttack, highAttack], []);
  assert.equal(declare(game, attacker.hand[0], { zone: "Low" }), false);
  assert.equal(game.pendingChoice, null);
  attacker.nextAttackAnyZone = true;
  assert.ok(declare(game, attacker.hand[0], { zone: "Low" }));
  assert.equal(game.pendingChoice.zone, "Low");
  assert.equal(attacker.nextAttackAnyZone, false);

  // "The attacker's next Attack this round must use that zone if able."
  const forced = yellWith([highAttack], []);
  forced.attacker.nextAttackAnyZone = true;
  forced.game.addStatus(forced.attacker, { action: "forcedAttackZone", value: "Mid", duration: "endOfRound" });
  assert.equal(declare(forced.game, forced.attacker.hand[0], { zone: "High" }), false);
  assert.ok(declare(forced.game, forced.attacker.hand[0]));
  assert.equal(forced.game.pendingChoice.zone, "Mid");
});

test("random legal play never offers an option the engine refuses and keeps every card in one place", () => {
  const characters = playData.cards.filter((card) => card.cardType === "Character");
  for (let seed = 1; seed <= 60; seed += 1) {
    const game = new SecondPrintingGame(playData, { seed, characters: [characters[seed % characters.length], characters[(seed * 7 + 3) % characters.length]] });
    const result = game.run({ policy: randomLegalPolicy, maxSteps: 60000 });
    assert.deepEqual(result.invariantFailures, [], `seed ${seed}`);
  }
});

test("difficulty policies keep choosing legal decisions with the new windows", () => {
  for (const level of ["student", "certified"]) {
    for (let seed = 1; seed <= 6; seed += 1) {
      const result = new SecondPrintingGame(playData, { seed }).run({ policy: difficultyPolicy(level), maxSteps: 60000 });
      assert.ok(result.winner !== null);
    }
  }
});
