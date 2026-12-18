// The finished-bout note (app/result/finished-bouts.ts): which matches are noted, when, and what each keeps.
import test from "node:test";
import assert from "node:assert/strict";
import { finishedBout, finishedBoutOf, finishedSeats, noteFinishedBout, readFinishedBouts } from "../../app/result/finished-bouts.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { clashData } from "../../app/mat/clash-engine.ts";
import { tableMatSource } from "../helpers/mat-source.mjs";

const memory = () => { const data = new Map(); return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, String(v)) }; };

test("the mat's note keeps one result per event, the newest twenty, and survives bad storage", () => {
  const store = memory();
  noteFinishedBout({ kind: "story-mode", id: "run-1:p:s:0", winner: 0, human: 0, seats: [{ hp: 9 }, { hp: 0 }] }, store);
  noteFinishedBout({ kind: "story-mode", id: "run-1:p:s:0", winner: 0, human: 0, seats: [{ hp: 7 }, { hp: 0 }] }, store);
  assert.equal(readFinishedBouts(store).length, 1);
  assert.equal(finishedBout("story-mode", "run-1:p:s:0", store).seats[0].hp, 7);
  for (let i = 0; i < 30; i += 1) noteFinishedBout({ kind: "field-test", id: `b${i}`, winner: 1, human: 0, seats: [] }, store);
  assert.equal(readFinishedBouts(store).length, 20);
  assert.equal(finishedBout("story-mode", "nope", store), null);
  const broken = { getItem: () => "{not json", setItem: () => { throw new Error("full"); } };
  assert.deepEqual(readFinishedBouts(broken), []);
  assert.doesNotThrow(() => noteFinishedBout({ kind: "x", id: "y", winner: null, human: 0, seats: [] }, broken));
});

test("finished seats keep only what a verdict reads", () => {
  const seats = finishedSeats([{ hp: 5, isBoss: false, hand: [1, 2], roster: [{ hp: 3, knockedOut: false, deck: [] }], activeIndex: 0 }, { hp: 0, isBoss: true }]);
  assert.deepEqual(seats, [{ hp: 5, activeIndex: 0, roster: [{ hp: 3, knockedOut: false }] }, { hp: 0, isBoss: true }]);
});

test("a special match is noteable the moment it ends, before any result panel, and an ordinary one never is", () => {
  const fighters = clashData().cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);
  const event = { kind: "story-mode", id: "run-1:page:space:0", carbon: true };
  const session = new EngineSession({ mode: "quick-duel", seed: 7, fighters: [fighters[0], fighters[5]], humanSeats: [], rulesVersion: "test", event });
  assert.equal(finishedBoutOf(session.setup.event, session.game, 0), null, "nothing to note while the bout is played");
  for (let beat = 0; beat < 5000 && !session.over; beat += 1) session.stepBots();
  assert.ok(session.over);
  const bout = finishedBoutOf(session.setup.event, session.game, 0);
  assert.deepEqual(bout, { kind: "story-mode", id: event.id, winner: session.game.winner, human: 0, seats: finishedSeats(session.game.players), rounds: session.game.round }, "with its rounds, so a K.O. before payroll's minimum reads as no contest");
  const store = memory();
  noteFinishedBout(bout, store);
  assert.equal(finishedBout("story-mode", event.id, store).winner, session.game.winner, "the board can file it on its next visit");
  assert.equal(finishedBoutOf(undefined, session.game, 0), null, "an ordinary match is not noted");
  assert.equal(finishedBoutOf({ kind: "story-mode" }, session.game, 0), null, "an event without an id is not noted");
});

test("the mat notes a special match's result as it ends, not under the result panel that opens after the K.O. beat", async () => {
  const { readFileSync } = await import("node:fs");
  const read = (file) => readFileSync(new URL(`../../app/${file}`, import.meta.url), "utf8");
  const mat = tableMatSource();
  // The mat files the whole match (app/result/match-filing.ts, which notes the bout) in the effect that runs when the match has
  // a winner, the same moment the duel's save is cleared (docs/auto-battle-plan.md §3.7).
  assert.match(mat, /if \(!finished \|\| friendly\) return;\s*setFiled\(fileFinishedMatch\(session, matFilingDeps\(\), \{ pays: !resultless \}\)\);\s*\}, \[finished\]\)/,
    "filed in the effect that runs when the match has a winner (the same moment the duel's save is cleared)");
  const filing = read("result/match-filing.ts");
  assert.match(filing, /const bout = finishedBoutOf\(session\.setup\.event, session\.game, seat\);\s*if \(bout\) \{[\s\S]*?noteFinishedBout\(\{\s*\.\.\.bout,[^\n]*\}, deps\.storage\);\s*\}/, "the filing notes the finished bout with its available payoff details");
  assert.doesNotMatch(read("result/match-verdicts.tsx"), /noteFinishedBout/, "the verdict no longer writes a second, later note");
});

test("a Story Mode bout's result screen leads back to the board, not to a rematch or the Play setup", async () => {
  const { eventReturn } = await import("../../app/result/match-events.ts");
  assert.deepEqual(eventReturn("saga"), { label: "Back to the board", hash: "#campaigns/story/board" });
  // A bout of the retired Classic boards still on the mat leads to Story Mode.
  assert.deepEqual(eventReturn("story-mode"), { label: "Back to Story Mode", hash: "#campaigns/story" });
  assert.deepEqual(eventReturn("story"), { label: "Back to Story Mode", hash: "#campaigns/story" });
  assert.deepEqual(eventReturn("daily"), { label: "Daily Bout desk", hash: "#today/daily" });
  assert.equal(eventReturn(undefined), null);
});
