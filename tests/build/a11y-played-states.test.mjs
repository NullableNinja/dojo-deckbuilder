// The axe probe audits the screens only play reaches (scripts/probes/a11y-states.mjs, A11Y-D18): #236 broke the Story
// receipt in light mode and CI passed, because no route opens it. Each state's save must lead where it says: a Story run
// that ends in the named outcome, and a finished match.
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PLAYED_STATES, dailyResultLaunch } from "../../scripts/probes/a11y-states.mjs";
import { loadCatalog, loadPackage } from "../../scripts/lib/story-package-fs.mjs";
import { indexPackage } from "../../engine/story/package.mjs";
import { createChapterRun, replay } from "../../engine/story/chapter-run.mjs";
import { SAGA_KEY } from "../../engine/story/saga.mjs";
import { EngineSession } from "../../app/mat/engine-session.ts";
import { dailyChallenge } from "../../app/today/daily-challenge.ts";
import packs from "../../content/packs.json" with { type: "json" };
import { localDayNumber } from "../../app/today/local-day.ts";

const state = (key) => PLAYED_STATES.find((entry) => entry.key === key) ?? assert.fail(`no ${key} state`);

test("the probe audits a Story chapter mid-board, its receipts and arc complete, a Ladder run's report, the match result and the pack summary", () => {
  assert.deepEqual(PLAYED_STATES.map((entry) => entry.key), ["story-board", "story-receipt", "story-receipt-lost", "story-arc-complete", "ladder-run-passed", "ladder-run-out", "match-result", "daily-result", "review-coaching-call", "pack-summary"]);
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

test("the Daily Bout result opens from today's challenge, kept as a daily bout (its event, seed and position survive the launch guard)", () => {
  const launch = JSON.parse(Object.values(state("daily-result").session())[0]);
  const today = dailyChallenge(localDayNumber());
  const session = EngineSession.restore(launch.restore) ?? assert.fail("the saved Daily Bout restores");
  assert.ok(session.over, "the bout is over, so #play opens on its result");
  assert.equal(launch.restore.setup.event?.kind, "daily", "the saved bout is still a daily bout, not an ordinary duel");
  assert.equal(launch.restore.setup.seed, today.seed);
});

// The check reads the result's pay terms (scripts/check/term-info-targets.mjs), and a bout that ends before the paid
// minimum of rounds files no payroll and shows none: Dec 23's bout ended in round 2 on the default style and turned
// main's shell-check red. The probe plays the day's bout on each Auto style until one runs long enough to be paid.
test("the Daily Bout result the probe opens is a paid one, whatever the day deals", () => {
  const minimum = packs.earnRules.eligibility.minimumCompletedRounds;
  const launch = JSON.parse(Object.values(state("daily-result").session())[0]);
  assert.ok((EngineSession.restore(launch.restore)?.game.round ?? 0) >= minimum, "today's bout runs to the paid minimum");
  for (let day = 20790; day < 20830; day += 1) {
    const session = EngineSession.restore(JSON.parse(Object.values(dailyResultLaunch(day))[0]).restore);
    assert.ok(session?.over && session.game.round >= minimum, `day ${day}: a paid result`);
  }
});

