// Orientation Day: lessons appear when they become useful, leave when the player does the thing, and the
// tutorial seed really gives the player the first move with Attacks and Defenses in hand.
import test from "node:test";
import assert from "node:assert/strict";
import { currentLesson, finishedLessons, LESSONS, ORIENTATION, orientationFacts } from "../app/orientation.ts";
import { EngineSession } from "../app/engine-session.ts";

const facts = (over = {}) => ({ phase: "player-initiate", round: 1, over: false, canAttack: false, attacksThisTurn: 0, canPractice: false, practiced: false, canBuy: false, purchases: 0, canPromote: false, promotions: 0, comboOffered: false, focus: 0, ...over });

test("the first note welcomes, then Initiate asks for Proceed to Yell", () => {
  const seen = new Set();
  assert.equal(currentLesson(facts(), seen).id, "welcome");
  seen.add("welcome");
  assert.equal(currentLesson(facts(), seen).id, "initiate");
});

test("a defense window outranks everything else", () => {
  assert.equal(currentLesson(facts({ phase: "defense-window" }), new Set(["welcome"])).id, "defense");
});

test("the attack lesson files itself once an Attack is thrown, and the damage lesson follows", () => {
  const seen = new Set(["welcome", "initiate"]);
  const yell = facts({ phase: "player-yell", canAttack: true });
  assert.equal(currentLesson(yell, seen).id, "attack");
  const after = facts({ phase: "player-yell", canAttack: true, attacksThisTurn: 1 });
  assert.deepEqual(finishedLessons(after, seen, new Set(["attack"])), ["attack"]);
  seen.add("attack");
  assert.equal(currentLesson(after, seen).id, "damage");
});

test("the Market lesson shows in Ascend and leaves after a purchase; nothing shows after the match", () => {
  const seen = new Set(LESSONS.map((lesson) => lesson.id).filter((id) => id !== "market" && id !== "bought"));
  assert.equal(currentLesson(facts({ phase: "player-ascend", canBuy: true }), seen).id, "market");
  assert.equal(currentLesson(facts({ phase: "player-ascend", canBuy: true, purchases: 1 }), seen).id, "bought");
  assert.equal(currentLesson(facts({ over: true, phase: "player-ascend", canBuy: true }), seen), null);
});

test("facts are read from legal actions and the seat", () => {
  const read = orientationFacts({ phase: "player-yell", round: 2, over: false, legal: [{ type: "play-attack" }, { type: "practice" }], pendingKind: null, human: { attackCount: 1, practiceUsed: false, focus: 2, comboOffered: null, purchases: 0 }, canPromote: false, promotions: 0 });
  assert.equal(read.canAttack, true);
  assert.equal(read.canPractice, true);
  assert.equal(read.attacksThisTurn, 1);
});

test("the tutorial seed gives the player the first move with Attacks and Defenses", () => {
  EngineSession.cardPoolSource = () => null;
  const session = new EngineSession({ mode: "quick-duel", seed: ORIENTATION.seed, fighters: [ORIENTATION.fighterId, ORIENTATION.opponentId], humanSeats: [0], rulesVersion: "test", table: ORIENTATION.table, difficulty: ORIENTATION.difficulty, event: { kind: "orientation" } });
  const num = (value) => Number.parseInt(String(value ?? 0), 10) || 0;
  assert.equal(session.game.activePlayer, 0);
  const hand = session.game.players[0].hand;
  assert.ok(hand.filter((card) => num(card.stats?.["Attack Power"]) > 0).length >= 2);
  assert.ok(hand.filter((card) => num(card.stats?.Guard) > 0).length >= 2);
});
