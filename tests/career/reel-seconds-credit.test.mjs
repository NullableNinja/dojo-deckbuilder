// A watched Ladder reel's level credit is keyed to its seconds on screen (lead, Dec 22: "an hour watched levels you as
// fast as an hour played", whatever the reel's length): earnRules.clearance.referenceBoutSeconds["ladder-watched"]
// seconds count in full and fewer count their share, so a shorter reel or a faster speed counts less, and an hour of
// reels at 1x counts within 5% of an hour of the Ladder by hand (scripts/measure/auto-pacing-measure.mjs).
import assert from "node:assert/strict";
import test from "node:test";
import { economy } from "../../app/career/career.ts";
import { timesheetReceipt } from "../../engine/economy/timesheet.mjs";
import { ladderFiling } from "../../app/ladder/ladder-merit-stamp.ts";
import { reelWatch } from "../../app/ladder/ladder-reel-watch.ts";
import { ladderWatchedReference, sessionYield, WAYS } from "../../scripts/measure/auto-pacing-measure.mjs";

const REFERENCE = economy.packs.earnRules.clearance.referenceBoutSeconds["ladder-watched"];
const fresh = () => economy.newCareer({ profileId: "reel", createdAt: "2026-12-01T00:00:00Z", rngSeed: 4 });
const bout = (won) => ({ matchId: `reel-${won}`, mode: "quick-duel", table: "auto-battle", result: won ? "win" : "loss", rounds: 7, difficulty: "certified", promotions: 0, opponents: 1, event: "field-test", day: "2026-12-18", at: null });
const counted = (receipt) => economy.applyMatchResult(fresh(), receipt).payroll.counted;
const reel = (won, options) => counted(timesheetReceipt(bout(won), "ladder-watched", options));

test("a reel counts by its seconds on screen against the reference: in full at or past it, its share below", () => {
  for (const won of [true, false]) {
    const full = reel(won, {});
    assert.ok(full > 0);
    assert.equal(reel(won, { watchedSeconds: REFERENCE }), full, "the reference's seconds: in full");
    assert.equal(reel(won, { watchedSeconds: REFERENCE * 3 }), full, "longer: never more than in full");
    assert.equal(reel(won, { watchedSeconds: REFERENCE / 2 }), Math.round(full / 2), "half the seconds: half");
    assert.equal(reel(won, { watchedSeconds: REFERENCE / 2, reelBeats: 40 }), reel(won, { watchedSeconds: REFERENCE / 2 }), "the beats are kept for the record only");
    assert.equal(reel(won, { speed: 2 }), reel(won, { speed: 2, reelBeats: 12 }), "without its seconds, the speed rule");
  }
});

test("an hour of watched reels at 1x counts within 5% of an hour of the Ladder by hand, and never more; 2x counts less", () => {
  assert.equal(REFERENCE, ladderWatchedReference(economy), "the data is the measure's calibration");
  const hand = sessionYield(economy, "ladder-hand").counted;
  const watched = sessionYield(economy, "ladder-watched").counted;
  assert.ok(watched <= hand && watched >= hand * 0.95, `watched ${watched} an hour against ${hand} by hand`);
  // At 2x the reel is half as long on screen: it counts half, and an hour of it counts less than an hour at 1x.
  const twice = { ...WAYS["ladder-watched"], reelSeconds: WAYS["ladder-watched"].reelSeconds / 2 };
  assert.ok(reel(true, { watchedSeconds: twice.reelSeconds, speed: 2 }) < reel(true, { watchedSeconds: WAYS["ladder-watched"].reelSeconds }));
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

test("the reel's beats are filed with a watched reel, and only with a watched one", () => {
  assert.deepEqual(ladderFiling({ watched: true, speed: 2, seconds: 6, beats: 12 }), { source: "ladder-watched", speed: 2, watchedSeconds: 6, reelBeats: 12 });
  assert.deepEqual(ladderFiling({ watched: false, speed: 2, seconds: 6, beats: 12 }), { source: "ladder-auto", speed: 1 });
  assert.deepEqual(ladderFiling({ watched: false, speed: 1, beats: 12 }, "auto-continue"), { source: "auto-continue", speed: 1 }, "a bout on orders not watched stays auto-continue");
  const tagged = timesheetReceipt(bout(true), "ladder-watched", { watchedSeconds: 6, reelBeats: 12 }).timesheet;
  assert.deepEqual(tagged, { source: "ladder-watched", watchedSeconds: 6, reelBeats: 12 });
  assert.equal(timesheetReceipt(bout(true), "ladder-watched", { reelBeats: 0 }).timesheet.reelBeats, undefined, "no beats, no tag");
});
