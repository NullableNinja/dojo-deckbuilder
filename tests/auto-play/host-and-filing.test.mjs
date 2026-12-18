// The app side of the one auto-play runtime: the BoutMode adapter on the host (AutoBoutHost, app/mat/live-bout.ts),
// the one take-over / hand-back contract (app/mat/auto-bout-host.ts) and the one reward hook (app/mat/auto-bout-filing.ts).
// The reward hook must file exactly what each mode files today, from the ledger summary alone.
import "../equivalence/base-roster-pin.mjs"; // first: pins the roster before any app module copies it
import assert from "node:assert/strict";
import test from "node:test";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { AutoBoutHost, LiveBout } from "../../app/mat/live-bout.ts";
import { handBackSaved, popUpMode, summaryOf, takeOverAt } from "../../app/mat/auto-bout-host.ts";
import { autoBoutReceipt } from "../../app/mat/auto-bout-filing.ts";
import { matchReceipt } from "../../app/career/career-match.ts";
import { autoBattle } from "../../app/ladder/ladder-bout.ts";
import { newRun } from "../../app/ladder/ladder-run.ts";
import { playToEnd, sagaBoutSession, storyReceipt } from "../../app/story/story-bout-play.ts";
import { withEdition } from "../../app/play/editions.ts";
import { recordTape } from "../../engine/bout/tape.mjs";
import { autoController, computerController } from "../../engine/seat-control.mjs";
import { AUTO_STYLES } from "../../app/mat/auto-styles.ts";
import { handToAuto } from "../../app/mat/auto-battle-controls.ts";

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => false;

const TABLE = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");
const plain = (value) => JSON.parse(JSON.stringify(value));
const memory = () => { const data = new Map(); return { getItem: (key) => data.get(key) ?? null, setItem: (key, value) => data.set(key, String(value)), removeItem: (key) => data.delete(key) }; };
const clock = { schedule: () => 0, cancel: () => {}, now: () => 0 };
const hostDeps = (extra = {}) => ({ clock, storage: memory(), visit: memory(), hidden: () => false, file: () => null, announceLive: () => {}, readSpeed: () => 1, writeSpeed: () => {}, ...extra });

test("the pop-up is the one host with the pop-up adapter; LiveBout is the same class", () => {
  assert.equal(LiveBout, AutoBoutHost);
  const host = new AutoBoutHost(hostDeps());
  assert.equal(host.mode.id, "pop-up");
  assert.equal(host.mode.presentation, "pop-up");
  assert.ok(host.mode.allowTakeOver && host.mode.allowHandBack);
});

test("a mode that does not offer Take over never releases the seat to the player", () => {
  const session = new EngineSession({ mode: "quick-duel", seed: 21, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-006"], humanSeats: [0], rulesVersion: "host-test", table: TABLE, difficulty: "student", career: false });
  session.setController(0, autoController(AUTO_STYLES.default));
  const mode = { ...popUpMode(() => null), id: "review", allowTakeOver: false };
  const host = new AutoBoutHost(hostDeps({ mode }));
  assert.ok(host.adopt(session, "leave"));
  assert.equal(host.release("take-over"), null, "Take over is refused");
  assert.equal(host.release("watch"), session, "Watch on the mat still hands the bout back");
});

test("the filing gets the ledger summary of the owner's seat", () => {
  let summary = null;
  const session = new EngineSession({ mode: "quick-duel", seed: 33, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-006"], humanSeats: [0], rulesVersion: "host-test", table: TABLE, difficulty: "student", career: false });
  session.setController(0, autoController(AUTO_STYLES.default));
  const host = new AutoBoutHost(hostDeps({ mode: { ...popUpMode(() => null), file: (_, given) => { summary = given; return null; } } }));
  host.adopt(session, "leave");
  host.skip();
  assert.ok(session.over);
  assert.deepEqual(summary, session.turnSplit(0));
});

test("take over and hand back: one contract, the seat goes back to the judgement it was watched with", () => {
  const session = new EngineSession({ mode: "quick-duel", seed: 8, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-006"], humanSeats: [0], controllers: [computerController({ level: "student" }), null], rulesVersion: "host-test", table: TABLE, difficulty: "student", career: false });
  const tape = recordTape(session);
  session.runToEnd();
  const middle = Math.floor(session.game.events.length / 2);
  const event = { kind: "saga", id: "contract-test" };
  const saved = takeOverAt(session, { tape, eventIndex: middle, event });
  assert.equal(saved.setup.event.id, "contract-test", "files under the mode's own event");
  assert.deepEqual(saved.control.at(-1), { at: saved.decisions.length, seat: 0, controller: { kind: "person" } });
  const back = handBackSaved(saved);
  assert.ok(back);
  assert.deepEqual(back.controller, { kind: "computer", spec: { level: "student" } });
  back.session.runToEnd();
  assert.equal(back.session.game.winner, session.game.winner, "handed straight back, it ends as watching did");
  assert.deepEqual(back.session.decisions, session.decisions);
});

test("the mat's Auto button and Hand back are one call: handToAuto, with a style or without one", () => {
  const watched = new EngineSession({ mode: "quick-duel", seed: 8, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-006"], humanSeats: [0], controllers: [computerController({ level: "student" }), null], rulesVersion: "host-test", table: TABLE, difficulty: "student", career: false });
  const tape = recordTape(watched);
  watched.runToEnd();
  const saved = takeOverAt(watched, { tape, eventIndex: Math.floor(watched.game.events.length / 2) });
  const byHand = EngineSession.restore(saved);
  assert.ok(handToAuto(byHand, 0), "with no style the seat goes back to the judgement it was watched with");
  assert.deepEqual(byHand.controllerOf(0), handBackSaved(saved).controller);
  const mat = new EngineSession({ mode: "quick-duel", seed: 8, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-006"], humanSeats: [0], rulesVersion: "host-test", table: TABLE, difficulty: "student", career: false });
  assert.equal(handToAuto(mat, 0), false, "a seat a person has always played has nothing to go back to");
  assert.ok(handToAuto(mat, 0, AUTO_STYLES.default), "with a style, Auto plays the seat");
  assert.equal(mat.controllerOf(0).kind, "auto");
});

test("fileAutoBout's receipt equals the Ladder's one-tap receipt", () => {
  for (const seed of [1, 2, 3]) {
    const bout = autoBattle(newRun("DDB-CHR-CORE-001", seed, "2026-12-11T08:00:00Z"), { table: TABLE, style: null, names: String });
    assert.deepEqual(plain(autoBoutReceipt(bout.session, { source: "ladder" })), plain(matchReceipt(bout.session, { auto: true })), `seed ${seed}`);
  }
});

test("Story's watched receipt is fileAutoBout's, from the ledger summary", () => {
  const event = { kind: "saga", id: "filing-test", chapter: "parry-1" };
  for (const seed of [1, 2, 3]) {
    const bout = { protagonistId: "DDB-CHR-CORE-001", opponentId: "DDB-CHR-CORE-006", difficulty: "student", seed, seats: [{ hp: 25, maxHp: 25 }, { hp: 14, maxHp: 14 }], kind: "fight", chapterId: "parry-1" };
    const { session, game } = sagaBoutSession(bout, TABLE, event);
    playToEnd(session, game);
    const watch = { speed: 2, skippedShare: 0.2 };
    const receipt = plain(storyReceipt(session, watch));
    assert.deepEqual(plain(autoBoutReceipt(session, { source: "story", watch })), receipt, `seed ${seed}`);
    // Every turn Auto's (the computer at its best played the protagonist), a fifth skipped, the rest watched at 2x.
    const { turns } = session.turnSplit(0);
    const unwatchedTurns = Math.round(turns * 0.2);
    assert.deepEqual(receipt.control, { turns, autoTurns: turns, ...(unwatchedTurns ? { unwatchedTurns } : {}), watchedSpeeds: { 2: turns - unwatchedTurns } }, `seed ${seed}`);
    assert.equal(receipt.event, "saga");
    assert.equal(receipt.table, "vs-bots");
    assert.deepEqual(summaryOf(session, watch).turns, session.turnSplit(0).turns);
  }
});

test("fileAutoBout's receipt equals the mat's receipt for a bout handed to Auto part-way", () => {
  const session = new EngineSession({ mode: "quick-duel", seed: 55, fighters: ["DDB-CHR-CORE-001", "DDB-CHR-CORE-006"], humanSeats: [0], rulesVersion: "host-test", table: TABLE, difficulty: "student", career: false });
  for (let guard = 0; guard < 40 && session.personToAct(); guard += 1) {
    const { game } = session;
    if (game.pendingChoice) session.choose(game.defaultChoice().optionId); else session.act(game.defaultAction(session.legalFor(0)));
    session.stepBots(20);
  }
  session.setController(0, autoController(AUTO_STYLES.default));
  session.runToEnd();
  assert.ok(session.over);
  assert.deepEqual(plain(autoBoutReceipt(session, { source: "pop-up" })), plain(matchReceipt(session)));
});
