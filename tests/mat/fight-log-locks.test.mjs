// The fight log's lock lines (app/mat/fight-log.ts, mat-clunky PR 3): a card that ends your Attacks names itself and how
// long, and Stapled says which zone the next Attack must use, so a locked hand always has a line that explains it.
import assert from "node:assert/strict";
import test from "node:test";
import { fightLog } from "../../app/mat/fight-log.ts";

// An unknown catalog ID reads as itself, so the card's name stands in for its ID here.
const game = (events) => ({ players: [{ character: { name: "Sensei Ducktape" } }, { character: { name: "Kenji" } }], events });

test("a played card's Attack ban names the card, the seat and how long it lasts", () => {
  const events = [
    { type: "fighter-restricted", player: 0, actions: ["playAttack"], expires: "thisTurnEnd", source: "Weaponized Serenity" },
    { type: "fighter-restricted", player: 1, actions: ["playKata"], expires: "thisRound", source: "Paper Wall" },
    { type: "fighter-restricted", player: 1, actions: ["normalReversal"], expires: "thisRound", source: "Pin Down" },
  ];
  assert.deepEqual(fightLog(game(events), 0).reverse(), [
    "Weaponized Serenity: You cannot play more Attacks this turn.",
    "Paper Wall: Kenji cannot play Katas this round.",
    "Pin Down: Kenji cannot make a Reversal before the next Honor.",
  ]);
});

test("Stapled says the zone the next Attack must use; other statuses and removals add no line here", () => {
  const events = [
    { type: "status", kind: "applied", status: "Stapled", zone: "High", player: 0, stacks: 1 },
    { type: "status", kind: "applied", status: "Stapled", zone: "Low", player: 1, stacks: 1 },
    { type: "status", kind: "applied", status: "Scorch", player: 1, stacks: 1 },
    { type: "status", kind: "removed", status: "Stapled", player: 0 },
  ];
  assert.deepEqual(fightLog(game(events), 0).reverse(), [
    "You are Stapled to High: your next Attack must go High.",
    "Kenji is Stapled to Low: Kenji's next Attack must go Low.",
  ]);
});
