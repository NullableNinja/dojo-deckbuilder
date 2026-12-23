// Tiebreakers from the rulebook (ch 16, Sudden-Death Tiebreaker) and the Boss Speed-tie rule (ch 14, Boss Turn), read
// from the rules data: tied players reveal the top card of their deck, highest Focus Cost wins, repeat as needed and
// reshuffle when necessary; a player wins a Speed tie against a Boss while `combat.playerWinsBossSpeedTies` says so.
import test from "node:test";
import assert from "node:assert/strict";
import { loadSecondPrintingGameData } from "../../engine/rules-loader.mjs";
import { SecondPrintingBossGame } from "../../engine/bosses/boss-game.mjs";
import { quickDuel } from "../fixtures/game.mjs";

const data = await loadSecondPrintingGameData();
const marketCard = (fpCost) => data.cards.find((card) => card.cardType !== "Character" && Number(card.fpCost) === fpCost);
let nextInstance = 0;
const copy = (fpCost) => ({ ...marketCard(fpCost), instanceId: `tiebreak-test#${(nextInstance += 1)}` });

/** A Quick Duel whose two fighters tie on every tiebreaker before Sudden Death, with these decks (last = top). */
function tiedDuel(decks, discards = [[], []]) {
  const game = quickDuel({ seed: 5 });
  assert.equal(game.mode.tiebreakers.at(-1), "suddenDeath");
  game.players.forEach((player, seat) => {
    Object.assign(player, { hp: 10, beltIndex: 0, xp: 3, deck: decks[seat].map(copy), discard: discards[seat].map(copy) });
  });
  return game;
}

test("Sudden Death reveals the top card of each deck: highest Focus Cost wins", () => {
  // Seat 0's top card costs 0 under three 5s; seat 1's top card costs 2 under three 1s.
  for (let trial = 0; trial < 8; trial += 1) {
    const game = tiedDuel([[5, 5, 5, 0], [1, 1, 1, 2]]);
    for (let skip = 0; skip < trial; skip += 1) game.rng.next();
    assert.equal(game.rankByTiebreakers(game.players).id, 1);
  }
});

test("Sudden Death repeats with the next card when the reveals tie", () => {
  for (let trial = 0; trial < 8; trial += 1) {
    const game = tiedDuel([[0, 0, 4, 2], [5, 5, 1, 2]]);
    for (let skip = 0; skip < trial; skip += 1) game.rng.next();
    assert.equal(game.rankByTiebreakers(game.players).id, 0);
  }
});

test("Sudden Death reshuffles the discard pile into the reveal when the deck runs out", () => {
  const game = tiedDuel([[2], [2, 0]], [[3, 3], []]);
  assert.equal(game.rankByTiebreakers(game.players).id, 0);
});

test("Sudden Death leaves every pile where it was", () => {
  const game = tiedDuel([[5, 5, 5, 0], [1, 1, 1, 2]], [[3], [4]]);
  const piles = () => game.players.map((player) => [player.deck.map((card) => card.instanceId), player.discard.map((card) => card.instanceId)]);
  const before = piles();
  game.rankByTiebreakers(game.players);
  assert.deepEqual(piles(), before);
});

test("a player wins a Speed tie against a Boss only while the rules data says so", () => {
  const game = new SecondPrintingBossGame(data, { seed: 3, mode: "dojo-drama", players: 1 });
  const boss = game.players.find((player) => player.isBoss);
  const human = game.players.find((player) => !player.isBoss);
  assert.equal(game.definition.combat.playerWinsBossSpeedTies, true);
  assert.ok(game.seatTiebreak(boss) > game.seatTiebreak(human));
  const printed = game.definition.combat;
  game.definition.combat = { ...printed, playerWinsBossSpeedTies: false };
  try {
    assert.equal(game.seatTiebreak(boss), (boss.id - game.referee + game.playerCount) % game.playerCount, "the Boss takes the ordinary referee order");
  } finally { game.definition.combat = printed; }
});
