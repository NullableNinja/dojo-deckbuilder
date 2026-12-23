// The mat half of Auto battle that is not a component (docs/auto-battle-plan.md §3.7-§3.9): a launch's say over Auto
// (offer, start on Auto), the Merit split's words on the payroll and the card, filing at match end with each special
// match's own filing and no payroll for a mat that pays nothing, and the record that keeps the "Your fighter finished
// the bout" card waiting on whatever page the player is on.
import assert from "node:assert/strict";
import test from "node:test";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { clashData } from "../../app/mat/clash-engine.ts";
import { matSetup, newMatSession } from "../../app/mat/mat-session.ts";
import { OFFERS_AUTO, NEEDS_THE_PLAYER } from "../../app/play/launch-queue.ts";
import { foughtYourself, meritSplitWords, payrollSplitWords } from "../../app/result/merit-split.ts";
import { clearFinishedAway, keepFinishedAway, readFinishedAway, unattendedSaveWaiting, DUEL_SAVE_KEY } from "../../app/mat/auto-finished.ts";
import { finishedFacts, finishedSummary, reelable } from "../../app/mat/auto-finished-facts.ts";
import { finishSavedDuel, markUnattended } from "../../app/mat/auto-runner.ts";
import { fileFinishedMatch } from "../../app/result/match-filing.ts";
import { KIND_FILERS } from "../../app/result/match-kind-filers.ts";

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;
const fighters = clashData().cards.filter((card) => card.cardType === "Character").map((card) => card.catalogId);
const DEFAULTS = { rulesVersion: "test", table: { tempo: true, locations: true }, difficulty: "certified", player: "agent-1" };
const launch = (extra = {}) => ({ mode: "quick-duel", fighterId: fighters[3], opponentId: fighters[8], seed: 61, ...extra });

function memoryStorage() {
  const map = new Map();
  return { map, getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}

/** Stores that count what they were asked to file, and every special match's own filing. */
function countingDeps(storage) {
  const calls = { result: 0, forge: 0, personnel: 0, events: [] };
  return {
    calls,
    deps: {
      storage,
      recordResult: () => { calls.result += 1; return { eligible: true, merit: 30, lines: [{ id: "auto-share", turns: 8, autoTurns: 6, rate: 0.8125 }] }; },
      recordForge: () => { calls.forge += 1; return { lines: [{ uid: "f1" }], awarded: [] }; },
      recordPersonnel: () => { calls.personnel += 1; },
      fileDaily: () => true,
      fileEvent: (kind, event) => { calls.events.push({ kind, event }); return { filedAs: kind }; },
    },
  };
}

test("a launch offers Auto by default, can hide it, and can start the bout on Auto in a style", () => {
  const offered = newMatSession(launch({ auto: OFFERS_AUTO }), DEFAULTS);
  assert.equal(offered.canAuto(0), true);
  assert.equal("auto" in offered.setup, false, "offering is the default: nothing is stored, so saves and replays are unchanged");
  const hidden = newMatSession(launch({ auto: NEEDS_THE_PLAYER }), DEFAULTS);
  assert.equal(hidden.canAuto(0), false);
  assert.deepEqual(EngineSession.restore(hidden.save()).canAuto(0), false, "a resumed save still offers no Auto");
  const watched = newMatSession(launch({ auto: { start: { style: "defensive" } } }), DEFAULTS);
  assert.deepEqual(watched.controllerOf(0), { kind: "auto", style: "defensive" });
  assert.equal(watched.decisions.length, 0, "Auto takes the seat before the first bell; nothing is played yet");
});

test("a launch can only narrow who has Auto: a lesson stays the player's even when asked to start on Auto", () => {
  const lesson = newMatSession(launch({ event: { kind: "kata", id: "k1" }, auto: { start: {} } }), DEFAULTS);
  assert.equal(lesson.canAuto(0), false);
  assert.deepEqual(lesson.controllerOf(0), { kind: "person" });
});

test("starting on Auto without a style plays the player's remembered style", () => {
  const storage = memoryStorage();
  storage.setItem("paper-fu:auto-style:agent-1", "combo-hunter");
  const watched = newMatSession(launch({ auto: { start: {} } }), DEFAULTS, storage);
  assert.equal(watched.controllerOf(0).style, "combo-hunter");
});

test("the launch's setup keeps every mode's own fields (Tag Team rosters, Free-for-All opponents, a Ladder position)", () => {
  const tag = matSetup({ mode: "tag-team", fighterId: fighters[1], opponentId: fighters[2], team: [fighters[1], fighters[2]], opponentTeam: [fighters[5], fighters[6]] }, DEFAULTS);
  assert.deepEqual(tag.rosters, [[fighters[1], fighters[2]], [fighters[5], fighters[6]]]);
  const crowd = matSetup({ mode: "standard-clash", fighterId: fighters[1], opponentId: fighters[2], opponents: [fighters[2], fighters[7], fighters[9]] }, DEFAULTS);
  assert.equal(crowd.fighters.length, 4);
  assert.equal(new EngineSession({ ...crowd, seed: 5 }).canAuto(0), true, "Free-for-All against the computer offers Auto");
});

test("the Merit split reads the same on the payroll and the card: full Merit, or still earning past full pay", () => {
  assert.equal(meritSplitWords({ turns: 8, autoTurns: 6, rate: 0.8125 }), "Auto played 6 of 8 turns: bonus pay used up for today, still earning Merit");
  assert.equal(payrollSplitWords([{ id: "win" }, { id: "auto-share", turns: 1, autoTurns: 1, rate: 0.75 }]), "Auto played 1 of 1 turn: bonus pay used up for today, still earning Merit");
  assert.equal(payrollSplitWords([{ id: "win" }]), null, "no line when every turn was the player's");
  const facts = finishedFacts({ winner: 0, round: 7, players: [{ hp: 9, maxHp: 30 }, { hp: 0, maxHp: 30 }] }, 0, { eligible: true, merit: 44, lines: [{ id: "auto-share", turns: 8, autoTurns: 6, rate: 0.8125 }] });
  assert.deepEqual(facts, { won: true, round: 7, hp: 9, maxHp: 30, merit: 44, split: "Auto played 6 of 8 turns: bonus pay used up for today, still earning Merit" });
  assert.equal(finishedSummary(facts), "Won in round 7, 9 of 30 HP left, 44 Merit.");
});

/** A match handed to Auto after a few moves, saved mid-bout. */
function handedToAuto(event, seed = 83) {
  const session = newMatSession(launch({ event, seed }), DEFAULTS);
  for (let guard = 0; guard < 2000 && session.decisions.length < 20; guard += 1) {
    if (!session.personToAct()) { session.stepBots({ maxSteps: 1 }); continue; }
    if (session.game.pendingChoice) session.choose(session.game.defaultChoice().optionId);
    else session.act(session.game.defaultAction(session.legalFor(0)));
  }
  session.setController(0, { kind: "auto", style: "offensive" });
  return session;
}

test("filing at match end runs the special match's own filing once, and keeps the Forge record for the receipt", () => {
  const session = handedToAuto({ kind: "field-test", id: "run-1:3:0" });
  session.runToEnd();
  const { calls, deps } = countingDeps(memoryStorage());
  const filed = fileFinishedMatch(session, deps);
  assert.deepEqual(filed.event, { filedAs: "field-test" });
  assert.deepEqual(filed.forge, { lines: [{ uid: "f1" }], awarded: [] });
  assert.equal(calls.events.length, 1);
  assert.equal(calls.events[0].event.id, "run-1:3:0");
  assert.equal(calls.events[0].event.won, session.game.winner === 0);
  assert.equal(calls.events[0].event.opponentId, fighters[8]);
  fileFinishedMatch(session, deps);
  assert.equal(calls.events.length, 1, "a second call finds it filed");
  assert.deepEqual(Object.keys(KIND_FILERS).sort(), ["case", "contract", "field-test", "ladder-grudge", "orientation", "weekly"], "a Quarterly Review bout files its week at the finish (app/today/quarterly-filing.ts)");
});

test("a Ladder bout counts as fought yourself only when the player played at least half of their turns", () => {
  assert.equal(foughtYourself({ turns: 8, autoTurns: 0 }), true);
  assert.equal(foughtYourself({ turns: 8, autoTurns: 4 }), true, "half and half is still the player's bout");
  assert.equal(foughtYourself({ turns: 8, autoTurns: 5 }), false);
  assert.equal(foughtYourself({ turns: 0, autoTurns: 0 }), true);
  const session = handedToAuto({ kind: "field-test", id: "run-2:1:0" }, 89);
  session.runToEnd();
  const { calls, deps } = countingDeps(memoryStorage());
  fileFinishedMatch(session, deps);
  const split = session.turnSplit(0);
  assert.ok(split.autoTurns > split.turns / 2, "the fixture hands most of the bout to Auto");
  assert.equal(calls.events[0].event.foughtYourself, false, "a bout Auto mostly played is filed like one its bout reel played");
});

test("a mat that pays nothing (a puzzle) files the bout and Personnel but no payroll", () => {
  const session = handedToAuto(undefined, 97);
  session.runToEnd();
  const { calls, deps } = countingDeps(memoryStorage());
  const filed = fileFinishedMatch(session, deps, { pays: false });
  assert.equal(filed.payroll, null);
  assert.equal(calls.result, 0);
  assert.equal(calls.forge, 0);
  assert.equal(calls.personnel, 1);
});

test("the finished card's record waits for the player with its facts, and only an unattended save is finished", () => {
  const storage = memoryStorage();
  const session = handedToAuto(undefined, 101);
  storage.setItem(DUEL_SAVE_KEY, JSON.stringify(session.save()));
  assert.equal(unattendedSaveWaiting(storage), false, "a save Auto is playing on screen resumes on the mat");
  assert.equal(finishSavedDuel(storage), null);
  storage.setItem(DUEL_SAVE_KEY, JSON.stringify(markUnattended(session.save())));
  assert.equal(unattendedSaveWaiting(storage), true);
  const { deps } = countingDeps(storage);
  const away = finishSavedDuel(storage, (finished) => fileFinishedMatch(finished, deps), { rulesVersion: "test" });
  assert.ok(away.facts, "the card's facts are kept with the record, so the page shows them without the engine");
  assert.equal(away.facts.split, "Auto played 6 of 8 turns: bonus pay used up for today, still earning Merit");
  assert.equal(away.facts.merit, 30);
  assert.equal(storage.getItem(DUEL_SAVE_KEY), null, "the save is gone, so it is never finished twice");
  assert.deepEqual(readFinishedAway(storage).facts, away.facts);
  assert.equal(reelable(away.saved), true, "a one-on-one bout can be watched back");
  clearFinishedAway(storage);
  assert.equal(readFinishedAway(storage), null);
  keepFinishedAway(away, storage);
  assert.ok(readFinishedAway(storage));
});

test("a save made under other rules is left for the mat to discard", () => {
  const storage = memoryStorage();
  storage.setItem(DUEL_SAVE_KEY, JSON.stringify(markUnattended(handedToAuto(undefined).save())));
  assert.equal(finishSavedDuel(storage, undefined, { rulesVersion: "another" }), null);
  assert.ok(storage.getItem(DUEL_SAVE_KEY));
});
