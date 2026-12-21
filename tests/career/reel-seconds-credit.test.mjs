// A watched Ladder reel's level credit is keyed to its seconds on screen (lead, Dec 18; docs/decisions/reel-pacing-credit.md,
// option B). A reel filed with its beats counts in full when it was on screen for its beats at 1x
// (earnRules.clearance.referenceBeatSeconds a beat), so a whole 1x reel counts in full at any length and 2x or a faster
// pacing counts its share. A reel filed without its beats keeps the fixed 30 s rule (referenceReelSeconds).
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

test("without its beats, a 1x reel of 30 s files today's credit and a 10 s reel a third (the fallback)", () => {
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

const PER_BEAT = economy.packs.earnRules.clearance.referenceBeatSeconds;

test("with its beats, a whole 1x reel counts in full at any length; 2x or a faster pacing counts its share", () => {
  assert.equal(PER_BEAT, 0.96);
  for (const won of [true, false]) {
    const full = reel(won, {});
    for (const beats of [6, 12, 31, 60]) {
      const oneX = beats * PER_BEAT;
      assert.equal(reel(won, { watchedSeconds: oneX, reelBeats: beats }), full, `${beats} beats at 1x: in full`);
      assert.equal(reel(won, { watchedSeconds: oneX / 2, speed: 2, reelBeats: beats }), Math.round(full / 2), `${beats} beats at 2x: half`);
      assert.equal(reel(won, { watchedSeconds: oneX * 2, reelBeats: beats }), full, `${beats} beats watched slowly: never more than in full`);
    }
    // A short reel no longer loses credit to the 30 s reference: 12 beats at 1x is ~11.5 s, which the fallback counts at ~38%.
    assert.ok(reel(won, { watchedSeconds: 12 * PER_BEAT, reelBeats: 12 }) > reel(won, { watchedSeconds: 12 * PER_BEAT }));
  }
});

test("the reel's beats are filed with a watched reel, and only with a watched one", () => {
  assert.deepEqual(ladderFiling({ watched: true, speed: 2, seconds: 6, beats: 12 }), { source: "ladder-watched", speed: 2, watchedSeconds: 6, reelBeats: 12 });
  assert.deepEqual(ladderFiling({ watched: false, speed: 2, seconds: 6, beats: 12 }), { source: "ladder-auto", speed: 1 });
  assert.deepEqual(ladderFiling({ watched: false, speed: 1, beats: 12 }, "auto-continue"), { source: "auto-continue", speed: 1 }, "a bout on orders not watched stays auto-continue");
  const tagged = timesheetReceipt(bout(true), "ladder-watched", { watchedSeconds: 6, reelBeats: 12 }).timesheet;
  assert.deepEqual(tagged, { source: "ladder-watched", watchedSeconds: 6, reelBeats: 12 });
  assert.equal(timesheetReceipt(bout(true), "ladder-watched", { reelBeats: 0 }).timesheet.reelBeats, undefined, "no beats, no tag");
});
