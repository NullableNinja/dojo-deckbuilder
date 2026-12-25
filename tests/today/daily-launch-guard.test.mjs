// Regression (owner, Dec 18): "the daily duel works, but when I finish it nothing happens and it loops". The Daily's
// launch check at the mat used an old seed formula, so today's real Daily was taken for an edited request and started
// as an ordinary match: no event, nothing filed at the K.O., and the desk offered the same bout again. These tests send
// the very request each clock-keyed launcher builds through the mat's check, then play the Daily out and file it.
// First, before any module reads the date: "today" is one fixed day, so two reads never straddle a midnight
// (tests/helpers/fixed-today.mjs).
import "../helpers/fixed-today.mjs";
import "../equivalence/base-roster-pin.mjs";
import assert from "node:assert/strict";
import test from "node:test";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { checkedLaunch, newMatSession } from "../../app/mat/mat-session.ts";
import { launchRefusal } from "../../app/play/launch-guard.ts";
import { fileFinishedMatch } from "../../app/result/match-filing.ts";
import { MATCH_EVENTS } from "../../app/result/match-events.ts";
import { emptyRecord, withResult } from "../../app/today/daily-bout.ts";
import { dailyChallenge } from "../../app/today/daily-challenge.ts";
import { dailyLaunchRequest } from "../../app/today/daily-launch-request.ts";
import { localDayNumber } from "../../app/today/local-day.ts";
import { fightersIn, reviewSetup, weekKey } from "../../app/today/quarterly-review.ts";

EngineSession.cardPoolSource = () => null;
EngineSession.careerSource = () => true;

const open = { status: "everything", state: null, restoredFromBackup: false };
const asBuilt = (_activity, table) => table;
const DEFAULTS = { rulesVersion: "test", table: { tempo: true, locations: true }, difficulty: "certified", player: "agent-1" };

const today = localDayNumber();
const dailyLaunch = (practice = false) => dailyLaunchRequest(dailyChallenge(today), practice, "#today/daily", asBuilt);

/** The request each clock-keyed paying kind's own launcher builds today. */
const REAL_LAUNCHES = {
  daily: () => dailyLaunch(),
  weekly: () => { const week = weekKey(); return reviewSetup(week, fightersIn(week)[0]); },
};

test("every clock-keyed kind has its real launcher here, and that launch starts on the mat exactly as sent", () => {
  // A kind is clock-keyed when the guard refuses today's request with a seed it does not deal.
  const keyed = Object.keys(MATCH_EVENTS).filter((kind) => launchRefusal({ seed: 1, event: { kind, day: today, id: weekKey() } }, open) === "wrong-seed");
  assert.deepEqual(keyed.sort(), Object.keys(REAL_LAUNCHES).sort(), "a new clock-keyed kind needs its real launcher in this test");
  for (const [kind, build] of Object.entries(REAL_LAUNCHES)) {
    const launch = build();
    assert.equal(launchRefusal({ seed: launch.seed, event: launch.event }, open), null, `${kind}: the real launch passes`);
    assert.equal(checkedLaunch(launch), launch, `${kind}: the mat keeps its event, seed and starting position`);
  }
});

test("every other match kind the mat files passes the launch check on an open career", () => {
  for (const kind of Object.keys(MATCH_EVENTS).filter((kind) => !(kind in REAL_LAUNCHES))) {
    assert.equal(launchRefusal({ seed: 1, event: { kind, id: "x" } }, open), null, kind);
  }
});

test("an edited Daily is still refused: another seed for today, or another day", () => {
  const bout = dailyChallenge(today);
  assert.equal(launchRefusal({ seed: bout.seed + 1, event: { kind: "daily", day: today } }, open), "wrong-seed");
  assert.equal(launchRefusal({ seed: dailyChallenge(today - 1).seed, event: { kind: "daily", day: today - 1 } }, open), "not-today");
});

function memoryStorage() {
  const map = new Map();
  return { getItem: (key) => (map.has(key) ? map.get(key) : null), setItem: (key, value) => map.set(key, String(value)), removeItem: (key) => map.delete(key) };
}

/** Filing stores that keep the Daily record in memory, as app/today/daily-store.ts keeps it on the device. */
function dailyDeps() {
  const calls = { pay: 0, daily: 0 };
  let record = emptyRecord();
  const deps = {
    storage: memoryStorage(),
    recordResult: () => { calls.pay += 1; return null; },
    recordForge: () => ({ lines: [] }),
    recordPersonnel: () => {},
    fileDaily: (result) => { calls.daily += 1; const next = withResult(record, result); if (next.official) record = next.record; return next.official; },
    fileEvent: () => ({}),
  };
  return { calls, deps, record: () => record };
}

function playOut(session) {
  session.steer(0, { kind: "computer" });
  for (let guard = 0; guard < 5000 && session.game.winner === null; guard += 1) session.stepBots(1);
  assert.notEqual(session.game.winner, null, "the bout finishes");
  return session;
}

test("today's Daily, launched for real and played to the K.O., files once as the official result", () => {
  const session = playOut(newMatSession(dailyLaunch(), DEFAULTS));
  assert.equal(session.setup.event?.kind, "daily", "the mat runs it as the Daily, not an ordinary match");
  const { calls, deps, record } = dailyDeps();
  const filed = fileFinishedMatch(session, deps);
  assert.equal(filed?.daily?.official, true, "the result page shows the official Daily result");
  assert.ok(record().results[today], "today has its result, so the desk offers a practice retry, not the same official bout");
  fileFinishedMatch(session, deps);
  assert.deepEqual(calls, { pay: 1, daily: 1 }, "filed and paid once, however often the finish is shown");
});

test("a retry of today's Daily after the official result passes the check and is never the official result", async () => {
  // A fresh filing module: the test above already filed this same official bout in this one's memory.
  const { fileFinishedMatch: fileFresh } = await import(`../../app/result/match-filing.ts?retry=${Date.now()}`);
  const { calls, deps, record } = dailyDeps();
  fileFresh(playOut(newMatSession(dailyLaunch(), DEFAULTS)), deps);
  const official = record().results[today];
  assert.ok(official, "the official bout filed first");
  const retry = dailyLaunch(true);
  assert.equal(retry.seed, dailyLaunch().seed, "a retry deals the day's one challenge seed: the attempt in it is the rotation's, not the player's");
  assert.equal(checkedLaunch(retry), retry, "the practice retry starts as the Daily too");
  const filed = fileFresh(playOut(newMatSession(retry, DEFAULTS)), deps);
  assert.equal(filed?.daily?.official, false, "practice: not filed as the official result");
  assert.equal(filed?.payroll, null, "practice: no payroll");
  assert.deepEqual(calls, { pay: 1, daily: 1 }, "only the official bout was paid and filed to the record");
  assert.equal(record().results[today], official, "the official result is unchanged");
});
