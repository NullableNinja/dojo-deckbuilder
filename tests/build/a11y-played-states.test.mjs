// The axe probe audits the screens only play reaches (scripts/probes/a11y-states.mjs, A11Y-D18): #236 broke the Story
// receipt in light mode and CI passed, because no route opens it. Each state's save must lead where it says: a Story run
// that ends in the named outcome, and a finished match.
// First, before any module reads the date: "today" is a fixed day before the 40 checked ones (tests/helpers/fixed-today.mjs).
import { FIXED_TODAY } from "../helpers/fixed-today.mjs";
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLAYED_STATES, paidDailyFrom } from "../../scripts/probes/a11y-states.mjs";
import { loadCatalog, loadPackage } from "../../scripts/lib/story-package-fs.mjs";
import { indexPackage } from "../../engine/story/package.mjs";
import { createChapterRun, replay } from "../../engine/story/chapter-run.mjs";
import { SAGA_KEY } from "../../engine/story/saga.mjs";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { dailyChallenge } from "../../app/today/daily-challenge.ts";
import packs from "../../content/packs.json" with { type: "json" };
import { localDayNumber } from "../../app/today/local-day.ts";

const state = (key) => PLAYED_STATES.find((entry) => entry.key === key) ?? assert.fail(`no ${key} state`);

test("the probe audits a Story chapter mid-board, its receipts and arc complete, a Ladder run's report, the match result, the pack summary and a playing Ringside reel", () => {
  assert.deepEqual(PLAYED_STATES.map((entry) => entry.key), ["story-board", "story-receipt", "story-receipt-lost", "story-arc-complete", "ladder-run-passed", "ladder-run-out", "match-result", "daily-result", "review-coaching-call", "pack-summary", "story-reel"]);
  assert.match(readFileSync(new URL("../../scripts/probes/a11y-axe.mjs", import.meta.url), "utf8"), /\[\.\.\.A11Y_ROUTES, \.\.\.EXTRA_STATES, \.\.\.PLAYED_STATES\]/);
});

test("each Story state's save replays to where it says (mid-board, or an ended chapter not yet filed)", () => {
  const env = { pkg: indexPackage(loadPackage("act-one-invoices")), catalog: loadCatalog() };
  for (const [key, outcome] of [["story-board", "active"], ["story-receipt", "won"], ["story-receipt-lost", "lost"], ["story-arc-complete", "won"]]) {
    const saga = JSON.parse(state(key).local()[SAGA_KEY]);
    const { arcId, chapterId, seed, carry, actions } = saga.run;
    assert.equal(replay(env, createChapterRun(env, { arcId, chapterId, seed, carry }), actions).status, outcome, key);
    assert.deepEqual(saga.receipts, [], `${key}: unfiled, so the page files it and shows the receipt`);
  }
  assert.equal(env.pkg.arcs.get(JSON.parse(state("story-arc-complete").local()[SAGA_KEY]).run.arcId).chapters.length, 1, "a one-chapter arc, so the win completes it");
});

test("each Ladder state's save is a run that ended as its report says", () => {
  for (const [key, outcome] of [["ladder-run-passed", "won"], ["ladder-run-out", "lost"]]) {
    const { run } = JSON.parse(Object.values(state(key).local())[0]);
    assert.equal(run.status, outcome, key);
  }
});

test("the match result opens from a finished match on the launch queue, won by the player's seat", () => {
  const launch = JSON.parse(Object.values(state("match-result").session())[0]);
  const session = EngineSession.restore(launch.restore) ?? assert.fail("the saved match restores");
  assert.ok(session.over, "the match is over, so #play opens on its result");
  assert.equal(session.game.winner, 0);
});

test("the Daily Bout result opens from its day's challenge, kept as a daily bout (its event, seed and position survive the launch guard)", () => {
  const launch = JSON.parse(Object.values(state("daily-result").session())[0]);
  const today = dailyChallenge(launch.restore.setup.event.day);
  const session = EngineSession.restore(launch.restore) ?? assert.fail("the saved Daily Bout restores");
  assert.ok(session.over, "the bout is over, so #play opens on its result");
  assert.equal(launch.restore.setup.event?.kind, "daily", "the saved bout is still a daily bout, not an ordinary duel");
  assert.equal(launch.restore.setup.seed, today.seed);
});

// The check reads the result's pay terms (scripts/check/term-info-targets.mjs), and a bout that ends before the paid
// minimum of rounds files no payroll and shows none: Dec 23's bout ended in round 2 on the default style and turned
// main's shell-check red, and Dec 25's does on every style. The probe opens the first day from today whose bout, on
// some Auto style, runs to a paid end, and the checks read that day's clock.
const restoredDaily = (launch) => JSON.parse(Object.values(launch)[0]).restore;
const dayOfClock = (clock) => { const date = new Date(clock); return Math.round(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()) / 86_400_000); };

test("the Daily Bout result the probe opens is that day's official bout, run to a paid end, with the day's clock", () => {
  const minimum = packs.earnRules.eligibility.minimumCompletedRounds;
  const daily = state("daily-result");
  const restore = restoredDaily(daily.session());
  const day = dayOfClock(daily.clock());
  assert.ok(day >= localDayNumber(), "today or later: the game's clock never goes back before a filed day");
  assert.equal(restore.setup.event?.kind, "daily");
  assert.equal(restore.setup.event.day, day, "the bout is the clock's day's Daily");
  assert.equal(restore.setup.seed, dailyChallenge(day).seed, "with that day's deal");
  assert.ok(EngineSession.restore(restore)?.game.round >= minimum, "run to the paid minimum");
});

// A fixed run of 40 days, not the next 40 from the real date, so CI checks the same days whenever it runs (two pull
// requests failed on days the date had moved them to). It starts on Dec 23, 2026, whose bout ends in round 2 on the
// default style, and takes in Dec 25, which ends early on every style. The process's own today is pinned to the day
// before (FIXED_TODAY): read from the real clock, it became the game's day floor, and from Dec 24 on every run refused
// Dec 23's Daily as a past day.
const FIRST_CHECKED_DAY = Math.round(Date.UTC(2026, 11, 23) / 86_400_000);

test("from each of 40 fixed days, the probe finds a paid Daily Bout within its window", () => {
  assert.ok(localDayNumber() < FIRST_CHECKED_DAY, "this process's today is before every checked day");
  assert.equal(Date.now(), FIXED_TODAY);
  const minimum = packs.earnRules.eligibility.minimumCompletedRounds;
  for (let from = FIRST_CHECKED_DAY; from < FIRST_CHECKED_DAY + 40; from += 1) {
    const found = paidDailyFrom(from);
    const restore = restoredDaily(found.session);
    assert.equal(restore.setup.event?.day, found.day, `from day ${from}: the Daily kept (not downgraded to a duel)`);
    assert.equal(restore.setup.seed, dailyChallenge(found.day).seed, `from day ${from}: day ${found.day}'s deal`);
    assert.ok(EngineSession.restore(restore)?.game.round >= minimum, `from day ${from}: a paid end on day ${found.day}`);
  }
});


// Building a later day's bout pins the clock, and the game's day state (app/today/local-day.ts: the day floor and the
// device's own latest day) must not keep that later day afterwards: the process's own today would leak forward, and a
// later search from an earlier day would get a duel, not its Daily (the code review of #555).
test("finding a later day's Daily leaves this process's today where it was", () => {
  const today = localDayNumber();
  paidDailyFrom(today + 5);
  assert.equal(localDayNumber(), today, "today is still today");
  const found = paidDailyFrom(today + 1);
  assert.equal(restoredDaily(found.session).setup.event?.day, found.day, "an earlier search after a later one still opens a real Daily");
});
