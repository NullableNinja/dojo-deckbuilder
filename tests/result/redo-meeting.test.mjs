// Redo the Meeting (lane 25; docs/cleanup/pages-combo-ideas.md idea 2): a finished match cut at any decision and played
// on as practice. The practice gate is enforced once (engine/economy/earn-rules.mjs earnGate): the career's reward door
// (applyMatchResult) pays nothing, and the filing writes no payroll, Forge stamp, noted bout, Personnel, Daily score or
// mode record. A seeded run over several matches proves a redo never changes Merit, stamps or runs.
import test from "node:test";
import assert from "node:assert/strict";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { withEdition } from "../../app/play/editions.ts";
import { economy } from "../../app/career/career.ts";
import { recordSessionResult } from "../../app/career/career-match.ts";
import { earnGate } from "../../engine/economy/earn-rules.mjs";
import { fileFinishedMatch } from "../../app/result/match-filing.ts";
import { resultIdOf } from "../../app/result/result-id.ts";
import { isPractice } from "../../app/result/match-events.ts";
import { noteRedoResult, noteRedoStart, readRedos, redoSave, removeRedo, roundStarts, REDO_EVENT } from "../../app/result/redo.ts";
import { receiptLines, RECEIPT_LINES } from "../../app/result/receipt-lines.ts";
import { MATCH_EVENTS } from "../../app/result/match-events.ts";

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => true;
const DAY = "2027-03-02";
const fresh = () => economy.newCareer({ profileId: "redo", createdAt: "2027-03-01T09:00:00Z", rngSeed: 7 });

function memoryStorage() {
  const map = new Map();
  return { map, getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}

/** A finished match between the computer's seats, saved, with seat 0 as the player's (an event of `kind`). */
function finishedMatch(seed, event) {
  const table = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
  const session = new EngineSession({ mode: "quick-duel", seed, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-011"], humanSeats: [], rulesVersion: "test", table, difficulty: "certified", ...(event ? { event } : {}) });
  for (let guard = 0; guard < 3000 && session.game.winner === null; guard += 1) session.stepBots(200);
  assert.notEqual(session.game.winner, null);
  return session.save();
}

/** Play a redo save to its end with the player's seat handed to the computer. */
function playRedo(save) {
  const session = EngineSession.restore(save);
  assert.ok(session, "the cut save rebuilds");
  session.steer(save.setup.humanSeats[0] ?? 0, { kind: "computer" });
  session.runToEnd(5000);
  for (let guard = 0; guard < 3000 && session.game.winner === null; guard += 1) session.stepBots(200);
  assert.ok(session.over);
  return session;
}

function countingDeps(storage) {
  const calls = { result: 0, forge: 0, personnel: 0, daily: 0, event: 0, redo: [] };
  return {
    calls,
    deps: {
      storage,
      recordResult: () => { calls.result += 1; return null; },
      recordForge: () => { calls.forge += 1; },
      recordPersonnel: () => { calls.personnel += 1; },
      fileDaily: () => { calls.daily += 1; return true; },
      fileEvent: () => { calls.event += 1; return {}; },
      noteRedo: (id, resultId, won) => calls.redo.push({ id, resultId, won }),
    },
  };
}

test("the earn gate: a practice bout pays nothing and changes no stamp, record or run", () => {
  assert.deepEqual(earnGate(), { pays: true, stamps: true, records: true, runs: true });
  assert.deepEqual(earnGate({ practice: true }), { pays: false, stamps: false, records: false, runs: false });
});

test("applyMatchResult goes through the earn gate: a practice receipt pays nothing and leaves the career as it was", () => {
  const state = fresh();
  const receipt = { matchId: "redo-1", mode: "quick-duel", table: "vs-bots", result: "win", rounds: 7, difficulty: "certified", promotions: 1, opponents: 1, day: DAY, played: { "DDB-ATK-CORE-001": 2 } };
  const paid = economy.applyMatchResult(state, receipt);
  assert.ok(paid.payroll.eligible && paid.payroll.merit > 0, "the same receipt pays when it is not practice");
  const practice = economy.applyMatchResult(state, { ...receipt, practice: true });
  assert.equal(practice.payroll.eligible, false);
  assert.equal(practice.payroll.reason, "practice");
  assert.equal(practice.payroll.merit, 0);
  assert.equal(practice.state, state, "no Merit, stamps, streak, stats or receipts change");
});

test("a redo is the match cut at a decision, with the player's seat from there, stamped practice", () => {
  const saved = finishedMatch(77, { kind: "field-test", id: "floor-3" });
  const at = Math.floor(saved.decisions.length / 2);
  const save = redoSave(saved, at);
  assert.equal(save.decisions.length, at);
  assert.deepEqual(save.decisions, saved.decisions.slice(0, at));
  assert.equal(save.setup.event.kind, REDO_EVENT);
  assert.equal(save.setup.event.practice, true);
  assert.equal(save.setup.event.from, "field-test", "it remembers where it came from");
  assert.ok(save.setup.humanSeats.includes(0));
  assert.ok(isPractice(save.setup));
  assert.ok(!isPractice(saved.setup));
  const session = EngineSession.restore(save);
  assert.ok(session && !session.over, "the cut rebuilds mid-match");
  assert.equal(session.controllerOf(0).kind, "person");
  const again = redoSave(save, at - 1);
  assert.equal(again.setup.event.from, "field-test", "a redo of a redo keeps its origin");
  assert.equal(redoSave({ ...saved, setup: { ...saved.setup, humanSeats: [0, 1] } }, at), null, "never a match between friends");
  assert.equal(MATCH_EVENTS[REDO_EVENT].pays, false);
});

test("seeded: a finished redo files nothing but its try on the Kata list, so Merit, stamps and runs never move", () => {
  for (const [seed, event] of [[11, { kind: "daily", day: 20431 }], [23, { kind: "field-test", id: "floor-2" }], [37, { kind: "saga", id: "bout-1" }], [41, undefined], [53, { kind: "contract", id: "job-1" }]]) {
    const saved = finishedMatch(seed, event);
    const redo = playRedo(redoSave(saved, Math.floor(saved.decisions.length / 3)));
    const storage = memoryStorage();
    const { calls, deps } = countingDeps(storage);
    const filed = fileFinishedMatch(redo, deps);
    assert.equal(filed.payroll, null);
    assert.equal(filed.practice, true);
    assert.deepEqual({ result: calls.result, forge: calls.forge, personnel: calls.personnel, daily: calls.daily, event: calls.event }, { result: 0, forge: 0, personnel: 0, daily: 0, event: 0 }, `seed ${seed}: nothing is filed`);
    assert.equal(calls.redo.length, 1);
    assert.equal(calls.redo[0].won, redo.game.winner === 0);
    assert.match(resultIdOf(redo), /^redo:/, "a redo never shares its match's result id");
    assert.equal(fileFinishedMatch(redo, deps), filed, "filed once");
    // The reward door refuses it too, whatever calls it.
    const store = { fileResult: () => { throw new Error("a redo must not reach fileResult"); } };
    assert.equal(recordSessionResult(redo, store), null);
  }
});

test("the receipt-lines registry: a practice redo says it paid nothing; an ordinary match adds no line", () => {
  assert.ok(RECEIPT_LINES.every((rule) => typeof rule.id === "string" && typeof rule.read === "function"));
  assert.deepEqual(receiptLines({ won: true, practice: false, payroll: null }), []);
  const [line] = receiptLines({ kind: REDO_EVENT, won: false, practice: true, payroll: null });
  assert.equal(line.id, "practice");
  assert.match(line.text, /pays nothing/);
  const extra = [...RECEIPT_LINES, { id: "quota", read: ({ won }) => (won ? { label: "Quota", text: "Met." } : null) }];
  assert.deepEqual(receiptLines({ won: true, practice: false, payroll: null }, extra).map((entry) => entry.id), ["quota"], "an idea adds its line without the result page");
});

test("Your redos: a try is noted once, counted, marked with its result and removable", () => {
  const storage = memoryStorage();
  const saved = finishedMatch(77);
  const save = redoSave(saved, 20);
  const entry = noteRedoStart(save, 2, storage, "2027-03-02T10:00:00Z");
  assert.equal(entry.tries, 1);
  assert.equal(entry.from, "Quick Duel");
  noteRedoStart(save, 2, storage, "2027-03-02T10:05:00Z");
  noteRedoResult(entry.id, "redo:x:40", true, storage);
  noteRedoResult(entry.id, "redo:x:40", false, storage);
  const [listed] = readRedos(storage);
  assert.equal(listed.tries, 2);
  assert.deepEqual(listed.last, { resultId: "redo:x:40", won: true }, "the same result is noted once");
  assert.equal(listed.save.decisions.length, 20);
  removeRedo(entry.id, storage);
  assert.deepEqual(readRedos(storage), []);
  storage.setItem("paper-fu:paper-fu-redos-v1", "{not json");
  assert.deepEqual(readRedos(storage), [], "a damaged list reads as empty");
});

test("the redo picker offers the start of every round once", () => {
  assert.deepEqual(roundStarts([1, 1, 2, 2, 2, 3]), [{ round: 1, at: 0 }, { round: 2, at: 2 }, { round: 3, at: 5 }]);
});

test("Redo the Meeting sits behind Kata Problems' gate (owner, Dec 13): Level 6, or Kata already played", async () => {
  const { REDO_GATE_MODE } = await import("../../app/result/redo.ts");
  const { modeAccess, modeById } = await import("../../app/play/mode-unlocks.ts");
  assert.equal(REDO_GATE_MODE, "kata");
  const kata = modeById(REDO_GATE_MODE);
  const access = (level, used = []) => modeAccess(kata, { level, used: new Set(used), everything: false, unlockLevel: economy.modeUnlockLevel });
  assert.equal(access(1).level, 6, "Kata opens at Level 6 (content/packs.json unlock-mode)");
  assert.equal(access(5).open, false, "no redo before Level 6");
  assert.equal(access(6).open, true);
  assert.equal(access(2, [REDO_GATE_MODE]).open, true, "a player who has played Kata keeps it");
});
