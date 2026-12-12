// The K.O. Comic Strip tells the final exchange: the last Attack that dropped the loser to 0 HP.
import test from "node:test";
import assert from "node:assert/strict";
import { koStory } from "../../app/replay/ko-story.ts";

const seat = (id, hp) => ({ id, hp, character: { name: `F${id}` } });

test("the story is the last Attack on the fallen fighter", () => {
  const game = { winner: 1, round: 6, players: [seat(0, 0), seat(1, 9)], events: [
    { type: "attack", attacker: 1, defender: 0, card: "A", damage: 2, round: 5 },
    { type: "attack", attacker: 0, defender: 1, card: "B", damage: 3, round: 6 },
    { type: "attack", attacker: 1, defender: 0, card: "C", damage: 5, zone: "Low", round: 6 },
    { type: "victory", player: 1 },
  ] };
  assert.deepEqual(koStory(game), { attacker: 1, defender: 0, card: "C", damage: 5, zone: "Low", round: 6 });
});

test("no comic for a match still running or ended without a knockout blow", () => {
  assert.equal(koStory({ winner: null, round: 1, players: [], events: [] }), null);
  assert.equal(koStory({ winner: 0, round: 40, players: [seat(0, 3), seat(1, 2)], events: [{ type: "attack", attacker: 0, defender: 1, card: "A", damage: 0 }] }), null);
});
