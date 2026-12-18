// A watched Ladder reel's level credit is keyed to its seconds on screen (lead, Dec 18; docs/decisions/reel-pacing-credit.md,
// option B): earnRules.clearance.referenceReelSeconds (today's 30 s 1x reel) counts in full and a shorter reel counts its
// share, so a reel's credit per second never changes with its pacing or speed, and no player's current pay changes.
import assert from "node:assert/strict";
import test from "node:test";
import { economy } from "../../app/career/career.ts";
import { timesheetReceipt } from "../../engine/economy/timesheet.mjs";
import { ladderFiling } from "../../app/ladder/ladder-merit-stamp.ts";
import { reelWatch } from "../../app/ladder/ladder-reel-watch.ts";

const REFERENCE = economy.packs.earnRules.clearance.referenceReelSeconds;
const fresh = () => economy.newCareer({ profileId: "reel", createdAt: "2026-12-01T00:00:00Z", rngSeed: 4 });
const bout = (won) => ({ matchId: `reel-${won}`, mode: "quick-duel", table: "auto-battle", result: won ? "win" : "loss", rounds: 7, difficulty: "certified", promotions: 0, opponents: 1, event: "field-test", day: "2026-12-18", at: null });
const counted = (receipt) => economy.applyMatchResult(fresh(), receipt).payroll.counted;
const reel = (won, options) => counted(timesheetReceipt(bout(won), "ladder-watched", options));

test("a 1x reel of today's 30 s files exactly today's credit; a 10 s reel files a third", () => {
  assert.equal(REFERENCE, 30);
  for (const won of [true, false]) {
    const today = reel(won, {});
    assert.ok(today > 0);
    assert.equal(reel(won, { watchedSeconds: 30 }), today, "30 s: today's credit");
    assert.equal(reel(won, { watchedSeconds: 10 }), Math.round(today / 3), "10 s: a third");
    assert.equal(reel(won, { watchedSeconds: 90 }), today, "longer than the reference: never more than in full");
    assert.equal(reel(won, { watchedSeconds: 15, speed: 2 }), reel(won, { speed: 2 }), "today's 2x reel (15 s) files what the 2x label filed");
  }
});

test("the reel measures its seconds on screen, and the Ladder files them with a watched reel only", () => {
  let clock = 1000;
  const watch = reelWatch(() => clock);
  watch.start();
  clock += 10_000;
  watch.finish();
  clock += 5_000;
  assert.equal(watch.seconds(), 10, "start to last beat; time after it does not count");
  assert.deepEqual(ladderFiling({ watched: true, speed: 1, seconds: 10 }), { source: "ladder-watched", speed: 1, watchedSeconds: 10 });
  assert.deepEqual(ladderFiling({ watched: false, speed: 1, seconds: 10 }), { source: "ladder-auto", speed: 1 });
  assert.equal(timesheetReceipt(bout(true), "ladder-watched", { watchedSeconds: 10.04 }).timesheet.watchedSeconds, 10);
});
