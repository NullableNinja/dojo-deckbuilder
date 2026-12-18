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
