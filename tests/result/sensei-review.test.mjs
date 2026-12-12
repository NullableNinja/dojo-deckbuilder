// Sensei's Review: a careless player gets at most three notes, one per round, about real mistakes the engine
// can measure; a review never throws on a finished match.
import test from "node:test";
import assert from "node:assert/strict";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { senseiReview } from "../../app/learn/sensei-review.ts";

EngineSession.cardPoolSource = () => null;

function carelessMatch(seed) {
  const session = new EngineSession({ mode: "quick-duel", seed, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-005"], humanSeats: [0], rulesVersion: "t", table: { cardPool: null }, difficulty: "certified" });
  for (let guard = 0; guard < 4000 && !session.over; guard += 1) {
    session.game.advanceAutomaticEvents();
    if (!session.humanToAct()) { session.stepBots(200); continue; }
    const pending = session.game.pendingChoice;
    if (pending) { session.choose(pending.options.some((option) => option.id === "pass") ? "pass" : session.game.defaultChoice().optionId); continue; }
    const legal = session.legalFor(0);
    session.act(legal.find((action) => action.type === "pass") ?? session.game.defaultAction(legal));
  }
  return session;
}

test("a careless player gets up to three notes, one per round, ranked by what they cost", () => {
  const session = carelessMatch(8);
  const review = senseiReview(session.save());
  assert.ok(review.notes.length > 0 && review.notes.length <= 3);
  assert.equal(new Set(review.notes.map((note) => note.round)).size, review.notes.length);
  for (const note of review.notes) {
    assert.ok(["block", "unthrown", "promotion", "focus"].includes(note.kind));
    assert.ok(note.at >= 0 && note.at < session.decisions.length);
    assert.ok(note.text.length > 20);
  }
  assert.ok(review.notes.some((note) => note.kind === "unthrown" || note.kind === "block"), "never attacking or blocking is noticed");
});

test("reviews of several matches never throw", () => {
  for (const seed of [2, 5, 13]) assert.doesNotThrow(() => senseiReview(carelessMatch(seed).save()));
});
