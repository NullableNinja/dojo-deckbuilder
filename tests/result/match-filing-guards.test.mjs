// Match filing (app/result/match-filing.ts), the paths a mutation sweep found untested: a match that pays nothing still
// files, the filed ledger is read back after a reload, Auto's control and the Daily's "assisted" mark appear only when
// Auto played a turn, and only a Story bout is marked "watched".
import "../equivalence/base-roster-pin.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { withEdition } from "../../app/play/editions.ts";
import { fileFinishedMatch, filedMatch, filedPersonnelId, filedResultId } from "../../app/result/match-filing.ts";
import { personnelFiling } from "../../app/career/personnel-filing.ts";
import { resultIdOf } from "../../app/result/result-id.ts";
import { readFinishedBouts } from "../../app/result/finished-bouts.ts";
import { readFileSync } from "node:fs";
import { tableMatSource } from "../helpers/mat-source.mjs";
import { saveKey } from "../../app/platform/save-manifest.ts";

const LEDGER_KEY = saveKey("filed-matches-v1");

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => true;

function memoryStorage() {
  const map = new Map();
  return { map, getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}

/** A finished match with seat 0 as the player's: played by hand (the engine's default moves) or handed to Auto. */
function finished(seed, { event, auto = false } = {}) {
  const table = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
  const session = new EngineSession({ mode: "quick-duel", seed, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-011"], humanSeats: [0], rulesVersion: "test", table, difficulty: "certified", ...(event ? { event } : {}) });
  if (auto) session.steer(0, { kind: "computer" });
  for (let guard = 0; guard < 5000 && session.game.winner === null; guard += 1) {
    if (!session.humanToAct()) { session.stepBots(1); continue; }
    const pending = session.game.pendingChoice;
    if (pending && pending.playerId === 0) session.choose(session.game.defaultChoice().optionId);
    else session.act(session.game.defaultAction(session.legalFor(0)));
  }
  assert.notEqual(session.game.winner, null, "the match finishes");
  return session;
}

function recordingDeps(storage) {
  const calls = { result: 0, events: [] };
  return {
    calls,
    deps: {
      storage,
      recordResult: () => { calls.result += 1; return null; },
      recordForge: () => ({ lines: [] }),
      recordPersonnel: () => {},
      fileDaily: () => true,
      fileEvent: (kind, event) => { calls.events.push({ kind, event }); return {}; },
    },
  };
}

test("a match filed without pay (pays: false) files, with no payroll and no Forge stamps", () => {
  const { deps, calls } = recordingDeps(memoryStorage());
  const filed = fileFinishedMatch(finished(3), deps, { pays: false });
  assert.ok(filed, "it files");
  assert.equal(filed.payroll, null);
  assert.equal(filed.forge, undefined);
  assert.equal(calls.result, 0, "no payroll is asked for");
});

test("a filed match is found in the stored ledger after a reload, so it is never filed twice", async () => {
  const storage = memoryStorage();
  const { deps, calls } = recordingDeps(storage);
  const session = finished(5);
  const filed = fileFinishedMatch(session, deps);
  // A reload: a fresh copy of the module, whose in-memory list is empty, reading the same storage.
  const reloaded = await import(`../../app/result/match-filing.ts?reload=${Date.now()}`);
  assert.equal(reloaded.filedMatch(filed.resultId, storage)?.resultId, filed.resultId, "the ledger read back has the match");
  reloaded.fileFinishedMatch(session, deps);
  assert.equal(calls.result, 1, "the reloaded page does not pay it again");
  assert.equal(filedMatch("no-such-result", storage), null);
});

test("a special match's filing carries Auto's control only when Auto played a turn", () => {
  const event = { kind: "jobs", id: "contract-test" };
  const hand = recordingDeps(memoryStorage());
  fileFinishedMatch(finished(8, { event }), hand.deps);
  assert.equal(hand.calls.events.length, 1);
  assert.equal(hand.calls.events[0].event.control, undefined, "played by hand: no control");
  assert.equal(hand.calls.events[0].event.foughtYourself, true);
  // Another seed: a result's id is its match and decision count, and filings are remembered for the session, so the same
  // seed played to the same length by hand and by Auto would read back as the one already filed.
  const auto = recordingDeps(memoryStorage());
  fileFinishedMatch(finished(9, { event, auto: true }), auto.deps);
  assert.ok(auto.calls.events[0].event.control?.autoTurns > 0, "handed to Auto: its control is filed");
});

test("the Daily Bout is marked assisted only when Auto played a turn", () => {
  const event = { kind: "daily", id: "daily-test", day: 20270302 };
  const hand = fileFinishedMatch(finished(13, { event }), recordingDeps(memoryStorage()).deps);
  assert.equal(hand.daily?.assisted, false, "played by hand: not assisted");
  const auto = fileFinishedMatch(finished(13, { event, auto: true }), recordingDeps(memoryStorage()).deps);
  assert.equal(auto.daily?.assisted, true, "handed to Auto: assisted");
});

test("only a Story bout the player did not fight is noted as watched", () => {
  const watchedStory = memoryStorage();
  fileFinishedMatch(finished(2, { event: { kind: "saga", id: "parry-1:test", chapter: "parry-1" }, auto: true }), recordingDeps(watchedStory).deps);
  assert.equal(readFinishedBouts(watchedStory).at(-1)?.how, "watched");
  const foughtStory = memoryStorage();
  fileFinishedMatch(finished(2, { event: { kind: "saga", id: "parry-1:test", chapter: "parry-1" } }), recordingDeps(foughtStory).deps);
  assert.equal(readFinishedBouts(foughtStory).at(-1)?.how, undefined, "fought by hand: not watched");
  const autoContract = memoryStorage();
  fileFinishedMatch(finished(2, { event: { kind: "jobs", id: "contract-test" }, auto: true }), recordingDeps(autoContract).deps);
  assert.equal(readFinishedBouts(autoContract).at(-1)?.kind, "jobs", "the contract filed its own bout");
  assert.equal(readFinishedBouts(autoContract).at(-1)?.how, undefined, "an Auto bout outside Story is not marked watched");
});

// The filing is kept once per result id, in memory and in the ledger, so two runs that shared one would file only the
// first: a second Auto Story bout on the same seed, or a contract played after a Story bout with the same deal.
test("every run files under its own result id, and a saved run keeps its id after a reload", () => {
  const story = { kind: "saga", id: "parry-1:test", chapter: "parry-1" };
  const contract = { kind: "jobs", id: "contract-test" };
  const runs = { hand: finished(8, { event: contract }), auto: finished(8, { event: contract, auto: true }), storyAuto: finished(8, { event: story, auto: true }), plain: finished(8) };
  const ids = Object.values(runs).map(resultIdOf);
  assert.equal(new Set(ids).size, ids.length, `one id per run: ${ids.join(", ")}`);
  for (const [name, session] of Object.entries(runs)) assert.equal(resultIdOf(EngineSession.restore(session.save())), resultIdOf(session), `${name}: the same id once saved and restored`);
});

// Results filed before ids told runs apart are in players' ledgers under match and decision count; finding one there
// must stop a second filing, or its Rivalry K.O.s and contract outcome would count twice.
test("a result filed under the old id (match and decision count) is not filed again", async () => {
  const storage = memoryStorage();
  const session = finished(8, { event: { kind: "jobs", id: "contract-test" } });
  const oldId = `quick-duel:8:${session.setup.fighters.join("+")}:${session.decisions.length}`;
  assert.notEqual(resultIdOf(session), oldId, "the id has moved on");
  storage.setItem(LEDGER_KEY, JSON.stringify([{ resultId: oldId, payroll: null }]));
  const fresh = await import(`../../app/result/match-filing.ts?legacy=${Date.now()}`);
  const { deps, calls } = recordingDeps(storage);
  assert.equal(fresh.fileFinishedMatch(session, deps)?.resultId, oldId, "the old filing is what comes back");
  assert.equal(calls.result, 0, "no payroll is asked for again");
  assert.deepEqual(calls.events, [], "the contract is not settled again");
});

test("resultIdOf is the one builder of a result id: the mat's verdicts and banter get the filed id, not one of their own", () => {
  const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), "utf8");
  assert.match(tableMatSource(), /<EventVerdict [^>]*resultId=\{finished \? filedResultId\(session, filed\) : ""\}/);
  assert.match(tableMatSource(), /personnelId=\{finished \? filedPersonnelId\(session, filed\) : ""\}/, "banter finds the win Personnel filed");
  assert.doesNotMatch(tableMatSource(), /`\$\{matchIdFor\(session\.setup\)\}:\$\{finished\.decisions\.length\}`/, "no old-format id is built on the mat");
  assert.doesNotMatch(read("app/result/match-verdicts.tsx"), /matchIdFor|decisions/, "the verdicts build no id");
  assert.match(read("app/result/match-verdicts.tsx"), /verdict\(\{ game, setup, human, resultId, id,/);
});

test("the result sheet goes by the id the match was filed under, old format or new", () => {
  const session = finished(8, { event: { kind: "jobs", id: "contract-test" } });
  assert.equal(filedResultId(session, null), resultIdOf(session), "not filed yet: the id it files under");
  assert.equal(filedResultId(session, { resultId: "quick-duel:8:old:234" }), "quick-duel:8:old:234", "filed: the id it was filed under");
});

// Personnel files a bout from a position (a Story bout, a Spare Uniform retry) under its match id, so every way of
// playing it files once; banter must look for that id, or it misses the win Personnel counted and counts it again.
test("the result sheet's banter looks for the id Personnel filed the match under, from the opening or a position", () => {
  const opening = finished(8, { event: { kind: "jobs", id: "contract-test" } });
  assert.equal(personnelFiling(opening, 0, resultIdOf(opening)).id, filedPersonnelId(opening, null), "from the opening: its result id");
  assert.equal(filedPersonnelId(opening, null), resultIdOf(opening));
  const saved = opening.save();
  const fromPosition = { save: () => ({ ...saved, setup: { ...saved.setup, position: { seats: [] }, event: { kind: "saga", id: "parry-1:test", filesPersonnel: true } } }), game: opening.game, setup: { ...saved.setup, position: { seats: [] } }, decisions: opening.decisions };
  const filing = personnelFiling(fromPosition, 0, resultIdOf(opening));
  assert.equal(filing.id, `quick-duel:8:${saved.setup.fighters.join("+")}`, "from a position: its match id");
  assert.equal(filedPersonnelId(fromPosition, null), filing.id, "and banter looks for the same id");
});
