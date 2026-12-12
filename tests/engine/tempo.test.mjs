// Tempo (owner decision: Speed & Tempo study Option C; engine/tempo.mjs, content/dojo-game.json turn.tempo): whoever
// goes first this round holds Tempo, +1 or +2 at a Speed lead of 2; a tie alternates the first seat; a Boss never
// holds it; a Location's raise stacks on top. Fixtures pick fighters by printed stats, never by name or id.
import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { SecondPrintingGame } from "../../engine/game.mjs";
import { tempoBonus, tempoRule, tempoRuleProblems } from "../../engine/tempo.mjs";

const data = await loadSecondPrintingGameData({ starters: "canonical" });
const fighters = data.cards.filter((card) => card.cardType === "Character");
const withSpeed = (speed) => fighters.find((card) => Number(card.stats?.Speed) === speed);
const starterAttack = data.cards.find((card) => card.cardType === "Starter" && card.details?.Type === "Attack");
const rule = tempoRule(data.definition);

// Without Locations: a Second Printing scene reveal may change Speed or stop Honor on a choice before the order locks.
function atHonor(characters, seed = 3) {
  const game = new SecondPrintingGame(data, { seed, mode: "standard-clash", players: 2, characters, table: { locations: false } });
  game.advanceAutomaticEvents();
  return game;
}

test("the rule is data: acts-first, ties alternate, +1 growing to +2 at a Speed lead of 2, no Boss", () => {
  assert.equal(rule.holder, "acts-first");
  assert.equal(rule.tieBreak, "alternate");
  assert.deepEqual([0, 1, 2, 3, -1].map((lead) => tempoBonus(rule, "attack", lead)), [1, 1, 2, 2, 1]);
  assert.deepEqual([0, 2].map((lead) => tempoBonus(rule, "guard", lead)), [1, 2]);
  assert.deepEqual(tempoRuleProblems(data.definition), []);
  assert.equal(data.definition.turn.tempo.bosses, false);
  assert.ok(tempoRuleProblems({ turn: { tempo: { holder: "loudest" } } }).length > 0, "an unknown holder is refused");
  const second = JSON.parse(readFileSync(new URL("../../content/editions/second-printing/runtime.json", import.meta.url), "utf8")).tempo;
  const { $comment: _first, ...first } = data.definition.turn.tempo;
  assert.deepEqual(second, first, "the Second Printing declares its own block, the same rule today");
});

test("only the fighter who goes first holds Tempo, and the mat's reason is the Speeds Honor read", () => {
  const game = atHonor([withSpeed(3), withSpeed(4)]);
  assert.deepEqual(game.turnOrder, [1, 0]);
  assert.deepEqual(game.turnOrderSpeeds, { 0: 3, 1: 4 });
  assert.deepEqual(game.players.map((player) => player.tempo), [false, true]);
  assert.ok(game.hasTempoAdvantage(game.players[1], game.players[0]));
  assert.ok(!game.hasTempoAdvantage(game.players[0], game.players[1]));
  assert.equal(game.tempoAmount(game.players[1], game.players[0]), 1);
});

test("a Speed lead of 2 makes Tempo +2 on the strike breakdown", () => {
  const slow = { ...withSpeed(3), stats: { ...withSpeed(3).stats, Speed: "2" } };
  const game = atHonor([withSpeed(4), slow]);
  assert.equal(game.turnOrder[0], 0);
  assert.equal(game.tempoAmount(game.players[0], game.players[1]), 2);
  while (!(game.phase === "Yell" && game.activePlayer === 0)) { if (game.pendingChoice) game.resolveChoice(game.defaultChoice()); else game.applyAction({ type: "pass", playerId: game.activePlayer }); }
  const attacker = game.players[0];
  attacker.hand = [game.cardInstance(starterAttack)];
  game.players[1].hand = [];
  assert.ok(game.applyAction({ type: "play-attack", playerId: 0, cardId: attacker.hand[0].instanceId, targetId: 1 }));
  while (game.pendingChoice) game.resolveChoice({ optionId: "pass" });
  const tempo = game.events.findLast((event) => event.type === "attack").breakdown.attackParts.find((part) => part.label === "Tempo");
  assert.equal(tempo.value, 2);
  assert.equal(attacker.tempo, false, "spent once for the round");
});

test("on a Speed tie the first seat alternates round by round, so somebody holds Tempo every round", () => {
  const game = atHonor([withSpeed(3), withSpeed(3)]);
  const firsts = [];
  for (let round = 0; round < 4; round += 1) {
    firsts.push(game.turnOrder[0]);
    assert.equal(game.players.filter((player) => player.tempo).length, 1, `round ${game.round}: exactly one holder`);
    const now = game.round;
    for (let step = 0; step < 400 && game.round === now && game.winner === null; step += 1) { if (game.pendingChoice) game.resolveChoice(game.defaultChoice()); else game.applyAction({ type: "pass", playerId: game.activePlayer }); }
    game.advanceAutomaticEvents();
  }
  assert.deepEqual(firsts, [0, 1, 0, 1]);
});

test("a raise from a card or Location stacks on top of Tempo's size", () => {
  const slow = { ...withSpeed(3), stats: { ...withSpeed(3).stats, Speed: "2" } };
  const game = atHonor([withSpeed(4), slow]);
  game.attackTempoSpent = () => 1; // what a Location's "Tempo gives +2 instead of +1" hears (engine/game.mjs)
  while (!(game.phase === "Yell" && game.activePlayer === 0)) { if (game.pendingChoice) game.resolveChoice(game.defaultChoice()); else game.applyAction({ type: "pass", playerId: game.activePlayer }); }
  const attacker = game.players[0];
  attacker.hand = [game.cardInstance(starterAttack)];
  game.players[1].hand = [];
  assert.ok(game.applyAction({ type: "play-attack", playerId: 0, cardId: attacker.hand[0].instanceId, targetId: 1 }));
  while (game.pendingChoice) game.resolveChoice({ optionId: "pass" });
  assert.equal(game.events.findLast((event) => event.type === "attack").breakdown.attackParts.find((part) => part.label === "Tempo").value, 3);
});

test("the Tempo Field setting off: nobody holds Tempo, Speed still decides who goes first", () => {
  const game = new SecondPrintingGame(data, { seed: 3, mode: "standard-clash", players: 2, characters: [withSpeed(3), withSpeed(4)], table: { tempo: false, locations: false } });
  game.advanceAutomaticEvents();
  assert.deepEqual(game.turnOrder, [1, 0]);
  assert.ok(game.players.every((player) => !player.tempo));
});
