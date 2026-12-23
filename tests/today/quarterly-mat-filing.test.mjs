// A Quarterly Review bout played on the mat (taken over from the coached review, or handed to Auto and finished in the
// floating pop-up) files the week's damage, its milestone rewards and closes the coached attempt the moment it ends,
// through the one finish-time filing (app/result/match-filing.ts, KIND_FILERS.weekly). Before, all three ran only when
// the result screen rendered (QuarterlyVerdict), so a bout closed with the pop-up's Done would never file its week. Not
// reachable in today's UI (the Review bout launches NEEDS_THE_PLAYER, so Auto never offers it): hardening. The result
// screen then shows what was filed and files nothing more.
import assert from "node:assert/strict";
import test from "node:test";
import "../helpers/tsx-hooks.mjs";
import { resetSaveBackends, setSaveBackend } from "../../app/platform/save-store.ts";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { weeklySetup } from "../../app/today/quarterly-raid.ts";
import { withEdition } from "../../app/play/editions.ts";

const { careerStore } = await import("../../app/career/career.ts");
const { browserDeps, fileFinishedMatch, filedMatch } = await import("../../app/result/match-filing.ts");
const { resultIdOf } = await import("../../app/result/result-id.ts");
const { readReview, startCoachedAttempt } = await import("../../app/today/quarterly-review.ts");
const { weeklyFiling } = await import("../../app/today/quarterly-filing.ts");

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => true;
const WEEK = "2026-W52";
const LEAD = "DDB-CHR-CORE-004";
const table = withEdition({ tempo: true, locations: false, balancedMarket: true, houseRules: [] }, "second-printing");

function memoryStorage() {
  const map = new Map();
  return { map, get length() { return map.size; }, key: (index) => [...map.keys()][index] ?? null, getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}

let storage;
test.beforeEach(() => { storage = memoryStorage(); setSaveBackend("local", () => storage); setSaveBackend("visit", () => memoryStorage()); });
test.afterEach(() => resetSaveBackends());

/** The review's Quick Duel played on the mat by the player's seat to its end (Auto's default choices). */
function playedOnTheMat(attemptId, week = WEEK) {
  const { fighterId: _lead, opponentId: _manager, edition: _edition, event, ...dealt } = weeklySetup(week, LEAD, [], "second-printing", false);
  const session = new EngineSession({ ...dealt, table, humanSeats: [0], career: true, rulesVersion: "test", event: { ...event, ...(attemptId ? { attemptId } : {}) } });
  for (let guard = 0; guard < 4000 && !session.over; guard += 1) {
    if (!session.personToAct()) { session.stepBots({ maxSteps: 1 }); continue; }
    if (session.game.pendingChoice) session.choose(session.game.defaultChoice().optionId);
    else session.act(session.game.defaultAction(session.legalFor(0)));
  }
  assert.ok(session.over, "the bout ends");
  return session;
}
const damageOf = (session) => Math.max(0, session.game.players[1].maxHp - session.game.players[1].hp);

test("a Review bout finished on the mat files the week's best and its milestones at once, with no result screen", () => {
  const session = playedOnTheMat();
  const damage = damageOf(session);
  assert.ok(damage > 0, "the bout dealt damage");
  const filed = fileFinishedMatch(session, browserDeps());
  assert.ok(filed, "the match is filed");
  assert.equal(readReview(WEEK).best, damage, "the week's best is filed with the match");
  assert.ok(filed.event, "the weekly filing is kept with the match's filing");
  assert.equal(filed.event.best, damage);
  assert.ok(filed.event.payroll, "the milestone payroll ran through the reward door");
});

test("the result screen files nothing more: it reads the finish-time filing, and a second filing pays nothing", () => {
  const session = playedOnTheMat();
  const filed = fileFinishedMatch(session, browserDeps());
  const merit = careerStore.get().state.merit;
  const receipts = careerStore.get().state.receipts.length;
  // What the verdict shows: the filing kept with the match, the same object, nothing filed again.
  const shown = weeklyFiling(filedMatch(resultIdOf(session)), { week: WEEK, damage: damageOf(session), fighterId: LEAD, resultId: resultIdOf(session) });
  assert.deepEqual(shown, filed.event);
  assert.equal(fileFinishedMatch(session, browserDeps()), filed, "the match files once");
  assert.equal(careerStore.get().state.merit, merit, "no Merit twice");
  assert.equal(careerStore.get().state.receipts.length, receipts, "no receipt twice");
});

test("a coached attempt taken over onto the mat is closed when its bout ends there", () => {
  // A week of its own: match-filing remembers each result it filed, and the tests above filed this week's bout.
  const week = "2026-W51";
  const started = startCoachedAttempt(week, LEAD, "second-printing");
  assert.ok(started && readReview(week).active?.id === started.id, "the coached attempt is open");
  const session = playedOnTheMat(started.id, week);
  fileFinishedMatch(session, browserDeps());
  assert.equal(readReview(week).active, undefined, "closed at the finish");
  assert.equal(readReview(week).reports?.at(-1)?.id, started.id, "with its report");
});
