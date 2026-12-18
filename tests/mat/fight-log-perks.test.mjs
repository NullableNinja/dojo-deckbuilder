// The fight log's Personnel Track lines (app/mat/fight-log.ts): a perk firing reads in the player's own words, and a
// perk action the log has no words for stays out of the log.
import assert from "node:assert/strict";
import test from "node:test";
import { fightLog } from "../../app/mat/fight-log.ts";

const game = (events) => ({ players: [{ character: { name: "Sensei Ducktape" } }, { character: { name: "Kenji" } }], events });

test("a Personnel Track perk firing reads as the seat that owns it", () => {
  const events = [
    { type: "perk", player: 0, action: "heal", amount: 2 },
    { type: "perk", player: 1, action: "nextAttackPower", amount: 1 },
    { type: "perk", player: 0, action: "nextDefenseGuard", amount: 3 },
  ];
  assert.deepEqual(fightLog(game(events), 0).reverse(), [
    "Personnel Track: You heal 2.",
    "Personnel Track: Kenji's next Attack gets +1 Attack Power.",
    "Personnel Track: Your next Defense gets +3 Guard.",
  ]);
});

test("an unknown perk action and an unknown event type stay out of the log", () => {
  assert.deepEqual(fightLog(game([{ type: "perk", player: 0, action: "mystery", amount: 1 }, { type: "toString", player: 0 }]), 0), []);
});
