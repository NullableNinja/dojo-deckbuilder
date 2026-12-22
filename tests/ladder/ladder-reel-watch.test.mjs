// A Ladder reel counts as watched (ladder-watched: never charged, counted in full) only when it played on screen to its
// end: Skip, Escape, or the page hidden while it played files it as ladder-auto (Codex review, PR #106).
import assert from "node:assert/strict";
import test from "node:test";
import { reelWatch } from "../../app/ladder/ladder-reel-watch.ts";

test("a reel played on screen to its end is watched", () => {
  assert.equal(reelWatch().watched(), true);
});

test("a reel skipped, or played while the page was hidden, is not watched; a new reel starts watched again", () => {
  const skipped = reelWatch();
  skipped.skip();
  assert.equal(skipped.watched(), false);
  const hidden = reelWatch();
  hidden.pageHidden();
  assert.equal(hidden.watched(), false, "it played in a background tab, even if the player came back to close it");
  hidden.start();
  assert.equal(hidden.watched(), true, "the next reel is judged on its own");
});

test("a page already hidden when the reel starts is not watched (lead review, minor a)", () => {
  const watch = reelWatch();
  watch.start(true);
  assert.equal(watch.watched(), false);
});

test("once the last beat has played, hiding the page changes nothing (minor b); a skip before it still counts", () => {
  const watch = reelWatch();
  watch.finish();
  watch.pageHidden();
  assert.equal(watch.watched(), true, "watched to the last beat, then the tab hid before See the report");
  const skipped = reelWatch();
  skipped.skip();
  skipped.finish();
  assert.equal(skipped.watched(), false);
});

test("the reel's speed is the fastest it ran at, and a new reel starts at 1x", () => {
  const watch = reelWatch();
  watch.pace(2);
  watch.pace(1);
  assert.equal(watch.speed(), 2, "sped up for part of it: counted at the faster speed");
  watch.start();
  assert.equal(watch.speed(), 1);
});

test("its seconds are the reel's own played time once it reports them (no Step wait, nothing after Skip), else start to end", () => {
  let clock = 0;
  const seen = reelWatch(() => clock);
  seen.start();
  clock = 30_000;
  assert.equal(seen.seconds(), 30, "before a report: the wall clock");
  seen.played(12.4);
  assert.equal(seen.seconds(), 12.4, "the reel's own count, however long the page was open");
  seen.finish();
  seen.played(99);
  assert.equal(seen.seconds(), 12.4, "nothing after the last beat counts");
  seen.start();
  clock = 31_000;
  assert.equal(seen.seconds(), 1, "a new reel forgets the last one's report");
});
